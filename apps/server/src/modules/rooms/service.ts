// The room service: every rule about a room lives here, once. Routes call it; the store only persists.
// Ported from server/lib/rooms.js (tag v7-final). Changes to one room run one at a time (a lock per room), and each write
// carries the version it read, so a second server could never silently overwrite the first.
import {
  type BoutEnd,
  modeOf,
  type Heat,
  type LedgerEvent,
  type MailStatus,
  type Pass,
  type Room,
  type RoomMode,
} from '@earnduel/contract';
import { chainHash, ZERO_HASH } from '@earnduel/contract/ledger';
import type { PassLink, Store } from '../../db/store';
import { newId, newToken, tokenHash } from '../../core/crypto';
import { fail } from '../../core/errors';
import { validTz } from '../mail/passfacts';

/** Seats whose pass left or was cancelled, and that nobody still in the room holds. A cancelled pass keeps the seat code it
 *  was given; the next pass may be given that same code, and that person is in the room. */
export function seatsOut(passes: Pick<Pass, 'seat' | 'status' | 'left'>[]): Set<string> {
  const held = new Set(passes.filter((p) => p.status !== 'revoked' && !p.left && p.seat).map((p) => p.seat!));
  const out = new Set<string>();
  for (const p of passes) if ((p.left || p.status === 'revoked') && p.seat && !held.has(p.seat)) out.add(p.seat);
  return out;
}

const ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'] as const;
type Step = (typeof ORDER)[number];
const SIZES = [1, 2, 4, 8, 16];
const NAME = /^[^<>\u0000-\u001f]{1,48}$/;
const ENDED = ['ended', 'closed'];
const OPEN = ['draft', 'doors'];

const cleanName = (s: unknown, what: string): string => {
  const v = String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!NAME.test(v)) fail(400, 'bad_name', what + ' must be 1–48 characters with no markup');
  return v;
};
const int = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = v == null ? d : Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) fail(400, 'bad_number', `expected a whole number ${lo}–${hi}`);
  return n;
};
const seatCode = (n: number) => 'C-' + String(n).padStart(2, '0');

/** The heats of a field: up to 4 is a single final; 8 is two heats and a final; 16 adds two semi-finals. */
function bracket(size: number, roundMin: number): Heat[] {
  const final: Heat = {
    id: 'ht_final',
    stage: 'final',
    name: 'The final',
    seats: [],
    state: 'waiting',
    rounds: [{ n: 1, name: 'Final', min: roundMin, state: 'waiting', keep: 1 }],
  };
  if (size <= 4) return [final];
  const heats: Heat[] = [];
  for (let i = 1; i <= size / 4; i++)
    heats.push({
      id: 'ht_h' + i,
      stage: 'heat',
      name: 'Heat ' + i,
      seats: [],
      state: 'waiting',
      rounds: [{ n: 1, name: 'Heat ' + i, min: roundMin, state: 'waiting', keep: 2 }],
    });
  if (size === 16)
    for (let i = 1; i <= 2; i++)
      heats.push({
        id: 'ht_s' + i,
        stage: 'semi',
        name: 'Semi-final ' + i,
        seats: [],
        state: 'waiting',
        rounds: [{ n: 1, name: 'Semi-final ' + i, min: roundMin, state: 'waiting', keep: 2 }],
      });
  heats.push(final);
  return heats;
}

/** A Callout bout: one heat per round, the same seats each round, fresh accounts each round (the engine's round is the
 *  heat). Every seat still in goes through to the next round (`keep` 4); a seat out by the guardrail sits the rest out. */
function boutRounds(n: number, roundMin: number): Heat[] {
  return Array.from({ length: n }, (_, k) => ({
    id: 'ht_r' + (k + 1),
    stage: 'round' as const,
    name: 'Round ' + (k + 1),
    seats: [],
    state: 'waiting' as const,
    rounds: [{ n: 1, name: 'Round ' + (k + 1), min: roundMin, state: 'waiting' as const, keep: 4 }],
  }));
}

/** One seat's line in a round's standings, as the engine hands it over: what ranked it, and how it traded. */
export interface RoundRow {
  seat: string;
  net: number;
  locked?: boolean;
  openPct?: number;
  dq?: boolean;
  retPct?: number;
  ddPct?: number;
  fills?: number;
  wins?: number;
  losses?: number;
  /** Callout (a Paper room): the round's Edge and whether it counts; present, it places the seat (decided 25 Nov 2026) */
  edge?: number | null;
  edgeOk?: boolean;
}

export interface HostIdentity {
  edId: string;
  name: string;
}
export interface CreateRoomInput {
  name?: unknown;
  play?: unknown;
  size?: unknown;
  drum?: { roundMin?: unknown; breakMin?: unknown; preshowMin?: unknown; venue?: unknown; daySplit?: unknown } | null;
  timing?: { mode?: unknown; at?: unknown } | null;
  place?: { venue?: unknown; city?: unknown } | null;
  tz?: unknown;
  hostPlays?: unknown;
  mode?: unknown;
  sponsor?: unknown;
  listed?: unknown;
  /** broadcast the battle (the route checks the host may) */
  broadcast?: unknown;
  /** set by the server only (a callout, a solo session, a bout): never from a request body */
  origin?: { kind: 'callout' | 'solo' | 'quick' | 'bout'; id?: string; stake?: number };
  /** a bout's rounds, 1 to 5 (set by the server with origin `bout`) */
  rounds?: number;
}
export interface EditRoomInput {
  name?: unknown;
  play?: unknown;
  drum?: { roundMin?: unknown; breakMin?: unknown; preshowMin?: unknown } | null;
  timing?: { mode?: unknown; at?: unknown } | null;
  place?: { venue?: unknown; city?: unknown } | null;
  sponsor?: unknown;
  listed?: unknown;
  /** broadcast the battle (the route checks the host may) */
  broadcast?: unknown;
  mode?: unknown;
}

/** Easy or Hard from a request (absent: Easy) */
function cleanMode(v: unknown): RoomMode {
  if (v == null) return 'easy';
  if (v !== 'easy' && v !== 'hard') fail(400, 'bad_mode', 'the mode is Easy or Hard');
  return v as RoomMode;
}

/** Easy or Hard for a format: Open Floor is always Easy, since its trades are on the traders' own exchanges and the server
 *  cannot see when a trade is open */
function modeFor(play: unknown, v: unknown): RoomMode {
  const mode = cleanMode(v);
  if (mode === 'hard' && play === 'floor')
    fail(400, 'floor_is_easy', 'Open Floor contests are Easy: Hard needs Paper or a venue');
  return mode;
}

/** A show set for a time cannot go live or start before it: the doors (Go live) and the first bell both wait for the time the
 *  host chose. Shows set to "now" have no wait. */
function tooEarly(room: Pick<Room, 'timing'>, now: number, what: 'go live' | 'ring the bell'): void {
  const at = room.timing.mode === 'at' ? room.timing.at : undefined;
  if (at && now < at)
    fail(
      409,
      'too_early',
      `this show is set for ${new Date(at).toUTCString().replace(/:\d\d GMT$/, ' UTC')}: you can ${what} from then`,
    );
}

/** Whether a room is listed publicly: only a show with a set time can be (an upcoming list needs a time to sort by). */
function cleanListed(listed: unknown, timing: Room['timing']): boolean {
  if (listed !== true) return false;
  if (timing.mode !== 'at' || !timing.at)
    fail(400, 'list_needs_time', 'a show is listed with a set start time: choose the time first');
  return true;
}

/** The sponsor, or nothing: a name (plain text, up to 40 characters), and optionally its logo's address (one this server
 *  made: app.ts checks that before it gets here) and its website (https). A name alone (a string) is still accepted. */
const cleanSponsor = (v: unknown): { name: string; logo?: string; url?: string } | null => {
  const o = (typeof v === 'object' && v ? v : { name: v }) as { name?: unknown; logo?: unknown; url?: unknown };
  const name = String(o.name ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!name) return null;
  if (name.length > 40 || /[<>\u0000-\u001f]/.test(name))
    fail(400, 'bad_sponsor', 'the sponsor is up to 40 characters with no markup');
  const out: { name: string; logo?: string; url?: string } = { name };
  if (o.logo) out.logo = String(o.logo).slice(0, 300);
  if (o.url) {
    const url = String(o.url).trim();
    const ok = (() => {
      try {
        const u = new URL(url);
        return u.protocol === 'https:' && u.hostname.includes('.') && url.length <= 200 && !/[\s<>"]/.test(url);
      } catch {
        return false;
      }
    })();
    if (!ok) fail(400, 'bad_sponsor_url', 'the sponsor’s website is an https address, e.g. https://example.com');
    out.url = url;
  }
  return out;
};

export function createRoomService(store: Store, clock: () => number = Date.now, opts: { lobbyMs?: number } = {}) {
  /* one change at a time per room */
  const locks = new Map<string, Promise<unknown>>();
  function locked<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = locks.get(roomId) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.catch(() => {});
    locks.set(roomId, tail);
    void tail.then(() => {
      if (locks.get(roomId) === tail) locks.delete(roomId);
    });
    return run;
  }

  async function load(id: string): Promise<{ room: Room; ver: number }> {
    const r = await store.getRoom(id);
    if (!r) return fail(404, 'no_room', 'no such room');
    return r;
  }
  const get = async (id: string) => (await load(id)).room;

  async function append(room: Room, type: string, data: Record<string, unknown> = {}): Promise<LedgerEvent> {
    const last = await store.lastEvent(room.id);
    const base = {
      seq: last ? last.seq + 1 : 1,
      at: clock(),
      type,
      room: room.id,
      sim: room.play === 'paper' || !!room.sim,
      paper: room.play === 'paper',
      data,
      prev: last ? last.hash : ZERO_HASH,
    };
    const e: LedgerEvent = { ...base, hash: chainHash(base.prev, base) };
    await store.appendEvent(e);
    return e;
  }

  /* ---- whoever runs a live room (the engine) hears every change once it is written ---- */
  type Listener = (room: Room, events: ReadonlyArray<readonly [string, Record<string, unknown>]>) => void;
  const listeners = new Set<Listener>();

  /** read the room, change it, write it back at the version read, then append its events: all under the room's lock */
  function change<T>(
    roomId: string,
    fn: (room: Room, emit: (type: string, data?: Record<string, unknown>) => void) => T | Promise<T>,
    links: PassLink[] = [],
  ): Promise<{ room: Room; out: T }> {
    return locked(roomId, async () => {
      const { room, ver } = await load(roomId);
      const queued: Array<[string, Record<string, unknown>]> = [];
      const before = JSON.stringify(room);
      const out = await fn(room, (type, data = {}) => void queued.push([type, data]));
      /* nothing changed (a guest's page asks again, a bell that already rang): write nothing and tell no one. Every poll
         of an invite used to save the room and broadcast it to every socket, and a page that refetched on each of those
         broadcasts made a loop of hundreds a second */
      if (!queued.length && !links.length && JSON.stringify(room) === before) return { room, out };
      await store.putRoom(room, ver, links);
      for (const [type, data] of queued) await append(room, type, data);
      for (const fn of listeners) fn(structuredClone(room), queued);
      return { room, out };
    });
  }

  async function byToken(token: string): Promise<{ room: Room; pass: Pass }> {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{22,64}$/.test(token)) fail(404, 'no_pass', 'no such pass');
    const hit = await store.findPass(tokenHash(token));
    if (!hit) return fail(404, 'no_pass', 'no such pass');
    const room = await get(hit.roomId);
    const pass = room.passes.find((p) => p.id === hit.passId);
    if (!pass || pass.token !== token) return fail(404, 'no_pass', 'no such pass');
    return { room, pass };
  }
  const passIn = (room: Room, passId: string): Pass => {
    const p = room.passes.find((x) => x.id === passId);
    return p ?? fail(404, 'no_pass', 'no such pass');
  };
  const passOf = (room: Room, token: string): Pass => {
    const p = room.passes.find((x) => x.token === token);
    return p ?? fail(404, 'no_pass', 'no such pass');
  };

  /** moves a pass forward only; never backwards, never past revoked */
  function stepForward(room: Room, pass: Pass, to: Step, emit: (t: string, d?: Record<string, unknown>) => void) {
    if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
    const i = ORDER.indexOf(pass.status as Step),
      j = ORDER.indexOf(to);
    if (j <= i) return; // already there: idempotent
    for (let k = i + 1; k <= j; k++) {
      pass.history.push({ status: ORDER[k]!, at: clock() });
      emit('pass.' + ORDER[k], { pass: pass.id });
    }
    pass.status = to;
    /* taking the seat (joined, or ready straight from an earlier step): the reserved seat, unless it was taken */
    if (j >= ORDER.indexOf('joined') && !room.seats.some((s) => s.pass === pass.id)) {
      const used = new Set(room.seats.map((s) => s.code));
      if (!pass.seat || used.has(pass.seat)) {
        let n = 2;
        while (used.has(seatCode(n))) n++;
        pass.seat = seatCode(n);
      }
      room.seats.push({
        code: pass.seat,
        name: pass.name,
        role: 'player',
        pass: pass.id,
        ...(pass.person ? { person: pass.person } : {}),
        state: 'joined',
      });
      emit('seat.joined', { seat: pass.seat });
    }
    if (to === 'ready') {
      const s = room.seats.find((x) => x.code === pass.seat);
      if (s) {
        s.state = 'ready';
        emit('seat.ready', { seat: s.code });
      }
      if (!pass.admit) pass.admit = { state: 'waiting', at: clock() };
      autoAdmit(room, pass, emit);
    }
  }
  /** a quick duel has no host at the door: a player who says ready is in */
  function autoAdmit(room: Room, pass: Pass, emit: (t: string, d?: Record<string, unknown>) => void) {
    if (room.origin?.kind !== 'quick' || room.state !== 'doors' || pass.left) return;
    if (pass.admit?.state === 'admitted') return;
    pass.admit = { state: 'admitted', at: clock() };
    emit('pass.admitted', { pass: pass.id, seat: pass.seat, quick: true });
  }

  /** Online when empty: never a default city. */
  function cleanPlace(p: { venue?: unknown; city?: unknown } | null | undefined): Room['place'] | null {
    const place: NonNullable<Room['place']> = {};
    if (p)
      for (const k of ['venue', 'city'] as const) {
        const v = p[k];
        if (v && String(v).trim()) place[k] = cleanName(v, k === 'venue' ? 'The venue' : 'The city').slice(0, 40);
      }
    return Object.keys(place).length ? place : null;
  }
  function cleanTiming(t: { mode?: unknown; at?: unknown } | null | undefined): Room['timing'] {
    if (t?.mode === 'at') return { mode: 'at', at: int(t.at, clock(), clock() + 400 * 86400e3, 0) };
    return { mode: 'now' };
  }

  /* ---- the show's helpers ---- */
  /** the heats that feed a semi-final or the final: the semis feed the final (or the heats, when there are no semis);
   *  semi-final n is fed by heats 2n-1 and 2n */
  function feeders(room: Room, heat: Heat): Heat[] {
    if (heat.stage === 'heat') return [];
    /* a bout's round is fed by the round before it (everyone still in) */
    if (heat.stage === 'round') {
      const i = room.heats.indexOf(heat);
      return i > 0 ? [room.heats[i - 1]!] : [];
    }
    const semis = room.heats.filter((h) => h.stage === 'semi');
    if (heat.stage === 'final') return semis.length ? semis : room.heats.filter((h) => h.stage === 'heat');
    const i = semis.indexOf(heat);
    return room.heats.filter((h) => h.stage === 'heat').slice(i * 2, i * 2 + 2);
  }
  /** the next heat to play, with its seats filled in; an empty first-stage heat is skipped */
  function nextHeat(room: Room): Heat | null {
    for (const h of room.heats) {
      if (h.state !== 'waiting') continue;
      const from = feeders(room, h);
      if (from.some((f) => f.state !== 'done')) return null; // its players are not decided yet
      if (from.length) h.seats = from.flatMap((f) => f.through ?? []).slice(0, 4);
      if (!h.seats.length) {
        h.state = 'done';
        h.through = [];
        for (const r of h.rounds) r.state = 'done';
        continue;
      }
      return h;
    }
    return null;
  }
  /** the host's bell after a break: the heat whose doors are open starts its round */
  function bellNext(room: Room, emit: (t: string, d?: Record<string, unknown>) => void) {
    const heat = room.heats.find((h) => h.state === 'doors');
    const r = heat?.rounds.find((x) => x.state === 'waiting');
    if (!heat || !r) return;
    const now = clock();
    delete room.nextBellAt;
    heat.state = 'live';
    heat.bellAt = now;
    Object.assign(r, { state: 'live', from: now, to: now + r.min * 60000 });
    for (const code of heat.seats) {
      const s = room.seats.find((x) => x.code === code);
      if (s && s.state !== 'left') s.state = 'live';
    }
    room.state = 'live';
    emit('heat.bell', { heat: heat.id, seats: heat.seats });
    emit('round.start', { heat: heat.id, round: r.n });
  }

  /** Write a round's result: who finished where (realised profit after fees), who goes through, and each seat's state.
   *  The one place a round is scored, for a round that ran out and for an event the host ended. */
  function scoreRound(
    room: Room,
    heat: Heat,
    r: Heat['rounds'][number],
    rows: RoundRow[],
    emit: (t: string, d?: Record<string, unknown>) => void,
  ) {
    const gone = seatsOut(room.passes);
    const inHeat = new Set(heat.seats);
    /* the standings first, then anyone in the heat the engine did not rank. The place is the result (highest net). A seat put
       out (locked) is last; in a Hard contest a seat under the time rule (dq) is out of the ranking, after everyone still in.
       Neither goes through. */
    const hard = modeOf(room) === 'hard';
    const ranked = rows.filter((x) => inHeat.has(x.seat)).map((x) => (hard ? x : { ...x, dq: false }));
    for (const code of heat.seats) if (!ranked.some((x) => x.seat === code)) ranked.push({ seat: code, net: 0 });
    /* Callout ranks a Paper room's round on Edge: an Edge that counts, else −500 (his `seatKey`); a venue room on net */
    const byEdge = ranked.some((x) => x.edgeOk !== undefined);
    const key = (x: RoundRow) => (x.edgeOk && x.edge != null ? x.edge : -500);
    ranked.sort(
      (a, b) =>
        Number(!!a.locked) - Number(!!b.locked) ||
        Number(!!a.dq) - Number(!!b.dq) ||
        (byEdge ? key(b) - key(a) : 0) ||
        b.net - a.net,
    );
    const through = ranked
      .filter((x) => !gone.has(x.seat) && !x.locked && !x.dq)
      .slice(0, r.keep ?? 1)
      .map((x) => x.seat);
    r.state = 'done';
    delete r.holdMs;
    r.result = ranked.map((x, i) => ({
      seat: x.seat,
      rank: i + 1,
      net: Math.round(x.net * 100) / 100,
      ...(x.openPct != null ? { openPct: x.openPct } : {}),
      ...(x.dq ? { dq: true } : {}),
      ...(x.retPct != null ? { retPct: x.retPct } : {}),
      ...(x.ddPct != null ? { ddPct: x.ddPct } : {}),
      ...(x.fills != null ? { fills: x.fills } : {}),
      ...(x.wins != null ? { wins: x.wins } : {}),
      ...(x.losses != null ? { losses: x.losses } : {}),
      ...(x.edgeOk !== undefined ? { edge: x.edge ?? null, edgeOk: x.edgeOk } : {}),
      ...(x.locked ? { locked: true } : {}),
      ...(through.includes(x.seat) ? {} : { out: true }),
    }));
    heat.state = 'done';
    heat.through = through;
    emit('round.end', { heat: heat.id, round: r.n, result: r.result });
    emit('heat.done', { heat: heat.id, through });
    for (const code of heat.seats) {
      const s = room.seats.find((x) => x.code === code);
      if (!s) continue;
      const ok = through.includes(code);
      if (s.state !== 'left') s.state = ok ? 'through' : 'out';
      emit(ok ? 'seat.through' : 'seat.out', { seat: code, heat: heat.id });
    }
  }

  return {
    get,
    events: (roomId: string, after = 0, limit = 500) => store.events(roomId, after, limit),

    /** The host edits the contest before the bell. The field, the venue and the host's seat are fixed once the room exists. */
    async edit(roomId: string, body: EditRoomInput): Promise<Room> {
      const { room } = await change(roomId, (room) => {
        /* a callout's room keeps what both people agreed to; a solo session is fixed by the server. A solo session (a bout of
           one) may still have its broadcast switched before Go live, and only that */
        const soloBout = room.origin?.kind === 'bout' && room.size === 1;
        /* a bout of two seats or more keeps everything but its public listing, which its host may switch */
        const only = (key: string) => Object.keys(body).every((k) => k === key);
        if (
          room.origin &&
          !(soloBout && only('broadcast')) &&
          !(room.origin.kind === 'bout' && !soloBout && only('listed'))
        )
          fail(
            409,
            'fixed_room',
            room.origin.kind === 'callout'
              ? 'a callout’s room keeps what was agreed: start a new callout to change it'
              : room.origin.kind === 'quick'
                ? 'a quick duel’s settings are fixed'
                : 'a solo session’s settings are fixed',
          );
        if (!OPEN.includes(room.state)) fail(409, 'started', 'The format is fixed once the contest starts');
        if (body.broadcast !== undefined) {
          /* the seats join knowing whether they will be broadcast: it is chosen before Go live, not after */
          if (room.state !== 'draft' && (body.broadcast === true) !== !!room.broadcast)
            fail(409, 'broadcast_fixed', 'Whether this battle is broadcast is fixed once you go live');
          if (body.broadcast === true) room.broadcast = true;
          else delete room.broadcast;
        }
        if (body.name !== undefined) room.name = cleanName(body.name, 'The room name');
        if (body.play !== undefined) {
          if (body.play !== 'paper' && body.play !== 'floor')
            fail(400, 'bad_play', 'the format is Paper or Open Floor');
          if (room.play === 'canvas')
            fail(409, 'venue_fixed', 'a venue contest stays a venue contest: players’ accounts are made there');
          room.play = body.play as 'paper' | 'floor';
          room.sim = room.play === 'paper';
        }
        if (body.drum) {
          const d = body.drum;
          if (d.roundMin !== undefined) room.drum.roundMin = int(d.roundMin, 1, 120, room.drum.roundMin);
          if (d.breakMin !== undefined) room.drum.breakMin = int(d.breakMin, 0, 60, room.drum.breakMin);
          if (d.preshowMin !== undefined) room.drum.preshowMin = int(d.preshowMin, 0, 60, room.drum.preshowMin);
          for (const h of room.heats) for (const r of h.rounds) if (r.state === 'waiting') r.min = room.drum.roundMin;
        }
        if (body.timing !== undefined) room.timing = cleanTiming(body.timing);
        if (body.mode !== undefined) {
          /* the traders take their seats knowing the mode: it is fixed once the doors open */
          if (room.state !== 'draft' && cleanMode(body.mode) !== modeOf(room))
            fail(409, 'mode_fixed', 'Easy or Hard is fixed once the doors open');
          room.mode = cleanMode(body.mode);
        }
        if (room.play === 'floor' && modeOf(room) === 'hard')
          fail(400, 'floor_is_easy', 'Open Floor contests are Easy: Hard needs Paper or a venue');
        if (body.place !== undefined) {
          const place = cleanPlace(body.place);
          if (place) room.place = place;
          else delete room.place;
        }
        if (body.sponsor !== undefined) {
          const sponsor = cleanSponsor(body.sponsor);
          if (sponsor) room.sponsor = sponsor;
          else delete room.sponsor;
        }
        /* a show moved to "now" is no longer listed; listing asks for a set time */
        const listed =
          body.listed !== undefined
            ? cleanListed(body.listed, room.timing)
            : !!room.listed && room.timing.mode === 'at';
        if (listed) room.listed = true;
        else delete room.listed;
      });
      return room;
    },
    byToken,

    /** A host makes a room. The field is fixed from here. */
    async create(host: HostIdentity, body: CreateRoomInput): Promise<Room> {
      const name = cleanName(body.name, 'The room name');
      const play = body.play == null ? 'paper' : body.play;
      if (play !== 'floor' && play !== 'paper' && play !== 'canvas')
        return fail(400, 'bad_play', 'play is paper, floor or canvas');
      const size = int(body.size, 1, 16, 4);
      if (!SIZES.includes(size)) fail(400, 'bad_size', 'the field is 1, 2, 4, 8 or 16');
      const d = body.drum ?? {};
      const drum: Room['drum'] = {
        roundMin: int(d.roundMin, 1, 120, 30),
        breakMin: int(d.breakMin, 0, 60, 5),
        preshowMin: int(d.preshowMin, 0, 60, 5),
      };
      if (play === 'canvas') drum.venue = d.venue ? String(d.venue).slice(0, 32) : null;
      if (size === 16) drum.daySplit = !!d.daySplit;
      const timing = cleanTiming(body.timing);
      const place = cleanPlace(body.place);
      const sponsor = cleanSponsor(body.sponsor);
      /* a show, or a bout with two seats or more: its host may list it */
      const listed = (!body.origin || (body.origin.kind === 'bout' && size >= 2)) && cleanListed(body.listed, timing);
      /* a quick duel is never broadcast; a callout's room is when the callout said so; a bout with others is not, but a solo
         session (a bout of one, 1 Dec 2026) is when its host switched it on and may broadcast */
      const broadcast =
        body.broadcast === true &&
        body.origin?.kind !== 'quick' &&
        body.origin?.kind !== 'solo' &&
        (body.origin?.kind !== 'bout' || size === 1);
      const now = clock();
      const id = newId('rm', 14);
      const room: Room = {
        id,
        name,
        play,
        size: size as Room['size'],
        hostPlays: body.hostPlays === true,
        /* a quick duel and a solo session are practice: always Easy */
        mode: body.origin?.kind === 'quick' || body.origin?.kind === 'solo' ? 'easy' : modeFor(play, body.mode),
        ...(validTz(body.tz) ? { tz: body.tz as string } : {}),
        drum,
        timing,
        ...(place ? { place } : {}),
        ...(sponsor ? { sponsor } : {}),
        ...(listed ? { listed: true as const } : {}),
        ...(broadcast ? { broadcast: true as const } : {}),
        ...(body.origin
          ? {
              origin: {
                kind: body.origin.kind,
                ...(body.origin.id ? { id: body.origin.id } : {}),
                ...(body.origin.stake != null ? { stake: body.origin.stake } : {}),
              },
            }
          : {}),
        host: host.edId,
        state: 'draft',
        createdAt: now,
        sim: play === 'paper',
        seats: [
          {
            code: 'C-01',
            name: cleanName(host.name || 'Host', 'The host name'),
            role: 'host',
            person: host.edId,
            state: 'joined',
          },
        ],
        passes: [],
        heats:
          /* his fixed rounds only when asked for; a bout made from EarnDuel's setup plays EarnDuel's bracket (28 Nov 2026) */
          body.origin?.kind === 'bout' && body.rounds != null
            ? boutRounds(int(body.rounds, 1, 5, 1), drum.roundMin)
            : bracket(size, drum.roundMin),
        links: { watch: '/w/' + id },
      };
      await store.putRoom(room, null);
      await append(room, 'room.created', { name, play, size, host: host.edId });
      return room;
    },

    /** A viewer's snapshot never carries pass tokens, contacts, people or email delivery. */
    view(room: Room, role: 'host' | 'viewer'): Room {
      if (role === 'host') return room;
      const r = structuredClone(room);
      r.passes = r.passes.map(({ token: _t, contact: _c, person: _p, mail: _m, ...p }) => p);
      r.seats = r.seats.map(({ person: _p, ...s }) => s);
      return r;
    },

    /** One pass per invitee; invites close when the room is full. The seat is reserved when the pass is made. */
    async invite(roomId: string, body: { name?: unknown; contact?: unknown }): Promise<Pass> {
      const token = newToken();
      const passId = newId('ps', 12);
      const { out } = await change(
        roomId,
        (room, emit) => {
          if (ENDED.includes(room.state)) fail(409, 'room_over', 'this room has ended');
          const live = room.passes.filter((p) => p.status !== 'revoked');
          const places = room.size - (room.hostPlays ? 1 : 0); // the host's own seat is not a pass
          if (live.length >= places)
            fail(409, 'room_full', `the room is full (${places} pass${places === 1 ? '' : 'es'})`);
          const used = new Set(room.seats.map((s) => s.code).concat(live.map((p) => p.seat ?? '').filter(Boolean)));
          let n = 2;
          while (used.has(seatCode(n))) n++;
          const now = clock();
          const pass: Pass = {
            id: passId,
            token,
            name: cleanName(body.name, 'The invitee name'),
            ...(body.contact ? { contact: String(body.contact).slice(0, 120) } : {}),
            seat: seatCode(n),
            status: 'sent',
            history: [{ status: 'sent', at: now }],
            createdAt: now,
          };
          room.passes.push(pass);
          emit('pass.sent', { pass: pass.id, name: pass.name });
          return pass;
        },
        [{ tokenHash: tokenHash(token), passId }],
      );
      return out;
    },

    /** The pass email's delivery, recorded on the pass for the host. */
    /** the broadcast is off for this battle from now on (the host stopped it after Go live; that is final) */
    async broadcastOff(roomId: string): Promise<void> {
      await change(roomId, (room) => {
        delete room.broadcast;
      });
    },

    async setPassMail(roomId: string, passId: string, mail: { status: MailStatus; id?: string | null; why?: string }) {
      const { out } = await change(roomId, (room, emit) => {
        const pass = passIn(room, passId);
        pass.mail = {
          status: mail.status,
          at: clock(),
          ...(mail.id ? { id: String(mail.id).slice(0, 80) } : {}),
          ...(mail.why ? { why: String(mail.why).slice(0, 160) } : {}),
        };
        if (mail.status !== 'queued') emit('pass.mailed', { pass: pass.id, status: mail.status });
        return pass;
      });
      return out;
    },

    /** A pass becomes someone's: it (and its seat, once there is one) is linked to their account, so the result is kept
     *  on their profile. Once linked it stays with that account; one account holds one place in a room. */
    /** A pass (and its seat) becomes this person's. `name`, when given, is what the show calls them from now on (their
     *  @handle): the board, the broadcast and the result say who they are on EarnDuel, not what the host typed. */
    async linkPerson(roomId: string, passId: string, person: string, name?: string): Promise<Pass> {
      const { out } = await change(roomId, (room, emit) => {
        const pass = passIn(room, passId);
        if (room.origin?.kind === 'quick') fail(409, 'practice_only', 'a quick duel is practice only: it is not kept');
        if (pass.person === person) return pass;
        if (pass.person) fail(409, 'kept_by_other', 'this pass is already kept by another account');
        const elsewhere =
          room.passes.some((p) => p.id !== passId && p.person === person && p.status !== 'revoked') ||
          (room.hostPlays && room.host === person);
        if (elsewhere) fail(409, 'already_in_room', 'your account already has a place in this room');
        pass.person = person;
        const seat = pass.seat ? room.seats.find((s) => s.code === pass.seat) : undefined;
        if (seat) seat.person = person;
        if (name) {
          pass.name = cleanName(name, 'The name');
          if (seat) seat.name = pass.name;
        }
        emit('pass.kept', { pass: pass.id });
        return pass;
      });
      return out;
    },

    /** The room moves to another account (a host who signed in claims the rooms their browser made). */
    async rehost(roomId: string, from: string, to: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (room.host !== from) fail(403, 'not_host', 'only this room’s host can do that');
        room.host = to;
        const own = room.seats.find((s) => s.role === 'host');
        if (own) own.person = to;
        emit('room.claimed', {});
      });
      return room;
    },

    /** The invitee's page moves their pass forward (opened, accepted, joined). */
    async advance(token: string, to: Step): Promise<{ room: Room; pass: Pass }> {
      const { room: found } = await byToken(token);
      const { room, out } = await change(found.id, (room, emit) => {
        const pass = passOf(room, token);
        stepForward(room, pass, to, emit);
        return pass;
      });
      return { room, pass: out };
    },

    /** The invitee says they are ready (again, after being sent back), with what their device brings. */
    async ready(token: string, body: { camera?: unknown; mic?: unknown } = {}): Promise<{ room: Room; pass: Pass }> {
      const { room: found } = await byToken(token);
      const { room, out } = await change(found.id, (room, emit) => {
        const pass = passOf(room, token);
        if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
        if (pass.left) {
          if (!OPEN.includes(room.state)) fail(409, 'left', 'you left this show');
          pass.left = null;
          const s = room.seats.find((x) => x.pass === pass.id);
          if (s) s.state = 'joined';
        }
        const wasReady = pass.status === 'ready';
        stepForward(room, pass, 'ready', emit);
        pass.devices = { camera: body.camera === true, mic: body.mic === true };
        if (!pass.admit || pass.admit.state === 'sentback') {
          pass.admit = { state: 'waiting', at: clock() };
          if (wasReady) emit('seat.ready', { seat: pass.seat, again: true });
        }
        const s = room.seats.find((x) => x.code === pass.seat);
        if (s && s.state === 'joined') s.state = 'ready';
        autoAdmit(room, pass, emit);
        return pass;
      });
      return { room, pass: out };
    },

    /** An invitee leaves. Before the bell the seat frees (they may come back through the same link); after it, it is final. */
    async leave(token: string): Promise<{ room: Room; pass: Pass }> {
      const { room: found } = await byToken(token);
      const { room, out } = await change(found.id, (room, emit) => {
        const pass = passOf(room, token);
        if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
        if (pass.left) return pass;
        if (ORDER.indexOf(pass.status as Step) < 3) return pass; // never took the seat: nothing to leave
        pass.left = clock();
        pass.admit = null;
        const s = room.seats.find((x) => x.pass === pass.id);
        if (s) s.state = 'left';
        emit('seat.left', { seat: pass.seat, pass: pass.id, live: ['live', 'break'].includes(room.state) });
        return pass;
      });
      return { room, pass: out };
    },

    /** A quick duel remembers which pass started it (the page shows that player the opponent's link). */
    async markDuelStarter(roomId: string, passId: string): Promise<void> {
      await change(roomId, (room) => {
        if (room.origin?.kind === 'quick') room.origin.id = passId;
      });
    },

    /** A quick duel's opponent says who they are as they take the seat (before the bell; the pass and the seat take it). */
    async nameDuelist(token: string, name: unknown): Promise<void> {
      const { room: found } = await byToken(token);
      if (found.origin?.kind !== 'quick') return;
      await change(found.id, (room) => {
        if (!OPEN.includes(room.state)) return;
        const pass = passOf(room, token);
        pass.name = cleanName(name, 'Your name');
        const seat = room.seats.find((s) => s.pass === pass.id);
        if (seat) seat.name = pass.name;
      });
    },

    /** The host lets a waiting invitee in. */
    async admit(roomId: string, passId: string): Promise<Pass> {
      const { out } = await change(roomId, (room, emit) => {
        const pass = passIn(room, passId);
        if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
        if (pass.left) fail(409, 'left', pass.name + ' has left the room');
        if (!OPEN.includes(room.state)) fail(409, 'started', 'the show has started: nobody new can be let in');
        if (pass.status !== 'ready') fail(409, 'not_ready', pass.name + ' has not said they are ready yet');
        if (pass.admit?.state === 'admitted') return pass;
        pass.admit = { state: 'admitted', at: clock() };
        emit('pass.admitted', { pass: pass.id, seat: pass.seat });
        return pass;
      });
      return out;
    },

    /** Accept all: everyone who said ready and is still waiting. `filter` lets a venue room skip guests without an account. */
    async admitAll(roomId: string, eligible: (p: Pass) => boolean | Promise<boolean> = () => true): Promise<string[]> {
      const { out } = await change(roomId, async (room, emit) => {
        if (!OPEN.includes(room.state)) fail(409, 'started', 'the show has started: nobody new can be let in');
        const now = clock();
        const ids: string[] = [];
        for (const p of room.passes)
          if (p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting') && (await eligible(p))) {
            p.admit = { state: 'admitted', at: now };
            emit('pass.admitted', { pass: p.id, seat: p.seat, all: true });
            ids.push(p.id);
          }
        return ids;
      });
      return out;
    },

    /** The host sends an invitee back with a reason they will read. */
    async sendBack(roomId: string, passId: string, why: unknown): Promise<Pass> {
      const { out } = await change(roomId, (room, emit) => {
        const pass = passIn(room, passId);
        if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
        if (!OPEN.includes(room.state)) fail(409, 'started', 'the show has started: seats are closed');
        const w = String(why ?? '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 140);
        if (!w || /[<>\u0000-\u001f]/.test(w)) fail(400, 'bad_why', 'say why, in 1–140 characters with no markup');
        pass.admit = { state: 'sentback', why: w, at: clock() };
        emit('pass.sentback', { pass: pass.id, seat: pass.seat });
        return pass;
      });
      return out;
    },

    async revoke(roomId: string, passId: string): Promise<Pass> {
      const { out } = await change(roomId, (room, emit) => {
        const pass = passIn(room, passId);
        if (pass.status === 'revoked') return pass;
        const seat = pass.seat;
        pass.status = 'revoked';
        pass.history.push({ status: 'revoked', at: clock() });
        /* the code is free for the next pass. The event still names the seat, so a removal during a round locks that
           account; the cancelled pass itself no longer holds the code. */
        delete pass.seat;
        room.seats = room.seats.filter((s) => s.pass !== passId);
        emit('pass.revoked', { pass: passId, ...(seat ? { seat } : {}) });
        return pass;
      });
      return out;
    },

    /** Go live opens the doors; open seats never block it. */
    async doors(roomId: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (room.state !== 'draft') return;
        tooEarly(room, clock(), 'go live');
        room.state = 'doors';
        room.doorsAt = clock();
        emit('room.doors', { play: room.play });
      });
      return room;
    },

    /** Off air before the bell (V7's "Close the doors"): back to the draft, nothing started, the countdown stopped. */
    async closeDoors(roomId: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (room.state !== 'doors') fail(409, 'not_open', 'the doors are not open');
        room.state = 'draft';
        delete room.doorsAt;
        delete room.nextBellAt;
        emit('room.offair', {});
      });
      return room;
    },

    /** The host's bell (V7, R215). At the doors it starts a countdown (`countdownMs`, 15 s in a show) and the round
     *  opens when it ends (the engine rings `ring` then); with no countdown it rings now. On a break it starts the next
     *  heat now, before the break's time is up. A field with nobody in it does not start (V7, R409). */
    async callBell(roomId: string, countdownMs: number): Promise<Room> {
      const cur = await get(roomId);
      if (cur.state === 'break') return this.ring(roomId);
      if (cur.state === 'draft') fail(409, 'not_live', 'go live first: the doors open, then the bell');
      if (cur.state !== 'doors') return cur;
      tooEarly(cur, clock(), 'ring the bell');
      const inn = cur.passes.filter((p) => p.status !== 'revoked' && p.admit?.state === 'admitted').length;
      if (!cur.hostPlays && inn === 0)
        fail(409, 'empty_field', 'let someone in first: nobody is seated yet, so the bell would start an empty show');
      if (countdownMs <= 0) return this.ring(roomId);
      const { room } = await change(roomId, (room, emit) => {
        if (room.state !== 'doors' || room.nextBellAt) return;
        room.nextBellAt = clock() + countdownMs;
        emit('room.countdown', { at: room.nextBellAt });
      });
      return room;
    },

    /** The bell starts the show with whoever the host let in. It may ring with nobody let in; a guest still at the door stays out. */
    async ring(roomId: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (room.state === 'draft') fail(409, 'not_live', 'go live first: the doors open, then the bell');
        if (room.state === 'break') return bellNext(room, emit); // the next heat, after a break
        if (room.state !== 'doors') return;
        tooEarly(room, clock(), 'ring the bell');
        const inn = new Set(
          room.passes.filter((p) => p.status !== 'revoked' && p.admit?.state === 'admitted').map((p) => p.id),
        );
        /* a host who plays (hostPlays) is one of the field, first, in their own seat; everyone else came in through the door */
        const own = room.hostPlays ? room.seats.find((s) => s.role === 'host') : undefined;
        const players = [
          ...(own ? [own] : []),
          ...room.seats.filter(
            (s) => s.role === 'player' && ['joined', 'ready'].includes(s.state) && !!s.pass && inn.has(s.pass),
          ),
        ];
        const now = clock();
        room.state = 'live';
        room.bellAt = now;
        delete room.nextBellAt;
        const first = room.heats[0]!;
        first.seats = players.slice(0, 4).map((s) => s.code);
        /* a field of 8 or 16 plays in heats of four, in seat order; the later heats wait their turn */
        room.heats
          .filter((h) => h.stage === 'heat')
          .forEach((h, i) => (h.seats = players.slice(i * 4, i * 4 + 4).map((s) => s.code)));
        const playing = new Set(first.seats);
        first.state = 'live';
        if (room.doorsAt != null) first.doorsAt = room.doorsAt;
        first.bellAt = now;
        const r1 = first.rounds[0]!;
        Object.assign(r1, { state: 'live', from: now, to: now + r1.min * 60000 });
        for (const s of players) if (playing.has(s.code)) s.state = 'live';
        emit('room.bell', { seated: players.length, doorsAt: room.doorsAt ?? null });
      });
      return room;
    },

    /** One close for every end path: ended after the bell, closed before it. Ending mid-round writes that round's result
     *  (`rows`: its standings, flat) so the saved room says what happened, not that a heat is still live. */
    /** Throw the duel away. Only before it goes on air: still being set up, or at the door. A show that started, or one
     *  with a result, stays. */
    async remove(roomId: string): Promise<void> {
      await locked(roomId, async () => {
        const { room } = await load(roomId);
        if (room.state !== 'draft' && room.state !== 'doors')
          fail(409, 'started', 'A contest that has gone on air stays. End it instead.');
        if (!(await store.deleteRoom(room.id))) fail(404, 'no_room', 'no such room');
      });
    },

    /** `by` says who or what stopped it; a show closed once its last bell has gone is `finished`, whoever closes it */
    async close(roomId: string, why: unknown = 'host', rows: RoundRow[] = [], by: BoutEnd = 'host'): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (ENDED.includes(room.state)) return;
        const wasLive = room.state === 'live' || room.state === 'break';
        const heat = room.heats.find((h) => h.state === 'live');
        const r = heat?.rounds.find((x) => x.state === 'live' || x.state === 'hold');
        const ranOut =
          !!heat &&
          r?.state === 'live' &&
          !!r.to &&
          r.to <= clock() &&
          heat.rounds.every((x) => x === r || x.state === 'done') &&
          room.heats.every((h) => h === heat || h.state === 'done');
        if (heat && r) scoreRound(room, heat, r, rows, emit);
        room.state = wasLive ? 'ended' : 'closed';
        delete room.nextBellAt;
        if (wasLive && !ranOut && by !== 'finished') room.stoppedBy = by;
        if (wasLive) room.endedAt = clock();
        emit(wasLive ? 'room.ended' : 'room.closed', {
          why: String(why ?? 'host').slice(0, 40),
          by: ranOut ? 'finished' : by,
        });
      });
      return room;
    },

    /** The lobby after the show is over: closed (the host ended it, or its time passed). Idempotent; true when it was open. */
    async closeLobby(roomId: string): Promise<boolean> {
      let was = false;
      await change(roomId, (room) => {
        if (!room.lobbyUntil) return;
        was = true;
        delete room.lobbyUntil;
      });
      return was;
    },

    /* ---- the show: rounds, heats and breaks (the engine calls these; nothing starts on its own) ---- */

    /** Hear every change to every room once it is written (the engine's room actors). */
    onChange(fn: Listener): () => void {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },

    /** Rooms the engine must run after a restart: doors open, live or on a break. */
    active: () => store.roomsIn(['doors', 'live', 'break']),

    /** The round's clock ran out: write its result, decide who goes through, then a break before the next heat (or the
     *  end of the show after the final). `rows` is the round's standings, best first. Idempotent. */
    async endRound(roomId: string, heatId: string, rows: RoundRow[]): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        const heat = room.heats.find((h) => h.id === heatId);
        const r = heat?.rounds.find((x) => x.state === 'live' || x.state === 'hold');
        if (!heat || heat.state !== 'live' || !r) return;
        const now = clock();
        scoreRound(room, heat, r, rows, emit);
        const next = heat.stage === 'final' ? null : nextHeat(room);
        if (!next) {
          room.state = 'ended';
          room.endedAt = now;
          /* the result is final, but the call stays open so everyone can talk until the host ends it (a quick duel has no call) */
          if ((opts.lobbyMs ?? 0) > 0 && room.origin?.kind !== 'quick') room.lobbyUntil = now + opts.lobbyMs!;
          emit('room.ended', { why: 'result', by: 'finished' });
          return;
        }
        next.state = 'doors';
        next.doorsAt = now;
        room.state = 'break';
        /* the next heat follows the schedule after the break (V7: no bell per heat); the host can start it sooner */
        room.nextBellAt = now + (room.drum.breakMin ?? 0) * 60000;
        emit('room.break', { after: heat.id, next: next.id });
        emit('heat.doors', { heat: next.id });
      });
      return room;
    },

    /** The host stops the round's clock (and trading); resume gives back the time that was left. */
    async pause(roomId: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        if (room.state !== 'live') fail(409, 'not_live', 'only a running round can be paused');
        const heat = room.heats.find((h) => h.state === 'live');
        const r = heat?.rounds.find((x) => x.state === 'live');
        if (!heat || !r) return;
        r.state = 'hold';
        r.holdMs = Math.max(0, (r.to ?? clock()) - clock());
        emit('round.hold', { heat: heat.id, round: r.n, leftMs: r.holdMs });
      });
      return room;
    },
    async resume(roomId: string): Promise<Room> {
      const { room } = await change(roomId, (room, emit) => {
        const heat = room.heats.find((h) => h.state === 'live');
        const r = heat?.rounds.find((x) => x.state === 'hold');
        if (!heat || !r) return;
        r.state = 'live';
        r.to = clock() + (r.holdMs ?? 0);
        delete r.holdMs;
        emit('round.start', { heat: heat.id, round: r.n, resumed: true });
      });
      return room;
    },

    /* ---- video ---- */
    /** A seat's video connection changed (LiveKit's webhooks): connected, left or dropped, camera and mic on or off.
     *  Only a change is written; the event carries what it was before, so the console can say "back" or "dropped". */
    async media(
      roomId: string,
      code: string,
      m: { state?: 'on' | 'left' | 'dropped'; camera?: boolean; mic?: boolean },
    ): Promise<Room | null> {
      const cur = (await get(roomId)).seats.find((s) => s.code === code)?.media;
      const same =
        (m.state === undefined || m.state === cur?.state) &&
        (m.camera === undefined || m.camera === cur?.camera) &&
        (m.mic === undefined || m.mic === cur?.mic);
      if (same && cur) return null;
      const { room } = await change(roomId, (room, emit) => {
        const s = room.seats.find((x) => x.code === code);
        if (!s) return;
        const was = s.media?.state ?? null;
        s.media = {
          ...(s.media ?? { state: 'on' }),
          ...(m.state ? { state: m.state } : {}),
          ...(m.camera !== undefined ? { camera: m.camera } : {}),
          ...(m.mic !== undefined ? { mic: m.mic } : {}),
          at: clock(),
        };
        /* a seat that leaves the video drops its tracks with it */
        if (s.media.state !== 'on') {
          delete s.media.camera;
          delete s.media.mic;
        }
        emit('seat.media', {
          seat: code,
          state: s.media.state,
          was,
          camera: s.media.camera ?? null,
          mic: s.media.mic ?? null,
        });
      });
      return room;
    },

    /** A verified venue fill, written to the room's ledger. */
    async appendVenue(roomId: string, type: string, data: Record<string, unknown>) {
      return locked(roomId, async () => append(await get(roomId), type, data));
    },

    /** Load a fixture as it was written, chain and all (tests and demos). */
    async importFixture(fx: { room: Room; events: LedgerEvent[] }): Promise<Room> {
      const room = structuredClone(fx.room);
      await store.putRoom(
        room,
        null,
        room.passes.filter((p) => p.token).map((p) => ({ tokenHash: tokenHash(p.token!), passId: p.id })),
      );
      for (const e of fx.events) await store.appendEvent(e);
      return room;
    },
  };
}
export type RoomService = ReturnType<typeof createRoomService>;
