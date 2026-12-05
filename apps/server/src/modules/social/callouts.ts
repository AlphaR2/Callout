// Callouts: one person calls out another to a duel, in public. The other accepts or declines; accepting makes the room (the
// challenger hosts it and plays, the other has a pass linked to their account); a reminder goes out before a set time; the
// result is the room's, as the scoring engine reads it. (Three-way callouts and counter-proposals were built and taken out:
// docs/LATER.md.)
//
//   open ─ accepted ─► accepted ─ the bell ─► live ─ the show ends ─► done
//     ├─ declined      cancelled (the challenger, an operator, or the room closed) · expired (nobody answered, or nobody came)
import { and, asc, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import type { Pass, Room } from '@earnduel/contract';
import {
  CALLOUT,
  type CalloutReply,
  type CalloutView,
  type CreateCallout,
  type MyCallouts,
  type ShowRow,
} from '@earnduel/contract';
import type { Db } from '../../db/client';
import {
  blocks,
  calloutPlayers,
  calloutReplies,
  callouts,
  follows,
  liveHides,
  plays,
  profiles,
  ratings,
  reports,
  users,
} from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail } from '../../core/errors';
import { realFinishes } from '../scoring/results';
import { BOARD_MIN, scoreOf, sigmaAfterIdle, tierOf } from '../scoring/rules';
import type { Notifier } from './notify';

const MIN = 60_000;
const OPEN_STATES = ['open', 'accepted'] as const;
/** how many of a person's followers hear that a show is live */
const FOLLOWERS_TOLD = 300;
const REMIND_BEFORE = 15 * MIN;
/** an accepted callout whose time came and went with nobody on air ends after this */
const NO_SHOW_AFTER = 3 * 60 * MIN;
const NOW_EXPIRES = 24 * 60 * MIN;

interface Log {
  error(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
}
/** what callouts need of the rooms service (rooms.ts' own types stay there) */
export interface RoomsApi {
  create(host: { edId: string; name: string }, body: Record<string, unknown>): Promise<Room>;
  invite(roomId: string, body: { name?: unknown; contact?: unknown }): Promise<Pass>;
  linkPerson(roomId: string, passId: string, person: string, name?: string): Promise<Pass>;
  get(roomId: string): Promise<Room>;
  close(roomId: string, why?: unknown): Promise<Room>;
}
export interface CalloutDeps {
  db: Db;
  clock: () => number;
  rooms: RoomsApi;
  /** this person was in this room, as host or in a seat (modules/users) */
  linkRoom(roomId: string, userId: string, role: 'host' | 'seat', seat: string | null): Promise<void>;
  notify: Notifier;
  /** the web app's host, printed on cards */
  appOrigin: string;
  log: Log;
  /** may this person broadcast a battle? (users/grants.ts) */
  canBroadcast: (userId: string) => Promise<boolean>;
}

const when = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';
const money = (n: number) =>
  '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

type Row = typeof callouts.$inferSelect;
interface Who {
  id: string;
  handle: string;
  displayName: string | null;
  privacy: 'public' | 'private';
  image: string | null;
  callouts: 'connections' | 'anyone' | 'off';
}

/**
 * The winner's profit over the best of the others, from the people of one callout. The winner is the best finish that
 * is not out; an opponent who is out (the 75% open-time mark) still played, so their profit still counts. No margin when
 * the winner's profit is not above it (an opponent who was out with the higher profit): the card then shows no figure
 * instead of a negative one.
 */
export function marginOf(fin: Array<{ user: string; net: number; dq: boolean; finish: number }>): number | null {
  const sorted = [...fin].sort((a, b) => a.finish - b.finish);
  const win = sorted.find((f) => !f.dq);
  if (!win) return null;
  const rest = sorted.filter((f) => f !== win);
  if (!rest.length) return null;
  const best = Math.max(...rest.map((f) => f.net));
  return win.net >= best ? Math.round((win.net - best) * 100) / 100 : null;
}

export function createCalloutService(d: CalloutDeps) {
  const { db, clock } = d;
  /* a person may start this many callouts an hour: it costs the other a notification each */
  const started = new Map<string, number[]>();

  async function whoByHandle(handle: string): Promise<Who | null> {
    const [r] = await db
      .select({
        id: profiles.userId,
        handle: profiles.handle,
        displayName: profiles.displayName,
        privacy: profiles.privacy,
        image: users.image,
        callouts: profiles.callouts,
      })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(eq(profiles.handle, handle.toLowerCase()));
    return r?.handle ? (r as Who) : null;
  }
  async function whoById(ids: string[]): Promise<Map<string, Who>> {
    if (!ids.length) return new Map();
    const rows = await db
      .select({
        id: profiles.userId,
        handle: profiles.handle,
        displayName: profiles.displayName,
        privacy: profiles.privacy,
        image: users.image,
        callouts: profiles.callouts,
      })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(inArray(profiles.userId, ids));
    return new Map((rows as Who[]).map((r) => [r.id, r]));
  }
  async function tiers(ids: string[]) {
    const out = new Map<string, ReturnType<typeof tierOf> | null>();
    if (!ids.length) return out;
    for (const r of await db.select().from(ratings).where(inArray(ratings.userId, ids)))
      out.set(
        r.userId,
        r.rated >= BOARD_MIN
          ? tierOf(scoreOf(r.mu, r.lastAt == null ? r.sigma : sigmaAfterIdle(r.sigma, clock() - r.lastAt)))
          : null,
      );
    return out;
  }
  const isBlocked = async (a: string, b: string) => {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(blocks)
      .where(or(and(eq(blocks.blocker, a), eq(blocks.blocked, b)), and(eq(blocks.blocker, b), eq(blocks.blocked, a))));
    return r!.n > 0;
  };
  const connected = async (a: string, b: string) => {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(follows)
      .where(
        or(
          and(eq(follows.follower, a), eq(follows.followee, b)),
          and(eq(follows.follower, b), eq(follows.followee, a)),
        ),
      );
    return r!.n > 0;
  };
  const text = (w: Who) => '@' + w.handle;

  async function rowOf(id: string): Promise<Row> {
    const [r] = await db.select().from(callouts).where(eq(callouts.id, id));
    if (!r) fail(404, 'no_callout', 'no such callout');
    return r!;
  }
  const playersOf = (id: string) => db.select().from(calloutPlayers).where(eq(calloutPlayers.calloutId, id));
  const participants = async (id: string) => (await playersOf(id)).map((p) => p.userId);

  /* ---- making the room, once the other person has accepted ---- */
  async function confirm(id: string): Promise<void> {
    const c = await rowOf(id);
    if (c.state !== 'accepted' || c.roomId) return;
    const ps = await playersOf(id);
    const who = await whoById(ps.map((p) => p.userId));
    const chal = who.get(c.challenger)!;
    const other = who.get(ps.find((p) => p.userId !== c.challenger)!.userId)!;
    const room = await d.rooms.create(
      { edId: c.challenger, name: '@' + chal.handle },
      {
        name: clip(`${text(chal)} vs ${text(other)}`, 48),
        play: 'paper',
        size: 2,
        hostPlays: true,
        mode: c.mode,
        drum: { roundMin: c.roundMin, breakMin: 0, preshowMin: 0 },
        timing: c.when === 'at' && c.startAt ? { mode: 'at', at: c.startAt } : { mode: 'now' },
        origin: { kind: 'callout', id: c.id },
        /* as both agreed; the challenger's access is asked again when the battle goes live */
        broadcast: c.broadcast,
      },
    );
    await d.linkRoom(room.id, c.challenger, 'host', 'C-01');
    /* on the show, both are their @handles (the callout is between handles) */
    const pass = await d.rooms.invite(room.id, { name: '@' + other.handle });
    const linked = await d.rooms.linkPerson(room.id, pass.id, other.id);
    await d.linkRoom(room.id, other.id, 'seat', linked.seat ?? null);
    await db
      .insert(plays)
      .values({ roomId: room.id, userId: c.challenger, mode: 'callout', at: clock() })
      .onConflictDoNothing();
    await db.update(callouts).set({ roomId: room.id, updatedAt: clock() }).where(eq(callouts.id, id));
    const starts = c.when === 'at' && c.startAt ? `Starts ${when(c.startAt)}.` : 'Starting now: take your seat.';
    await d.notify.tell(
      ps.map((p) => p.userId),
      {
        kind: 'callout.accepted',
        title: `It’s on: ${text(chal)} vs ${text(other)}`,
        body: `${starts} ${c.roundMin} minutes, paper money.`,
        href: `/x/${id}`,
      },
    );
  }

  /* ---- who may be called out: the one set of rules, for the form's check and for the callout itself ---- */
  async function eligibility(
    me: { id: string; handle: string },
    raw: string,
  ): Promise<{ who: Who | null; status: number; code: string | null; why: string | null }> {
    const handle = raw.toLowerCase().replace(/^@/, '');
    if (handle === me.handle)
      return { who: null, status: 400, code: 'self_callout', why: 'you cannot call yourself out' };
    const w = await whoByHandle(handle);
    if (!w) return { who: null, status: 404, code: 'no_profile', why: `no one has the handle @${handle}` };
    if (await isBlocked(me.id, w.id))
      return { who: w, status: 403, code: 'not_allowed', why: `you cannot call out @${w.handle}` };
    if (w.callouts === 'off')
      return { who: w, status: 403, code: 'callouts_off', why: `@${w.handle} is not taking callouts` };
    if (w.callouts === 'connections' && !(await connected(me.id, w.id)))
      return {
        who: w,
        status: 403,
        code: 'not_connected',
        why: `@${w.handle} takes callouts from people they follow or who follow them: follow them first`,
      };
    return { who: w, status: 200, code: null, why: null };
  }

  /* ---- a view for a page ---- */
  async function view(id: string, viewer?: string): Promise<CalloutView> {
    /* the callout and its players first (two reads together), then everything that needs the players, together */
    const [c, ps] = await Promise.all([rowOf(id), playersOf(id)]);
    const mine = viewer ? ps.find((p) => p.userId === viewer) : undefined;
    const role = viewer === c.challenger ? 'challenger' : mine ? 'invitee' : 'viewer';
    const order = [...ps].sort((a, b) => Number(b.userId === c.challenger) - Number(a.userId === c.challenger));
    const other = order.find((p) => p.userId !== c.challenger);
    /* wins between the two over finished callouts they were both in */
    const head = other
      ? db
          .select({ winner: callouts.winner })
          .from(callouts)
          .where(
            and(
              eq(callouts.state, 'done'),
              sql`exists (select 1 from ${calloutPlayers} p where p.callout_id = ${callouts.id} and p.user_id = ${c.challenger})`,
              sql`exists (select 1 from ${calloutPlayers} p where p.callout_id = ${callouts.id} and p.user_id = ${other.userId})`,
            ),
          )
      : Promise.resolve(null);
    const [who, tier, both] = await Promise.all([
      whoById(ps.map((p) => p.userId)),
      tiers(ps.map((p) => p.userId)),
      head,
    ]);
    const record: CalloutView['record'] =
      other && both
        ? {
            challenger: both.filter((x) => x.winner === c.challenger).length,
            opponent: both.filter((x) => x.winner === other.userId).length,
          }
        : null;
    let pass: string | null = null;
    if (mine && c.roomId && ['accepted', 'live'].includes(c.state) && viewer !== c.challenger) {
      const room = await d.rooms.get(c.roomId).catch(() => null);
      const p = room?.passes.find((x) => x.person === viewer && x.status !== 'revoked');
      if (p?.token) pass = `/pass/${p.token}`;
    }
    const done = c.state === 'done';
    return {
      id: c.id as CalloutView['id'],
      state: c.state as CalloutView['state'],
      roundMin: c.roundMin,
      mode: c.mode,
      broadcast: c.broadcast,
      when: c.when,
      startAt: c.startAt,
      players: order.map((p) => {
        const w = who.get(p.userId);
        return {
          handle: w?.handle ?? 'unknown',
          displayName: w && w.privacy === 'public' ? w.displayName : null,
          image: w?.image ?? null,
          tier: tier.get(p.userId) ?? null,
          state: p.state as CalloutView['players'][number]['state'],
          challenger: p.userId === c.challenger,
        };
      }),
      room: c.roomId ? { id: c.roomId as NonNullable<CalloutView['room']>['id'], watch: `/w/${c.roomId}` } : null,
      rematchOf: (c.rematchOf as CalloutView['rematchOf']) ?? null,
      createdAt: c.createdAt,
      expiresAt: c.expiresAt,
      result:
        done || c.state === 'cancelled' || c.state === 'expired'
          ? {
              winner: c.winner ? (who.get(c.winner)?.handle ?? null) : null,
              endedAt: c.endedAt,
              noShows: ps.filter((p) => p.state === 'no_show').map((p) => who.get(p.userId)?.handle ?? 'unknown'),
            }
          : null,
      record,
      viewer: {
        role,
        signedIn: !!viewer,
        canReply: !!viewer && c.state === 'open' && mine?.state === 'invited',
        canCancel: role === 'challenger' && (OPEN_STATES as readonly string[]).includes(c.state),
        canRematch: !!mine && done && ps.length > 1 && !ps.some((p) => p.state === 'no_show'),
        canReport: !!viewer && role !== 'challenger',
        console: role === 'challenger' && !!c.roomId && ['accepted', 'live'].includes(c.state),
        pass,
      },
    };
  }

  return {
    view,

    /** Can this person call @handle out? The same rules as creating one (nothing is written). `follow`: following them
     *  would make it possible (their profile takes callouts from people they follow or who follow them). */
    async check(me: { id: string; handle: string }, handle: string) {
      const e = await eligibility(me, handle);
      const w = e.who;
      return {
        ok: !e.code,
        code: e.code,
        why: e.why,
        follow: e.code === 'not_connected',
        person: w
          ? { handle: w.handle, displayName: w.privacy === 'public' ? w.displayName : null, image: w.image ?? null }
          : null,
      };
    },

    async create(
      me: { id: string; handle: string },
      input: CreateCallout,
      o: { rematchOf?: string } = {},
    ): Promise<CalloutView> {
      const now = clock();
      const handle = input.to.toLowerCase().replace(/^@/, '');
      if (handle === me.handle) fail(400, 'self_callout', 'you cannot call yourself out');
      let startAt: number | null = null;
      if (input.when.mode === 'at') {
        startAt = input.when.at;
        if (startAt < now + CALLOUT.minLeadMin * MIN)
          fail(400, 'bad_times', `a time must be at least ${CALLOUT.minLeadMin} minutes ahead`);
        if (startAt > now + CALLOUT.maxLeadDays * 24 * 60 * MIN)
          fail(400, 'bad_times', `a time must be within ${CALLOUT.maxLeadDays} days`);
      }
      const recent = (started.get(me.id) ?? []).filter((x) => x > now - 3600_000);
      if (recent.length >= 10) fail(429, 'slow_down', 'too many callouts this hour; try again later');
      const [open] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(callouts)
        .where(and(eq(callouts.challenger, me.id), inArray(callouts.state, [...OPEN_STATES])));
      if (open!.n >= CALLOUT.maxOpen)
        fail(429, 'too_many_open', `you have ${CALLOUT.maxOpen} callouts open; wait for answers or cancel one`);

      const e = await eligibility(me, handle);
      if (e.code) fail(e.status, e.code, e.why!);
      const w = e.who!;
      /* a broadcast battle: only someone an admin let broadcast may propose one (the other sees it before accepting) */
      const broadcast = input.broadcast === true;
      if (broadcast && !(await d.canBroadcast(me.id)))
        fail(403, 'broadcast_not_allowed', 'Broadcasting is by invitation for now: ask the Callout team');

      const id = newId('co', 14);
      await db.transaction(async (tx) => {
        await tx.insert(callouts).values({
          id,
          challenger: me.id,
          state: 'open',
          roundMin: input.roundMin,
          mode: input.mode ?? 'easy',
          broadcast,
          when: input.when.mode,
          startAt,
          rematchOf: o.rematchOf ?? null,
          createdAt: now,
          updatedAt: now,
          expiresAt: startAt ?? now + NOW_EXPIRES,
        });
        await tx.insert(calloutPlayers).values([
          { calloutId: id, userId: me.id, state: 'accepted', at: now },
          { calloutId: id, userId: w.id, state: 'invited', at: now },
        ]);
      });
      recent.push(now);
      started.set(me.id, recent);
      if (started.size > 20_000) started.delete(started.keys().next().value!);

      /* the one email callouts send: it is what brings a person back */
      await d.notify.tell(
        [w.id],
        {
          kind: 'callout.invited',
          title: `@${me.handle} called you out`,
          body: `${input.roundMin} minutes, paper money. ${startAt ? `At ${when(startAt)}.` : 'Right now.'}`,
          href: `/x/${id}`,
        },
        { email: true },
      );
      return view(id, me.id);
    },

    async reply(me: { id: string; handle: string }, id: string, r: CalloutReply): Promise<CalloutView> {
      const now = clock();
      /* the answer is decided under a lock on the callout, so two answers at once cannot both make the room */
      const outcome = await db.transaction(async (tx) => {
        const [c] = await tx.select().from(callouts).where(eq(callouts.id, id)).for('update');
        if (!c) fail(404, 'no_callout', 'no such callout');
        const ps = await tx.select().from(calloutPlayers).where(eq(calloutPlayers.calloutId, id));
        const mine = ps.find((p) => p.userId === me.id);
        if (!mine) fail(403, 'not_in_it', 'you are not in this callout');
        if (me.id === c!.challenger)
          fail(409, 'your_callout', 'you started this callout: wait for the answer, or cancel it');
        if (c!.state !== 'open') fail(409, 'closed', `this callout is ${c!.state}`);
        if (mine!.state !== 'invited') fail(409, 'answered', 'you already answered');
        if (c!.expiresAt < now) fail(409, 'closed', 'this callout has expired');
        await tx.insert(calloutReplies).values({ calloutId: id, userId: me.id, kind: r.kind, at: now });
        if (r.kind === 'decline') {
          await tx
            .update(calloutPlayers)
            .set({ state: 'declined', at: now })
            .where(and(eq(calloutPlayers.calloutId, id), eq(calloutPlayers.userId, me.id)));
          await tx.update(callouts).set({ state: 'declined', updatedAt: now, endedAt: now }).where(eq(callouts.id, id));
          return 'declined' as const;
        }
        await tx
          .update(calloutPlayers)
          .set({ state: 'accepted', at: now })
          .where(and(eq(calloutPlayers.calloutId, id), eq(calloutPlayers.userId, me.id)));
        await tx
          .update(callouts)
          .set({ state: 'accepted', startAt: c!.startAt ?? now, updatedAt: now })
          .where(eq(callouts.id, id));
        return 'accepted' as const;
      });

      const c = await rowOf(id);
      if (outcome === 'accepted')
        await confirm(id).catch((e) =>
          d.log.error({ err: e, callout: id }, 'making the callout’s room (the sweep tries again)'),
        );
      else
        await d.notify.tell([c.challenger], {
          kind: 'callout.reply',
          title: `@${me.handle} declined your callout`,
          href: `/x/${id}`,
        });
      return view(id, me.id);
    },

    async cancel(me: { id: string; handle: string }, id: string): Promise<CalloutView> {
      const c = await rowOf(id);
      if (c.challenger !== me.id) fail(403, 'not_yours', 'only the challenger can cancel');
      if (!(OPEN_STATES as readonly string[]).includes(c.state)) fail(409, 'closed', `this callout is ${c.state}`);
      const now = clock();
      const [moved] = await db
        .update(callouts)
        .set({ state: 'cancelled', updatedAt: now, endedAt: now })
        .where(and(eq(callouts.id, id), inArray(callouts.state, [...OPEN_STATES])))
        .returning({ id: callouts.id });
      if (moved) {
        if (c.roomId) await d.rooms.close(c.roomId, 'callout cancelled').catch(() => undefined);
        const others = (await participants(id)).filter((u) => u !== me.id);
        await d.notify.tell(others, {
          kind: 'callout.cancelled',
          title: `@${me.handle} cancelled the callout`,
          href: `/x/${id}`,
        });
      }
      return view(id, me.id);
    },

    /** A new callout to the same person, from a finished one, starting now. */
    async rematch(me: { id: string; handle: string }, id: string): Promise<CalloutView> {
      const c = await rowOf(id);
      const ps = await playersOf(id);
      if (!ps.some((p) => p.userId === me.id)) fail(403, 'not_in_it', 'you were not in this callout');
      if (c.state !== 'done') fail(409, 'not_done', 'a rematch comes after the result');
      const who = await whoById(ps.map((p) => p.userId));
      const other = ps.find((p) => p.userId !== me.id && p.state === 'played');
      if (!other) fail(409, 'no_one', 'no one else played in it');
      return this.create(
        me,
        {
          to: who.get(other!.userId)!.handle,
          roundMin: c.roundMin as 5,
          when: { mode: 'now' },
          mode: c.mode,
          /* broadcast again only if the one asking for the rematch may */
          broadcast: c.broadcast && (await d.canBroadcast(me.id)),
        },
        { rematchOf: id },
      );
    },

    async report(me: { id: string }, id: string, why: string): Promise<void> {
      await rowOf(id);
      await db.insert(reports).values({ at: clock(), reporter: me.id, kind: 'callout', target: id, why: why.trim() });
    },

    async mine(userId: string): Promise<MyCallouts> {
      /* this person's callouts, and every player of them with their handle, asked together (one wait, not three) */
      const [rows, all] = await Promise.all([
        db
          .select({ c: callouts, me: calloutPlayers })
          .from(calloutPlayers)
          .innerJoin(callouts, eq(callouts.id, calloutPlayers.calloutId))
          .where(eq(calloutPlayers.userId, userId))
          .orderBy(desc(callouts.createdAt))
          .limit(100),
        db
          .select({ calloutId: calloutPlayers.calloutId, userId: calloutPlayers.userId, handle: profiles.handle })
          .from(calloutPlayers)
          .leftJoin(profiles, eq(profiles.userId, calloutPlayers.userId))
          .where(
            inArray(
              calloutPlayers.calloutId,
              db.select({ id: calloutPlayers.calloutId }).from(calloutPlayers).where(eq(calloutPlayers.userId, userId)),
            ),
          ),
      ]);
      const who = new Map(all.map((p) => [p.userId, { handle: p.handle }]));
      const row = (r: (typeof rows)[number]) => ({
        id: r.c.id as CalloutView['id'],
        state: r.c.state as CalloutView['state'],
        with: all
          .filter((p) => p.calloutId === r.c.id && p.userId !== userId)
          .map((p) => who.get(p.userId)?.handle ?? 'unknown'),
        challenger: who.get(r.c.challenger)?.handle ?? 'unknown',
        roundMin: r.c.roundMin,
        startAt: r.c.startAt,
        room: r.c.roomId,
        needsReply: r.c.state === 'open' && r.me.state === 'invited',
        at: r.c.createdAt,
      });
      const out: MyCallouts = { incoming: [], outgoing: [], upcoming: [], past: [] };
      for (const r of rows) {
        const v = row(r);
        if (v.needsReply) out.incoming.push(v);
        else if (['accepted', 'live'].includes(r.c.state)) out.upcoming.push(v);
        else if (r.c.state === 'open' && r.c.challenger === userId) out.outgoing.push(v);
        else if (r.c.state !== 'open') out.past.push(v);
      }
      out.upcoming.sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
      out.past = out.past.slice(0, 20);
      return out;
    },

    /** Shows on the public list: accepted or live callouts, soonest first (nothing from private profiles but a handle). */
    async shows(limit = 12): Promise<ShowRow[]> {
      const now = clock();
      const rows = await db
        .select()
        .from(callouts)
        .where(
          and(
            inArray(callouts.state, ['accepted', 'live']),
            sql`(${callouts.state} = 'live' or ${callouts.startAt} > ${now - 2 * 60 * MIN})`,
            /* not hidden from Live by an admin */
            sql`not exists (select 1 from ${liveHides} where ${liveHides.roomId} = ${callouts.roomId})`,
          ),
        )
        .orderBy(sql`case when ${callouts.state} = 'live' then 0 else 1 end`, asc(callouts.startAt))
        .limit(limit);
      if (!rows.length) return [];
      const ps = await db
        .select()
        .from(calloutPlayers)
        .where(
          inArray(
            calloutPlayers.calloutId,
            rows.map((r) => r.id),
          ),
        );
      const who = await whoById([...new Set(ps.map((p) => p.userId))]);
      return rows.map((r) => ({
        callout: r.id as ShowRow['callout'],
        state: r.state as 'accepted' | 'live',
        startAt: r.startAt,
        roundMin: r.roundMin,
        players: ps
          .filter((p) => p.calloutId === r.id && p.state !== 'declined')
          .map((p) => ({
            handle: who.get(p.userId)?.handle ?? 'unknown',
            displayName: who.get(p.userId)?.privacy === 'public' ? (who.get(p.userId)?.displayName ?? null) : null,
          })),
        watch: r.roomId ? `/w/${r.roomId}` : null,
      }));
    },

    /** The room changed: its callout goes on air, or finishes. Called for every room change; most rooms have no callout. */
    async onRoom(room: Room, events: ReadonlyArray<readonly [string, Record<string, unknown>]>): Promise<void> {
      const types = events.map(([t]) => t);
      if (!types.some((t) => ['room.bell', 'room.ended', 'room.closed'].includes(t))) return;
      const [c] = await db.select().from(callouts).where(eq(callouts.roomId, room.id));
      if (!c) return;
      const now = clock();
      const ps = await playersOf(c.id);
      const who = await whoById(ps.map((p) => p.userId));
      const names = ps
        .map((p) => who.get(p.userId))
        .filter(Boolean)
        .map((w) => text(w!))
        .join(' vs ');
      if (types.includes('room.bell') && c.state === 'accepted') {
        await db
          .update(callouts)
          .set({ state: 'live', liveAt: now, updatedAt: now })
          .where(and(eq(callouts.id, c.id), eq(callouts.state, 'accepted')));
        await d.notify.tell(
          ps.map((p) => p.userId),
          { kind: 'callout.live', title: 'Your duel is on air', body: names, href: `/x/${c.id}` },
        );
        /* the people who follow them hear it too (in the app only) */
        const fans = await db
          .select({ id: follows.follower })
          .from(follows)
          .where(
            inArray(
              follows.followee,
              ps.map((p) => p.userId),
            ),
          )
          .limit(FOLLOWERS_TOLD * 2);
        const skip = new Set(ps.map((p) => p.userId));
        await d.notify.tell([...new Set(fans.map((f) => f.id))].filter((u) => !skip.has(u)).slice(0, FOLLOWERS_TOLD), {
          kind: 'callout.live',
          title: `${names} is live`,
          body: `${c.roundMin} minutes, paper money`,
          href: `/w/${room.id}`,
        });
      }
      if (types.includes('room.ended') && !['done', 'cancelled'].includes(c.state)) {
        const fin = realFinishes(room).filter((f) => ps.some((p) => p.userId === f.user));
        const played = new Set(fin.map((f) => f.user));
        const top = fin.filter((f) => !f.dq).sort((a, b) => a.finish - b.finish);
        const winner = top.length ? top[0]!.user : null;
        await db.transaction(async (tx) => {
          await tx
            .update(callouts)
            .set({ state: 'done', winner, endedAt: now, updatedAt: now })
            .where(eq(callouts.id, c.id));
          for (const p of ps)
            await tx
              .update(calloutPlayers)
              .set({ state: played.has(p.userId) ? 'played' : p.state === 'accepted' ? 'no_show' : p.state })
              .where(and(eq(calloutPlayers.calloutId, c.id), eq(calloutPlayers.userId, p.userId)));
        });
        const win = winner ? who.get(winner) : null;
        const margin = marginOf(fin);
        const loser = ps.map((p) => who.get(p.userId)).find((w) => w && w.id !== winner && played.has(w.id));
        const noShows = ps
          .filter((p) => !played.has(p.userId) && p.state === 'accepted')
          .map((p) => who.get(p.userId))
          .filter(Boolean) as Who[];
        await d.notify.tell(
          ps.map((p) => p.userId),
          {
            kind: 'callout.result',
            title: win ? `${text(win)} won` : 'The duel is over',
            body:
              (win && loser && margin != null ? `${text(win)} beat ${text(loser)} by ${money(margin)}. ` : '') +
              (noShows.length ? `${noShows.map(text).join(', ')} did not play.` : ''),
            href: `/x/${c.id}`,
          },
        );
      }
      if (types.includes('room.closed') && !['done', 'cancelled'].includes(c.state)) {
        await db
          .update(callouts)
          .set({ state: 'cancelled', endedAt: now, updatedAt: now })
          .where(eq(callouts.id, c.id));
      }
    },

    /** Everything that happens by the clock: reminders before a set time, callouts nobody answered, shows nobody came to, and
     *  a room that could not be made when the answer came. Safe to run as often as you like. */
    async sweep(): Promise<{ reminded: number; expired: number; made: number }> {
      const now = clock();
      let reminded = 0,
        expired = 0,
        made = 0;
      /* an accepted callout with no room (making it failed): try again */
      for (const c of await db
        .select()
        .from(callouts)
        .where(and(eq(callouts.state, 'accepted'), sql`${callouts.roomId} is null`))) {
        await confirm(c.id)
          .then(() => made++)
          .catch((e) => d.log.error({ err: e, callout: c.id }, 'making the callout’s room'));
      }
      /* reminders: 15 minutes before a set time */
      for (const c of await db
        .select()
        .from(callouts)
        .where(
          and(
            eq(callouts.state, 'accepted'),
            sql`${callouts.remindedAt} is null`,
            eq(callouts.when, 'at'),
            sql`${callouts.startAt} <= ${now + REMIND_BEFORE}`,
            sql`${callouts.startAt} > ${now - 2 * 60 * MIN}`,
          ),
        )) {
        const [claimed] = await db
          .update(callouts)
          .set({ remindedAt: now })
          .where(and(eq(callouts.id, c.id), sql`${callouts.remindedAt} is null`))
          .returning({ id: callouts.id });
        if (!claimed) continue;
        await d.notify.tell(await participants(c.id), {
          kind: 'callout.reminder',
          title: 'Your duel starts soon',
          body: c.startAt ? `Starts ${when(c.startAt)}. Take your seat.` : '',
          href: `/x/${c.id}`,
        });
        reminded++;
      }
      /* nobody answered in time */
      for (const c of await db
        .select()
        .from(callouts)
        .where(and(eq(callouts.state, 'open'), lt(callouts.expiresAt, now)))) {
        const [moved] = await db
          .update(callouts)
          .set({ state: 'expired', endedAt: now, updatedAt: now })
          .where(and(eq(callouts.id, c.id), eq(callouts.state, 'open')))
          .returning({ id: callouts.id });
        if (moved) {
          await d.notify.tell([c.challenger], {
            kind: 'callout.expired',
            title: 'A callout of yours expired',
            body: 'Nobody answered in time.',
            href: `/x/${c.id}`,
          });
          expired++;
        }
      }
      /* a set time that came and went without the show going on air */
      for (const c of await db
        .select()
        .from(callouts)
        .where(and(eq(callouts.state, 'accepted'), sql`${callouts.startAt} < ${now - NO_SHOW_AFTER}`))) {
        const [moved] = await db
          .update(callouts)
          .set({ state: 'expired', endedAt: now, updatedAt: now })
          .where(and(eq(callouts.id, c.id), eq(callouts.state, 'accepted')))
          .returning({ id: callouts.id });
        if (moved) {
          if (c.roomId) await d.rooms.close(c.roomId, 'callout never started').catch(() => undefined);
          await d.notify.tell(await participants(c.id), {
            kind: 'callout.expired',
            title: 'The duel did not start',
            body: 'Its time passed with nobody on air.',
            href: `/x/${c.id}`,
          });
          expired++;
        }
      }
      return { reminded, expired, made };
    },

    /** the winner's profit over the second place, for a finished callout (its result card) */
    async margin(id: string): Promise<number | null> {
      const c = await rowOf(id);
      if (c.state !== 'done' || !c.roomId) return null;
      const room = await d.rooms.get(c.roomId).catch(() => null);
      if (!room) return null;
      const ps = new Set(await participants(id));
      return marginOf(realFinishes(room).filter((f) => ps.has(f.user)));
    },
    /** the host deleted the room before it went on air: the callout is cancelled and the other people are told */
    async roomDeleted(roomId: string): Promise<void> {
      const [c] = await db.select().from(callouts).where(eq(callouts.roomId, roomId));
      if (!c || !(OPEN_STATES as readonly string[]).includes(c.state)) return;
      const now = clock();
      await db.update(callouts).set({ state: 'cancelled', endedAt: now, updatedAt: now }).where(eq(callouts.id, c.id));
      const others = (await participants(c.id)).filter((u) => u !== c.challenger);
      await d.notify.tell(others, {
        kind: 'callout.cancelled',
        title: 'The duel was deleted',
        href: `/x/${c.id}`,
      });
    },
    /** the callout a room belongs to, if it has one */
    async ofRoom(roomId: string) {
      const [c] = await db.select().from(callouts).where(eq(callouts.roomId, roomId));
      return c ?? null;
    },
    row: rowOf,
    async adminCancel(id: string): Promise<void> {
      const c = await rowOf(id);
      if (!(OPEN_STATES as readonly string[]).includes(c.state)) fail(409, 'closed', `this callout is ${c.state}`);
      const now = clock();
      await db.update(callouts).set({ state: 'cancelled', endedAt: now, updatedAt: now }).where(eq(callouts.id, id));
      if (c.roomId) await d.rooms.close(c.roomId, 'cancelled by an operator').catch(() => undefined);
      await d.notify.tell(await participants(id), {
        kind: 'callout.cancelled',
        title: 'A callout was cancelled',
        body: 'An operator cancelled it.',
        href: `/x/${id}`,
      });
    },
  };
}
export type CalloutService = ReturnType<typeof createCalloutService>;
