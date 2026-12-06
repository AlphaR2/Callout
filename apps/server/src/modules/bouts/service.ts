// Callout bouts on EarnDuel's own rooms (decided by Daniel, 28 Nov 2026). A bout is an EarnDuel contest made from the
// setup (the drum: field Solo, 2, 4, 8 or 16; pre-show, round and break), run through EarnDuel's passes, lobby with the
// door, console and desk, with the founder's mechanics on top: every heat ranked on Edge (rooms/service.ts), a coin
// stake, the prize pool, season points. This module only follows the room:
// - `register`: the room was made as a bout (POST /v1/rooms with `bout`): its row, and the host's.
// - `invited`: a pass went to someone's @handle: they are invited (the pass page is their way in).
// - `roomRang`: the host rang the bell: whoever is let in plays; stakes are held, the day's slot taken.
// - `roomClosed`: the room closed before the bell: the bout is off.
// - `roomEnded`: placed by the stage reached (final, semi, heat), then Edge in that heat; then points and coins.
// Nothing here starts, seats or lets anyone in: the room and its host do.
import { createHash, randomBytes } from 'node:crypto';
import type { BoutEnd, BoutView, Pass, Room } from '@earnduel/contract';
import { BOUT } from '@earnduel/contract';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { boutPlayers, bouts, follows, profiles } from '../../db/schema';
import { fail } from '../../core/errors';
import type { RoomService } from '../rooms/service';
import type { Points } from '../points/service';
import { spEdge, spPlace } from '../points/rules';
import { placeBout } from './placing';

type BoutRow = typeof bouts.$inferSelect;
type PlayerRow = typeof boutPlayers.$inferSelect;

/** prizes for the first three places (his 60 / 30 / 10%) */
const SHARE = [0.6, 0.3, 0.1];
/** the same group of players meeting more than this many times in a UTC day plays for no prize (coin rule 6) */
const SAME_GROUP_PER_DAY = 3;
/** how far a heat goes: a seat that reached a later stage places above one out earlier */

export interface BoutDeps {
  db: Db;
  clock: () => number;
  rooms: RoomService;
  points: Points;
  /** tell people (in-app notifications) */
  tell: (userIds: string[], say: { kind: string; title: string; body: string; href: string }) => Promise<void>;
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
}

const ipHash = (ip: string | null) =>
  ip
    ? createHash('sha256')
        .update('bout-ip|' + ip)
        .digest('hex')
        .slice(0, 24)
    : null;

export function createBouts(d: BoutDeps) {
  const { db, clock } = d;

  async function row(id: string): Promise<BoutRow> {
    const [b] = await db.select().from(bouts).where(eq(bouts.id, id));
    if (!b) fail(404, 'no_bout', 'no such bout');
    return b!;
  }
  const playersOf = (id: string) => db.select().from(boutPlayers).where(eq(boutPlayers.boutId, id));
  async function handleOf(userId: string) {
    const [p] = await db
      .select({ handle: profiles.handle, name: profiles.displayName, privacy: profiles.privacy })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    return p;
  }
  const boutOf = async (room: Room): Promise<BoutRow | null> =>
    room.origin?.kind === 'bout' && room.origin.id
      ? ((await db.select().from(bouts).where(eq(bouts.id, room.origin.id)))[0] ?? null)
      : null;

  /** a staked bout needs the stake, and at least the smallest one (decided 26 Nov 2026) */
  async function canStake(userId: string, stake: number) {
    if (!stake) return;
    const w = await d.points.wallet(userId);
    if (w.balance < Math.max(BOUT.minCoins, stake))
      fail(409, 'not_enough_coins', `this stake needs ${stake} coins: you have ${w.balance} (take the daily bonus)`);
  }

  /** what the viewer sees of a bout, with their own way in: the console (its host), their pass (a player), the watch page */
  async function view(b: BoutRow, viewer: string | null): Promise<BoutView> {
    const ps = await playersOf(b.id);
    const prof = ps.length
      ? await db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            name: profiles.displayName,
            privacy: profiles.privacy,
          })
          .from(profiles)
          .where(
            inArray(
              profiles.userId,
              ps.map((p) => p.userId),
            ),
          )
      : [];
    const pm = new Map(prof.map((p) => [p.userId, p]));
    const pv = (p: PlayerRow) => {
      const q = pm.get(p.userId);
      return {
        handle: q?.handle ?? 'someone',
        name: q && q.privacy !== 'private' ? q.name : null,
        host: p.host,
        state: p.state as BoutView['players'][number]['state'],
        seat: p.seat,
        place: p.place,
        edge: p.edge,
        coins: p.coins,
        pnl: p.pnl,
        sp: pts.get(p.userId)?.sp ?? null,
        scored: pts.get(p.userId)?.scored ?? null,
      };
    };
    const pts =
      b.state === 'done'
        ? await d.points.boutPoints(
            b.id,
            ps.map((p) => p.userId),
          )
        : new Map();
    const mine = viewer ? ps.find((p) => p.userId === viewer) : undefined;
    let pass: string | null = null;
    if (mine && !mine.host && mine.passId) {
      const room = await d.rooms.get(b.roomId).catch(() => null);
      const t = room?.passes.find((p) => p.id === mine.passId)?.token;
      pass = t ? '/pass/' + t : null;
    }
    return {
      id: b.id,
      room: b.roomId,
      title: b.title,
      state: b.state as BoutView['state'],
      solo: b.solo,
      open: b.open,
      market: b.market,
      rounds: b.rounds,
      roundMin: b.roundMin,
      ...(b.endReason ? { ended: b.endReason as BoutEnd } : {}),
      createdAt: b.createdAt,
      startAt: b.startAt,
      msg: b.msg,
      stake: b.stake,
      seats: b.seats,
      players: ps.sort((x, y) => Number(y.host) - Number(x.host) || x.at - y.at).map(pv),
      you: mine ? pv(mine) : null,
      links: {
        console: mine?.host ? '/host/' + b.roomId : null,
        pass,
        watch: '/w/' + b.roomId,
        result: '/r/' + b.roomId,
      },
    };
  }

  const newId = () => 'bt_' + randomBytes(9).toString('hex');

  /** before the room exists: may this person make a bout with this stake (a handle, and the coins for a staked one) */
  async function canMake(userId: string, size: number, stake: number) {
    const me = await handleOf(userId);
    if (!me?.handle) fail(403, 'finish_profile', 'choose your handle first');
    await canStake(userId, size > 1 ? stake : 0);
  }

  /** the room was made as a bout: its row (the stake, the field, the drum) and its host's */
  async function register(userId: string, id: string, room: Room, stake: number, ip: string | null) {
    const solo = room.size === 1;
    const now = clock();
    await db.insert(bouts).values({
      id,
      hostId: userId,
      roomId: room.id,
      title: room.name,
      state: 'lobby',
      solo,
      open: false,
      market: null,
      rounds: room.heats.length,
      roundMin: room.drum.roundMin,
      seats: room.size,
      startAt: room.timing.mode === 'at' && room.timing.at ? room.timing.at : now,
      msg: '',
      stake: solo ? 0 : stake,
      createdAt: now,
    });
    await db.insert(boutPlayers).values({
      boutId: id,
      userId,
      host: true,
      state: 'joined',
      seat: room.hostPlays ? 'C-01' : null,
      passId: null,
      ip: ipHash(ip),
      at: now,
    });
  }

  /** a staked bout needs the stake from every player, not just its host (29 Nov 2026): refuse a seat, readiness or the
   *  door to someone short of it (at least BOUT.minCoins, and the stake). Any other room, and a solo session, pass. */
  async function guard(room: Room, userId: string | null | undefined) {
    const b = await boutOf(room);
    if (!b || b.solo || !b.stake || b.state !== 'lobby') return;
    if (!userId) fail(403, 'sign_in_to_play', 'sign in to play a staked bout: it is played for coins');
    const w = await d.points.wallet(userId!);
    const need = Math.max(BOUT.minCoins, b.stake);
    if (w.balance < need)
      fail(
        409,
        'not_enough_coins',
        `${b.title} stakes ${b.stake} coins and you have ${w.balance}. Take your daily bonus in You, then come back.`,
      );
  }

  /** a pass went to someone's @handle in a bout room: they are invited; the pass (and its page) is their way in */
  async function invited(room: Room, pass: Pass) {
    const b = await boutOf(room);
    if (!b || b.state !== 'lobby' || !pass.person) return;
    await db
      .insert(boutPlayers)
      .values({ boutId: b.id, userId: pass.person, host: false, state: 'invited', passId: pass.id, at: clock() })
      .onConflictDoUpdate({
        target: [boutPlayers.boutId, boutPlayers.userId],
        set: { state: 'invited', passId: pass.id, at: clock() },
      });
    /* told now, not at the door: this bout needs coins they do not have */
    if (b.stake && !b.solo) {
      const w = await d.points.wallet(pass.person).catch(() => null);
      const need = Math.max(BOUT.minCoins, b.stake);
      if (w && w.balance < need)
        await d
          .tell([pass.person], {
            kind: 'bout.short',
            title: `${b.title} needs ${need} coins and you have ${w.balance}`,
            body: 'You cannot take a seat until you do. Take your daily bonus in You.',
            href: '/you',
          })
          .catch(() => undefined);
    }
  }

  /** the host rang the bell: whoever the host let in plays (and the host's own seat); each stake is held, the day's slot
   *  taken. Someone short of coins by now still plays, for no prize. */
  async function roomRang(room: Room) {
    const b = await boutOf(room);
    if (!b || b.state !== 'lobby') return;
    await db.update(bouts).set({ state: 'live' }).where(eq(bouts.id, b.id));
    const inn = room.passes.filter(
      (p) => p.person && p.seat && p.admit?.state === 'admitted' && !p.left && p.status !== 'revoked',
    );
    for (const p of inn)
      await db
        .insert(boutPlayers)
        .values({
          boutId: b.id,
          userId: p.person!,
          host: false,
          state: 'joined',
          seat: p.seat!,
          passId: p.id,
          at: clock(),
        })
        .onConflictDoUpdate({
          target: [boutPlayers.boutId, boutPlayers.userId],
          set: { state: 'joined', seat: p.seat!, passId: p.id },
        });
    /* anyone invited and not let in did not play */
    const inIds = new Set(inn.map((p) => p.person!));
    for (const p of await playersOf(b.id))
      if (!p.host && !inIds.has(p.userId))
        await db
          .update(boutPlayers)
          .set({ state: 'declined' })
          .where(and(eq(boutPlayers.boutId, b.id), eq(boutPlayers.userId, p.userId)));
    for (const p of await playersOf(b.id)) {
      if (p.state !== 'joined' || !p.seat) continue;
      if (b.stake) {
        const held = await d.points.boutCoins.hold(p.userId, b.id, b.title, b.stake).catch(() => null);
        if (held != null)
          await db
            .update(boutPlayers)
            .set({ staked: held })
            .where(and(eq(boutPlayers.boutId, b.id), eq(boutPlayers.userId, p.userId)));
        /* short of coins at the bell: they play on, and are told what that means for them */
        if (held == null || held < b.stake)
          await d
            .tell([p.userId], {
              kind: 'bout.short',
              title:
                held == null ? `You are playing ${b.title} with no stake` : `Your stake in ${b.title} is ${held} coins`,
              body:
                held == null
                  ? `You had under ${BOUT.minCoins} coins when the bell rang, so nothing was staked and there is no prize for you. Take your daily bonus in You.`
                  : `You had fewer than the ${b.stake} coins staked, so your stake is the ${held} you had.`,
              href: '/you',
            })
            .catch(() => undefined);
      }
      await d.points.boutStarted(p.userId, b.id, b.title, clock());
    }
  }

  /** the address someone took or readied a seat from, hashed: the linked-seat rule for prizes needs every seat's */
  async function seen(room: Room, userId: string | null | undefined, ip: string | null | undefined) {
    const b = await boutOf(room);
    const hash = ipHash(ip ?? null);
    if (!b || !userId || !hash || b.state !== 'lobby') return;
    await db
      .update(boutPlayers)
      .set({ ip: hash })
      .where(and(eq(boutPlayers.boutId, b.id), eq(boutPlayers.userId, userId)));
  }

  /** the seats of those who left a room's bout: what its public result places last */
  async function leftSeats(room: Room): Promise<string[]> {
    const b = await boutOf(room);
    return b ? (await playersOf(b.id)).filter((p) => p.state === 'left' && p.seat).map((p) => p.seat!) : [];
  }

  /** the room closed before the bell: the bout is off; nothing was staked yet */
  async function roomClosed(room: Room, by: BoutEnd = 'host') {
    const b = await boutOf(room);
    if (!b || b.state !== 'lobby') return;
    await db.update(bouts).set({ state: 'cancelled', settledAt: clock(), endReason: by }).where(eq(bouts.id, b.id));
    const ids = (await playersOf(b.id)).filter((p) => !p.host && p.state === 'invited').map((p) => p.userId);
    if (ids.length)
      await d.tell(ids, {
        kind: 'bout.cancelled',
        title: `${b.title} is off`,
        body: by === 'host' ? 'The host closed it before the bell.' : 'It was stopped before the bell.',
        href: '/you/bouts',
      });
  }

  /**
   * Stopped before its last bell (coin rule 11): no placing, no Edge, no prize, no season points. Stopped for it (an
   * operator, a halt, a fault): everyone's whole stake comes back, the 2% included, and nobody's day slot is used. Ended
   * early by its host: the same for everyone else; the host, and anyone who had already left, has left early and loses
   * the stake, so ending a losing bout cannot win it back. Every coin move happens once (its ref), so this can be run
   * again after a crash.
   */
  async function cancel(b: BoutRow, by: Exclude<BoutEnd, 'finished'>) {
    const ps = (await playersOf(b.id)).filter((p) => p.seat && (p.state === 'joined' || p.state === 'left'));
    const forfeits = (p: PlayerRow) => by === 'host' && (p.host || p.state === 'left');
    for (const p of ps) {
      let coins: number | null = null;
      if (forfeits(p)) {
        await d.points.boutSettled(p.userId, b.id, { edge: null, counted: 0, sp: 0 });
        if (p.staked) coins = -p.staked;
      } else {
        await d.points.boutCancelled(p.userId, b.id);
        if (p.staked) {
          await d.points.boutCoins.refund(p.userId, b.id, b.title, p.staked);
          coins = 0;
        }
      }
      await db
        .update(boutPlayers)
        .set({ coins, ...(by === 'host' && p.host ? { state: 'left' } : {}) })
        .where(and(eq(boutPlayers.boutId, b.id), eq(boutPlayers.userId, p.userId)));
    }
    await db.update(bouts).set({ state: 'cancelled', settledAt: clock(), endReason: by }).where(eq(bouts.id, b.id));
    for (const p of ps)
      await d
        .tell([p.userId], {
          kind: 'bout.cancelled',
          title: `${b.title} was stopped`,
          body: forfeits(p)
            ? 'It ended before its last bell. You count as having left early: your stake is not returned.'
            : p.staked
              ? `It ended before its last bell, so nobody is placed. Your ${p.staked} coins are back.`
              : 'It ended before its last bell, so nobody is placed.',
          href: '/you/bouts',
        })
        .catch(() => undefined);
  }

  /** the room ended: each seat placed by the stage it reached, then on Edge in its last heat; then points and coins.
   *  Only a bout that ran to its last bell is placed. */
  async function roomEnded(room: Room, by: BoutEnd = 'finished') {
    const b = await boutOf(room);
    if (!b || b.state !== 'live') return;
    if (by !== 'finished') return cancel(b, by);
    const ps = (await playersOf(b.id)).filter((p) => p.seat && (p.state === 'joined' || p.state === 'left'));
    const rows = placeBout(
      room,
      ps.map((p) => ({ who: p, seat: p.seat!, left: p.state === 'left' })),
    ).map((r) => ({ ...r, p: r.who, counted: r.edge == null ? 0 : 1 }));
    const n = rows.length;
    /* prizes: only between unlinked seats (no shared address), at least two of them, and not the same group again and again */
    const pool = b.solo || !b.stake ? 0 : await d.points.boutCoins.pool();
    const ips = rows.map((r) => r.p.ip);
    const linked = (r: (typeof rows)[number]) => !!r.p.ip && ips.filter((x) => x === r.p.ip).length > 1;
    const unlinked = rows.filter((r) => !linked(r)).length;
    const group = rows
      .map((r) => r.p.userId)
      .sort()
      .join(',');
    const today = Math.floor(clock() / 864e5) * 864e5;
    const sameToday = await sameGroupToday(group, today);
    for (const [i, r] of rows.entries()) {
      const place = i + 1;
      const sp = b.solo ? spEdge(r.edge) : spPlace(place, n) + 5;
      const scored = await d.points.boutSettled(r.p.userId, b.id, { edge: r.edge, counted: r.counted, sp });
      let coins: number | null = null;
      if (!b.solo && r.p.staked) {
        const share =
          r.edge != null && !r.out && n > 1 && unlinked >= 2 && !linked(r) && sameToday < SAME_GROUP_PER_DAY
            ? (SHARE[i] ?? 0)
            : 0;
        const prize = Math.round(pool * share * (scored ? 1 : 0.25));
        coins = await d.points.boutCoins.settle(r.p.userId, b.id, b.title, {
          staked: r.p.staked,
          edge: r.edge,
          left: r.left,
          prize,
        });
      }
      await db
        .update(boutPlayers)
        .set({ place, edge: r.edge, coins, pnl: r.pnl })
        .where(and(eq(boutPlayers.boutId, b.id), eq(boutPlayers.userId, r.p.userId)));
    }
    await db.update(bouts).set({ state: 'done', settledAt: clock(), endReason: by }).where(eq(bouts.id, b.id));
    if (rows.length && !b.solo)
      await d.tell(
        rows.map((r) => r.p.userId),
        {
          kind: 'bout.over',
          title: `${b.title} is over`,
          body: 'Placed by the stage reached, then on Edge. Your result and coins are in.',
          href: '/r/' + b.roomId,
        },
      );
  }

  /** how many bouts this same group of players finished today */
  async function sameGroupToday(group: string, day0: number) {
    const done = await db
      .select({ id: bouts.id })
      .from(bouts)
      .where(and(eq(bouts.state, 'done'), gte(bouts.settledAt, day0)));
    let k = 0;
    for (const x of done) {
      const g = (await playersOf(x.id))
        .filter((p) => p.place != null)
        .map((p) => p.userId)
        .sort()
        .join(',');
      if (g === group) k++;
    }
    return k;
  }

  /** your bouts: invites waiting (with your pass), the ones in the lobby or on air, the last 30 finished */
  async function mine(userId: string) {
    const rows = await db
      .select({ b: bouts, p: boutPlayers })
      .from(boutPlayers)
      .innerJoin(bouts, eq(bouts.id, boutPlayers.boutId))
      .where(eq(boutPlayers.userId, userId))
      .orderBy(desc(bouts.createdAt))
      .limit(60);
    const invites: BoutView[] = [],
      active: BoutView[] = [],
      past: BoutView[] = [];
    for (const r of rows) {
      /* an invite whose pass was left (declined on the pass page) or taken back is no longer waiting */
      if (r.p.state === 'invited' && r.b.state === 'lobby' && r.p.passId) {
        const room = await d.rooms.get(r.b.roomId).catch(() => null);
        const pass = room?.passes.find((x) => x.id === r.p.passId);
        if (!pass || pass.left || pass.status === 'revoked') {
          await db
            .update(boutPlayers)
            .set({ state: 'declined' })
            .where(and(eq(boutPlayers.boutId, r.b.id), eq(boutPlayers.userId, userId)));
          continue;
        }
      }
      /* a duel whose room was deleted before it went on air (Delete duel) is gone: it is not a lobby to go back to */
      if (r.b.state === 'lobby' || r.b.state === 'live') {
        const room = await d.rooms.get(r.b.roomId).catch(() => null);
        if (!room) {
          await db.update(bouts).set({ state: 'cancelled' }).where(eq(bouts.id, r.b.id));
          continue;
        }
      }
      const v = await view(r.b, userId);
      if (r.p.state === 'invited' && r.b.state === 'lobby') invites.push(v);
      else if (r.p.state === 'joined' && (r.b.state === 'lobby' || r.b.state === 'live')) active.push(v);
      else if (r.b.state === 'done' || r.b.state === 'cancelled') past.push(v);
    }
    return { invites, active, past: past.slice(0, 30) };
  }

  /** your friends: people you follow who follow you back */
  async function friends(userId: string) {
    const out = await db.select({ id: follows.followee }).from(follows).where(eq(follows.follower, userId));
    if (!out.length) return [];
    const back = await db
      .select({ id: follows.follower })
      .from(follows)
      .where(
        and(
          eq(follows.followee, userId),
          inArray(
            follows.follower,
            out.map((x) => x.id),
          ),
        ),
      );
    if (!back.length) return [];
    const rows = await db
      .select({ handle: profiles.handle, name: profiles.displayName, privacy: profiles.privacy })
      .from(profiles)
      .where(
        inArray(
          profiles.userId,
          back.map((x) => x.id),
        ),
      );
    return rows
      .filter((r) => r.handle)
      .map((r) => ({ handle: r.handle!, name: r.privacy === 'private' ? null : r.name }))
      .sort((a, z) => a.handle.localeCompare(z.handle));
  }

  return {
    friends,
    newId,
    canMake,
    guard,
    register,
    invited,
    roomRang,
    seen,
    leftSeats,
    roomClosed,
    roomEnded,
    get: async (id: string, viewer: string | null) => view(await row(id), viewer),
    mine,
    /** EarnDuel's bouts have no open seats: the host invites by @handle */
    open: async (): Promise<BoutView[]> => [],
    /** for tests: a bout's row */
    row,
  };
}
export type Bouts = ReturnType<typeof createBouts>;
