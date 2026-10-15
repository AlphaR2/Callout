// Callouts: one person calls out one to three others to a duel, in public. The others accept, decline or (one to one)
// suggest other times; the last answer makes the room (the challenger hosts it, each player has a pass linked to their
// account); a reminder goes out before it starts; the result is the room's, as the scoring engine reads it.
//
//   open ─ all answered, someone accepted ─► accepted ─ the bell ─► live ─ the show ends ─► done
//     │  └ one-to-one counter ─► countered ─ the challenger accepts a time ─► accepted
//     └─ everyone declined ─► declined       cancelled (the challenger, or the room closed) · expired (nobody answered, or nobody came)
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
import { moderate } from './moderation';
import type { Notifier } from './notify';

const MIN = 60_000;
const OPEN_STATES = ['open', 'countered', 'accepted'] as const;
/** how many of a person's followers hear that a show is live */
const FOLLOWERS_TOLD = 300;
const REMIND_BEFORE = 15 * MIN;
/** an accepted callout whose time came and went with nobody on air ends after this */
const NO_SHOW_AFTER = 3 * 60 * MIN;
const NOW_EXPIRES = 24 * 60 * MIN;
const OPEN_EXPIRES = 7 * 24 * 60 * MIN;

interface Log {
  error(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
}
/** what callouts need of the rooms service (rooms.ts' own types stay there) */
export interface RoomsApi {
  create(host: { edId: string; name: string }, body: Record<string, unknown>): Promise<Room>;
  invite(roomId: string, body: { name?: unknown; contact?: unknown }): Promise<Pass>;
  linkPerson(roomId: string, passId: string, person: string): Promise<Pass>;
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
  blocked: readonly string[];
  /** the web app's host, printed on cards and calendar entries */
  appOrigin: string;
  log: Log;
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

export function createCalloutService(d: CalloutDeps) {
  const { db, clock } = d;
  /* a person may start this many callouts an hour: it costs the others a notification each */
  const started = new Map<string, number[]>();

  async function whoByHandle(handles: string[]): Promise<Who[]> {
    if (!handles.length) return [];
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
      .where(
        inArray(
          profiles.handle,
          handles.map((h) => h.toLowerCase()),
        ),
      );
    return rows.filter((r) => r.handle) as Who[];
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
  const namesOf = (ws: Who[]) =>
    ws.length <= 2 ? ws.map(text).join(' and ') : ws.slice(0, -1).map(text).join(', ') + ' and ' + text(ws.at(-1)!);

  async function rowOf(id: string): Promise<Row> {
    const [r] = await db.select().from(callouts).where(eq(callouts.id, id));
    if (!r) fail(404, 'no_callout', 'no such callout');
    return r!;
  }
  const playersOf = (id: string) => db.select().from(calloutPlayers).where(eq(calloutPlayers.calloutId, id));
  const participants = async (id: string) => (await playersOf(id)).map((p) => p.userId);

  function checkSlots(slots: number[], max: number) {
    const now = clock();
    const clean = [...new Set(slots)].sort((a, b) => a - b);
    if (clean.length < 1 || clean.length > max)
      fail(400, 'bad_times', `offer ${max === 1 ? 'one time' : `one to ${max} times`}`);
    for (const t of clean) {
      if (t < now + CALLOUT.minLeadMin * MIN)
        fail(400, 'bad_times', `a time must be at least ${CALLOUT.minLeadMin} minutes ahead`);
      if (t > now + CALLOUT.maxLeadDays * 24 * 60 * MIN)
        fail(400, 'bad_times', `a time must be within ${CALLOUT.maxLeadDays} days`);
    }
    return clean;
  }

  /* ---- making the room, once the last answer is in ---- */
  async function confirm(id: string): Promise<void> {
    const c = await rowOf(id);
    if (c.state !== 'accepted' || c.roomId) return;
    const ps = await playersOf(id);
    const going = ps.filter((p) => p.state === 'accepted');
    const who = await whoById(going.map((p) => p.userId));
    const chal = who.get(c.challenger)!;
    const others = going.filter((p) => p.userId !== c.challenger).map((p) => who.get(p.userId)!);
    const title = clip(`${text(chal)} vs ${others.map(text).join(', ')}`, 48);
    const room = await d.rooms.create(
      { edId: c.challenger, name: chal.displayName ?? chal.handle },
      {
        name: title,
        play: 'paper',
        size: going.length <= 2 ? 2 : 4,
        hostPlays: true,
        drum: { roundMin: c.roundMin, breakMin: 0, preshowMin: 0 },
        timing: c.when === 'at' && c.startAt ? { mode: 'at', at: c.startAt } : { mode: 'now' },
      },
    );
    await d.linkRoom(room.id, c.challenger, 'host', 'C-01');
    for (const o of others) {
      const pass = await d.rooms.invite(room.id, { name: clip(o.displayName ?? o.handle, 48) });
      const linked = await d.rooms.linkPerson(room.id, pass.id, o.id);
      await d.linkRoom(room.id, o.id, 'seat', linked.seat ?? null);
    }
    await db
      .insert(plays)
      .values({ roomId: room.id, userId: c.challenger, mode: 'callout', at: clock() })
      .onConflictDoNothing();
    await db.update(callouts).set({ roomId: room.id, updatedAt: clock() }).where(eq(callouts.id, id));
    const starts = c.when === 'at' && c.startAt ? `Starts ${when(c.startAt)}.` : 'Starting now: take your seat.';
    await d.notify.tell(
      going.map((p) => p.userId),
      {
        kind: 'callout.accepted',
        title: `It’s on: ${text(chal)} vs ${others.map(text).join(', ')}`,
        body: `${starts} ${c.roundMin} minutes, paper money.`,
        href: `/x/${id}`,
      },
      { email: true },
    );
  }

  /* ---- a view for a page ---- */
  async function view(id: string, viewer?: string): Promise<CalloutView> {
    const c = await rowOf(id);
    const ps = await playersOf(id);
    const who = await whoById(ps.map((p) => p.userId));
    const tier = await tiers(ps.map((p) => p.userId));
    const mine = viewer ? ps.find((p) => p.userId === viewer) : undefined;
    const role = viewer === c.challenger ? 'challenger' : mine ? 'invitee' : 'viewer';
    const order = [...ps].sort(
      (a, b) => Number(b.userId === c.challenger) - Number(a.userId === c.challenger) || a.at - b.at,
    );
    const invitees = order.filter((p) => p.userId !== c.challenger);
    /* wins between the challenger and the first person called out, over finished callouts they were both in */
    let record: CalloutView['record'] = null;
    if (invitees[0]) {
      const a = c.challenger,
        b = invitees[0].userId;
      const both = await db
        .select({ winner: callouts.winner })
        .from(callouts)
        .where(
          and(
            eq(callouts.state, 'done'),
            sql`exists (select 1 from ${calloutPlayers} p where p.callout_id = ${callouts.id} and p.user_id = ${a})`,
            sql`exists (select 1 from ${calloutPlayers} p where p.callout_id = ${callouts.id} and p.user_id = ${b})`,
          ),
        );
      record = {
        challenger: both.filter((x) => x.winner === a).length,
        opponent: both.filter((x) => x.winner === b).length,
      };
    }
    let pass: string | null = null;
    if (mine && c.roomId && ['accepted', 'live'].includes(c.state) && viewer !== c.challenger) {
      const room = await d.rooms.get(c.roomId).catch(() => null);
      const p = room?.passes.find((x) => x.person === viewer && x.status !== 'revoked');
      if (p?.token) pass = `/pass/${p.token}`;
    }
    const canReply =
      !!viewer &&
      ((c.state === 'open' && mine?.state === 'invited') || (c.state === 'countered' && viewer === c.challenger));
    const done = c.state === 'done';
    return {
      id: c.id as CalloutView['id'],
      state: c.state as CalloutView['state'],
      roundMin: c.roundMin,
      when: c.when,
      slots: ['open', 'countered'].includes(c.state) ? c.slots : [],
      startAt: c.startAt,
      trash: c.trash,
      players: order.map((p) => {
        const w = who.get(p.userId);
        return {
          handle: w?.handle ?? 'unknown',
          displayName: w && w.privacy === 'public' ? w.displayName : null,
          image: w?.image ?? null,
          tier: tier.get(p.userId) ?? null,
          state: p.state as CalloutView['players'][number]['state'],
          challenger: p.userId === c.challenger,
          slot: p.slot,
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
        canReply,
        canCancel: role === 'challenger' && (OPEN_STATES as readonly string[]).includes(c.state),
        canRematch: !!mine && done && ps.length > 1,
        canReport: !!viewer && role !== 'challenger',
        console: role === 'challenger' && !!c.roomId && ['accepted', 'live'].includes(c.state),
        pass,
      },
    };
  }

  return {
    view,

    async create(
      me: { id: string; handle: string },
      input: CreateCallout,
      o: { rematchOf?: string } = {},
    ): Promise<CalloutView> {
      const now = clock();
      const handles = [...new Set(input.to.map((h) => h.toLowerCase().replace(/^@/, '')))];
      if (handles.includes(me.handle)) fail(400, 'self_callout', 'you cannot call yourself out');
      if (input.when.mode === 'at' && handles.length > 1 && input.when.slots.length > 1)
        fail(400, 'one_time', 'a callout to several people takes one time');
      const slots =
        input.when.mode === 'at' ? checkSlots(input.when.slots, handles.length > 1 ? 1 : CALLOUT.maxSlots) : [];
      const t = moderate(input.trash, d.blocked);
      if (!t.ok) fail(400, 'trash_refused', t.why);

      const recent = (started.get(me.id) ?? []).filter((x) => x > now - 3600_000);
      if (recent.length >= 10) fail(429, 'slow_down', 'too many callouts this hour; try again later');
      const [open] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(callouts)
        .where(and(eq(callouts.challenger, me.id), inArray(callouts.state, [...OPEN_STATES])));
      if (open!.n >= CALLOUT.maxOpen)
        fail(429, 'too_many_open', `you have ${CALLOUT.maxOpen} callouts open; wait for answers or cancel one`);

      const targets = await whoByHandle(handles);
      for (const h of handles)
        if (!targets.some((x) => x.handle === h)) fail(404, 'no_profile', `no one has the handle @${h}`);
      for (const w of targets) {
        if (await isBlocked(me.id, w.id)) fail(403, 'not_allowed', `you cannot call out @${w.handle}`);
        if (w.callouts === 'off') fail(403, 'callouts_off', `@${w.handle} is not taking callouts`);
        if (w.callouts === 'connections' && !(await connected(me.id, w.id)))
          fail(
            403,
            'not_connected',
            `@${w.handle} takes callouts from people they follow or who follow them: follow them first`,
          );
      }

      const id = newId('co', 14);
      const first = slots.at(-1) ?? now;
      const expiresAt = input.when.mode === 'at' ? first : now + NOW_EXPIRES;
      await db.transaction(async (tx) => {
        await tx.insert(callouts).values({
          id,
          challenger: me.id,
          state: 'open',
          roundMin: input.roundMin,
          when: input.when.mode,
          slots,
          startAt: null,
          trash: t.text,
          rematchOf: o.rematchOf ?? null,
          createdAt: now,
          updatedAt: now,
          expiresAt: Math.min(expiresAt, now + OPEN_EXPIRES),
        });
        await tx
          .insert(calloutPlayers)
          .values([
            { calloutId: id, userId: me.id, state: 'accepted', slot: null, at: now },
            ...targets.map((w) => ({ calloutId: id, userId: w.id, state: 'invited', slot: null, at: now })),
          ]);
      });
      recent.push(now);
      started.set(me.id, recent);
      if (started.size > 20_000) started.delete(started.keys().next().value!);

      const line =
        input.when.mode === 'now'
          ? 'Right now.'
          : slots.length === 1
            ? `At ${when(slots[0]!)}.`
            : `${slots.length} times offered.`;
      await d.notify.tell(
        targets.map((w) => w.id),
        {
          kind: 'callout.invited',
          title: `@${me.handle} called you out`,
          body: `${input.roundMin} minutes, paper money. ${line}${t.text ? ` “${t.text}”` : ''}`,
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
        const chal = me.id === c!.challenger;
        const invitees = ps.filter((p) => p.userId !== c!.challenger);

        const log = (kind: string, slots: number[] = []) =>
          tx.insert(calloutReplies).values({ calloutId: id, userId: me.id, kind, slots, note: '', at: now });
        const confirmWith = async (startAt: number | null) => {
          await tx
            .update(callouts)
            .set({ state: 'accepted', startAt: startAt ?? now, updatedAt: now })
            .where(eq(callouts.id, id));
          return 'confirm' as const;
        };

        /* the challenger answers a counter by choosing one of the new times */
        if (c!.state === 'countered') {
          if (!chal) fail(409, 'not_your_turn', 'the challenger is answering the new times');
          if (r.kind !== 'accept') fail(409, 'not_your_turn', 'accept one of the times, or cancel the callout');
          if (r.slot == null || !c!.slots.includes(r.slot)) fail(400, 'bad_time', 'choose one of the times offered');
          await log('accept', [r.slot]);
          await tx.update(calloutPlayers).set({ slot: r.slot }).where(eq(calloutPlayers.calloutId, id));
          return confirmWith(r.slot);
        }
        if (c!.state !== 'open') fail(409, 'closed', `this callout is ${c!.state}`);
        if (chal) fail(409, 'your_callout', 'you started this callout: wait for the answers, or cancel it');
        if (mine.state !== 'invited') fail(409, 'answered', 'you already answered');
        if (c!.expiresAt < now) fail(409, 'closed', 'this callout has expired');

        if (r.kind === 'decline') {
          await log('decline');
          await tx
            .update(calloutPlayers)
            .set({ state: 'declined', at: now })
            .where(and(eq(calloutPlayers.calloutId, id), eq(calloutPlayers.userId, me.id)));
          const left = invitees.filter((p) => p.userId !== me.id && p.state === 'invited').length;
          const anyYes = invitees.some((p) => p.userId !== me.id && p.state === 'accepted');
          if (left === 0 && !anyYes) {
            await tx
              .update(callouts)
              .set({ state: 'declined', updatedAt: now, endedAt: now })
              .where(eq(callouts.id, id));
            return 'declined' as const;
          }
          if (left === 0)
            return confirmWith(
              c!.when === 'at' ? (invitees.find((p) => p.state === 'accepted')?.slot ?? c!.slots[0] ?? null) : null,
            );
          return 'declined-one' as const;
        }
        if (r.kind === 'counter') {
          if (invitees.length !== 1) fail(400, 'no_counter', 'only a one-to-one callout can be countered');
          const slots = checkSlots(r.slots, CALLOUT.maxSlots);
          await log('counter', slots);
          await tx
            .update(callouts)
            .set({
              state: 'countered',
              when: 'at',
              slots,
              expiresAt: Math.min(slots.at(-1)!, now + OPEN_EXPIRES),
              updatedAt: now,
            })
            .where(eq(callouts.id, id));
          return 'countered' as const;
        }
        /* accept: the time chosen from those on offer, or "now" */
        let slot: number | null = null;
        if (c!.when === 'at') {
          slot = r.slot ?? (c!.slots.length === 1 ? c!.slots[0]! : null);
          if (slot == null || !c!.slots.includes(slot)) fail(400, 'bad_time', 'choose one of the times offered');
          if (slot < now) fail(409, 'closed', 'that time has passed');
        }
        await log('accept', slot == null ? [] : [slot]);
        await tx
          .update(calloutPlayers)
          .set({ state: 'accepted', slot, at: now })
          .where(and(eq(calloutPlayers.calloutId, id), eq(calloutPlayers.userId, me.id)));
        const left = invitees.filter((p) => p.userId !== me.id && p.state === 'invited').length;
        if (left === 0) return confirmWith(slot);
        return 'accepted-one' as const;
      });

      const c = await rowOf(id);
      if (outcome === 'confirm') {
        await confirm(id).catch((e) =>
          d.log.error({ err: e, callout: id }, 'making the callout’s room (the sweep tries again)'),
        );
      } else if (outcome === 'countered') {
        await d.notify.tell(
          [c.challenger],
          {
            kind: 'callout.reply',
            title: `@${me.handle} suggested other times`,
            body: 'Pick one that suits you.',
            href: `/x/${id}`,
          },
          { email: true },
        );
      } else if (outcome === 'declined' || outcome === 'declined-one') {
        await d.notify.tell([c.challenger], {
          kind: 'callout.reply',
          title: `@${me.handle} declined your callout`,
          body: outcome === 'declined' ? 'No one is left to play.' : '',
          href: `/x/${id}`,
        });
      } else if (outcome === 'accepted-one') {
        await d.notify.tell([c.challenger], {
          kind: 'callout.reply',
          title: `@${me.handle} accepted your callout`,
          body: 'Waiting for the others.',
          href: `/x/${id}`,
        });
      }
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

    /** A new callout to the same people, from a finished one, starting now. */
    async rematch(me: { id: string; handle: string }, id: string): Promise<CalloutView> {
      const c = await rowOf(id);
      const ps = await playersOf(id);
      if (!ps.some((p) => p.userId === me.id)) fail(403, 'not_in_it', 'you were not in this callout');
      if (c.state !== 'done') fail(409, 'not_done', 'a rematch comes after the result');
      const who = await whoById(ps.map((p) => p.userId));
      const others = ps.filter((p) => p.userId !== me.id && p.state === 'played').map((p) => who.get(p.userId)!.handle);
      if (!others.length) fail(409, 'no_one', 'no one else played in it');
      return this.create(
        me,
        { to: others.slice(0, CALLOUT.maxInvitees), roundMin: c.roundMin as 5, when: { mode: 'now' }, trash: '' },
        { rematchOf: id },
      );
    },

    async report(me: { id: string }, id: string, why: string): Promise<void> {
      await rowOf(id);
      await db.insert(reports).values({ at: clock(), reporter: me.id, kind: 'callout', target: id, why: why.trim() });
    },

    async mine(userId: string): Promise<MyCallouts> {
      const rows = await db
        .select({ c: callouts, me: calloutPlayers })
        .from(calloutPlayers)
        .innerJoin(callouts, eq(callouts.id, calloutPlayers.calloutId))
        .where(eq(calloutPlayers.userId, userId))
        .orderBy(desc(callouts.createdAt))
        .limit(100);
      const ids = rows.map((r) => r.c.id);
      const all = ids.length
        ? await db.select().from(calloutPlayers).where(inArray(calloutPlayers.calloutId, ids))
        : [];
      const who = await whoById([...new Set(all.map((p) => p.userId))]);
      const row = (r: (typeof rows)[number]) => ({
        id: r.c.id as CalloutView['id'],
        state: r.c.state as CalloutView['state'],
        with: all
          .filter((p) => p.calloutId === r.c.id && p.userId !== userId)
          .map((p) => who.get(p.userId)?.handle ?? 'unknown'),
        challenger: who.get(r.c.challenger)?.handle ?? 'unknown',
        roundMin: r.c.roundMin,
        startAt: r.c.startAt,
        slots: r.c.slots,
        room: r.c.roomId,
        needsReply:
          (r.c.state === 'open' && r.me.state === 'invited') ||
          (r.c.state === 'countered' && r.c.challenger === userId),
        at: r.c.createdAt,
      });
      const out: MyCallouts = { incoming: [], outgoing: [], upcoming: [], past: [] };
      for (const r of rows) {
        const v = row(r);
        if (v.needsReply) out.incoming.push(v);
        else if (['accepted', 'live'].includes(r.c.state)) out.upcoming.push(v);
        else if (['open', 'countered'].includes(r.c.state) && r.c.challenger === userId) out.outgoing.push(v);
        else if (!['open', 'countered'].includes(r.c.state)) out.past.push(v);
      }
      out.upcoming.sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
      out.past = out.past.slice(0, 20);
      return out;
    },

    /** Shows that are on the public list: accepted or live callouts, soonest first (nothing from private profiles but a handle). */
    async shows(limit = 12): Promise<ShowRow[]> {
      const now = clock();
      const rows = await db
        .select()
        .from(callouts)
        .where(
          and(
            inArray(callouts.state, ['accepted', 'live']),
            sql`(${callouts.state} = 'live' or ${callouts.startAt} > ${now - 2 * 60 * MIN})`,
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
      const names = namesOf(ps.map((p) => who.get(p.userId)!).filter(Boolean));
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
        const second = top[1];
        const margin = winner && second ? top[0]!.net - second.net : null;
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
              (win && margin != null
                ? `${text(win)} beat ${namesOf(
                    ps
                      .filter((p) => p.userId !== winner)
                      .map((p) => who.get(p.userId)!)
                      .filter((w) => played.has(w.id)),
                  )} by ${money(margin)}. `
                : '') + (noShows.length ? `${namesOf(noShows)} did not play.` : ''),
            href: `/x/${c.id}`,
          },
          { email: true },
        );
      }
      if (types.includes('room.closed') && !['done', 'cancelled'].includes(c.state)) {
        await db
          .update(callouts)
          .set({ state: 'cancelled', endedAt: now, updatedAt: now })
          .where(eq(callouts.id, c.id));
      }
    },

    /** Everything that happens by the clock: reminders before a start, callouts nobody answered, shows nobody came to, and a
     *  room that could not be made when the last answer came. Safe to run as often as you like. */
    async sweep(): Promise<{ reminded: number; expired: number; made: number }> {
      const now = clock();
      let reminded = 0,
        expired = 0,
        made = 0;
      /* a confirmed callout with no room (making it failed): try again */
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
        const ps = (await playersOf(c.id)).filter((p) => p.state === 'accepted');
        await d.notify.tell(
          ps.map((p) => p.userId),
          {
            kind: 'callout.reminder',
            title: 'Your duel starts soon',
            body: c.startAt ? `Starts ${when(c.startAt)}. Take your seat.` : '',
            href: `/x/${c.id}`,
          },
          { email: true },
        );
        reminded++;
      }
      /* nobody answered in time */
      for (const c of await db
        .select()
        .from(callouts)
        .where(and(inArray(callouts.state, ['open', 'countered']), lt(callouts.expiresAt, now)))) {
        const ps = await playersOf(c.id);
        const yes = ps.filter((p) => p.userId !== c.challenger && p.state === 'accepted');
        if (c.state === 'open' && yes.length) {
          /* a multi-way callout whose time is near: those who said yes go ahead */
          await db
            .update(callouts)
            .set({
              state: 'accepted',
              startAt: yes[0]!.slot ?? c.slots[0] ?? now,
              updatedAt: now,
              expiresAt: now + OPEN_EXPIRES,
            })
            .where(and(eq(callouts.id, c.id), eq(callouts.state, 'open')));
          await confirm(c.id).catch((e) => d.log.error({ err: e, callout: c.id }, 'making the callout’s room'));
          made++;
          continue;
        }
        const [moved] = await db
          .update(callouts)
          .set({ state: 'expired', endedAt: now, updatedAt: now })
          .where(and(eq(callouts.id, c.id), inArray(callouts.state, ['open', 'countered'])))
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
      const top = realFinishes(room)
        .filter((f) => ps.has(f.user) && !f.dq)
        .sort((a, b) => a.finish - b.finish);
      return top.length > 1 ? top[0]!.net - top[1]!.net : null;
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
    /** callouts a person is in that are still going (for the account's deletion check) */
    async openFor(userId: string): Promise<number> {
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(calloutPlayers)
        .innerJoin(callouts, eq(callouts.id, calloutPlayers.calloutId))
        .where(and(eq(calloutPlayers.userId, userId), inArray(callouts.state, ['live'])));
      return r!.n;
    },
  };
}
export type CalloutService = ReturnType<typeof createCalloutService>;
