// Coin predictions (docs/COINS.md section 4; docs/CALLOUT.md): opening questions on rounds and on the big markets,
// pricing and taking buys and sales on the house's pm-AMM pool (curve.ts), and settling from the round's result or our
// price record. The market, the holding, the trade and the coins move in one transaction with the market's row locked;
// every coin move goes through predictions/house.ts. The house seeds each question and can lose no more than the seed;
// its week's losses and the seeds at risk are held to a budget, past which nothing new opens until Monday.
import { createHash } from 'node:crypto';
import {
  type AdminPredictions,
  PM_FEE_PCT,
  type PmList,
  type PmMarket,
  type PmPosition,
  type PmQuote,
  type Room,
} from '@earnduel/contract';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { pmarketPositions, pmarketTrades, pmarkets, profiles } from '../../db/schema';
import { fail, isApiError } from '../../core/errors';
import { newId } from '../../core/crypto';
import type { Points, Tx } from '../points/service';
import type { House } from '../predictions/house';
import { listable } from '../rooms/involved';
import * as curve from './curve';
import { type CallLevels, asks, callAnswer, marketStrike, strikeAbove } from './questions';

export interface PmSettings {
  roundSeed: number;
  marketSeed: number;
  /** house loss a week, the seeds at risk counted */
  weeklyBudget: number;
  /** coins one person may put into one question */
  personCap: number;
  /** a round question trades for this share of its round, and at least `roundMinOpenSec` */
  roundClosePct: number;
  roundMinOpenSec: number;
  /** a market question stops trading this share of its life before the end, and at least `marketMinBeforeMin` */
  marketClosePct: number;
  marketMinBeforeMin: number;
  /** a new market question this often, living this long */
  marketEveryMin: number;
  marketLifeMin: number;
}

export interface PmDeps {
  db: Db;
  clock: () => number;
  points: Pick<Points, 'coinTurn' | 'wallet'>;
  house: House;
  settings: PmSettings;
  rooms: { get(id: string): Promise<Room>; active(): Promise<Room[]> };
  /** a room whose results are a partner venue's: no questions */
  partner: (room: Room) => boolean;
  /** the market a room's price question is about (a bout locked to one, else the first listed) */
  marketOf: (room: Room) => Promise<string | null>;
  prices: {
    list(): Array<{ sym: string; price: number | null; stale: boolean }>;
    volOf(sym: string): number | null;
  };
  /** our one-minute candles */
  candles: (sym: string) => Promise<Array<{ t: number; c: number }>>;
  /** a call and its levels, with who made it (for a question asked about it) */
  callOf: (id: string) => Promise<(CallLevels & { userId: string }) | null>;
  /** every minute we have of a market between two times, oldest first */
  record: (sym: string, from: number, to: number) => Promise<Array<{ t: number; h: number; l: number }>>;
  /** where Zuby expects a market's price after this many hours, or null */
  expects: (sym: string, hours: number) => Promise<number | null>;
  /** a question about a market was just asked (the server's own: a USDC one may go beside it) */
  asked?: (id: string) => void;
  /** the markets the house asks about, busiest first */
  symbols: string[];
  tell: (userIds: string[], say: { kind: string; title: string; body: string; href: string }) => Promise<void>;
  /** the room's questions, to everyone in it */
  broadcast: (roomId: string, markets: PmMarket[]) => void;
  log: { warn(o: object, msg?: string): void; error(o: object, msg?: string): void };
  random?: () => number;
}

type Row = typeof pmarkets.$inferSelect;
type Held = typeof pmarketPositions.$inferSelect;
type Side = curve.Side;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const HOUR = 60 * MIN;
/** a round question must stop trading at least this long before its bell */
const BEFORE_BELL_MS = 30_000;
/** a price this fresh after the end settles the question; later, the candle of the minute it ended */
const FRESH_MS = 30_000;
const NO_PRICE_VOID_MS = 10 * MIN;
const HELD_VOID_MS = DAY;
const HISTORY = 120;
/** shares are kept to a millionth */
const down = (x: number) => Math.floor(x * 1e6 + 1e-3) / 1e6;
const cents = (p: number) => Math.round(p * 1000) / 10;
const feeOn = (coins: number) => Math.ceil((coins * PM_FEE_PCT) / 100 - 1e-9);
/** Monday 00:00 UTC of the week `t` is in (1 January 1970 was a Thursday) */
export const weekStart = (t: number) => {
  const day = Math.floor(t / DAY);
  return (day - ((day + 3) % 7)) * DAY;
};
const addressTag = (ip: string | null) =>
  ip
    ? createHash('sha256')
        .update('pm-ip|' + ip)
        .digest('hex')
        .slice(0, 24)
    : null;

export function createPmarkets(d: PmDeps) {
  const { db, clock, settings: s } = d;
  const random = d.random ?? Math.random;

  const poolOf = (m: Row): curve.Pool => ({ x: m.x, y: m.y, l: m.l });
  const stateOf = (m: Row, now: number): PmMarket['state'] =>
    m.status !== 'open' ? (m.status as 'yes') : m.heldAt != null ? 'held' : now >= m.closesAt ? 'closed' : 'open';
  const yesCents = (m: Row) => (m.status === 'yes' ? 100 : m.status === 'no' ? 0 : cents(curve.priceYes(poolOf(m))));

  async function views(rows: Row[]): Promise<PmMarket[]> {
    if (!rows.length) return [];
    const held = await db
      .select({ id: pmarketPositions.marketId, n: count() })
      .from(pmarketPositions)
      .where(
        and(
          inArray(
            pmarketPositions.marketId,
            rows.map((r) => r.id),
          ),
          gt(pmarketPositions.shares, 0),
        ),
      )
      .groupBy(pmarketPositions.marketId);
    const traders = new Map(held.map((h) => [h.id, h.n]));
    const now = clock();
    return rows.map((m) => ({
      id: m.id,
      currency: m.currency as 'coins',
      kind: m.kind as PmMarket['kind'],
      question: m.question,
      rule: m.rule,
      room: m.roomId,
      heat: m.heat,
      round: m.round,
      sym: m.sym,
      strike: m.strike,
      a: m.seatA,
      b: m.seatB,
      state: stateOf(m, now),
      yes: yesCents(m),
      openedAt: m.openedAt,
      closesAt: m.closesAt,
      settlesAt: m.settlesAt,
      heldAt: m.heldAt,
      volume: m.volume,
      traders: traders.get(m.id) ?? 0,
      settledPrice: m.resolvedPrice,
      voidWhy: m.voidWhy,
      twin: m.twin,
      history: m.hist,
      callId: m.callId,
      chain: null,
    }));
  }

  /** the pool as it stands now (time decay applied), and the house's shares with what the decay freed */
  function decayed(m: Row, now: number) {
    const x = curve.decay(poolOf(m), m.decayedAt, Math.min(now, m.closesAt), m.settlesAt);
    return {
      pool: x.pool,
      spareYes: m.spareYes + x.freed.yes,
      spareNo: m.spareNo + x.freed.no,
      decayedAt: Math.max(m.decayedAt, Math.min(now, m.closesAt)),
    };
  }

  function quoteBuy(pool: curve.Pool, side: Side, coins: number) {
    const fee = feeOn(coins),
      sets = coins - fee;
    const r = curve.buy(pool, side, sets);
    const shares = down(r.shares);
    return {
      pool: r.pool,
      sets,
      view: {
        action: 'buy' as const,
        side,
        shares,
        coins,
        fee,
        price: shares > 0 ? cents(sets / shares) : 0,
        after: cents(curve.priceYes(r.pool)),
      } satisfies PmQuote,
    };
  }
  function quoteSell(pool: curve.Pool, side: Side, shares: number) {
    const r = curve.sell(pool, side, shares);
    const gross = Math.floor(r.coins + 1e-6),
      fee = feeOn(gross);
    return {
      pool: r.pool,
      gross,
      /* the part of a coin the curve gave up and nobody is paid: the house keeps it as one of each share */
      kept: Math.max(0, r.coins - gross),
      view: {
        action: 'sell' as const,
        side,
        shares,
        coins: Math.max(0, gross - fee),
        fee,
        price: shares > 0 ? cents(r.coins / shares) : 0,
        after: cents(curve.priceYes(r.pool)),
      } satisfies PmQuote,
    };
  }

  function positionView(m: Row, h: Held): PmPosition {
    const now = clock();
    return {
      market: m.id,
      side: h.side as Side,
      shares: h.shares,
      paid: h.paid,
      got: h.got,
      value:
        stateOf(m, now) === 'open' || stateOf(m, now) === 'held'
          ? h.shares > 0
            ? quoteSell(decayed(m, now).pool, h.side as Side, h.shares).view.coins
            : 0
          : null,
      payout: h.payout,
    };
  }

  const rowOf = async (id: string): Promise<Row> => {
    const [m] = await db.select().from(pmarkets).where(eq(pmarkets.id, id));
    return m ?? fail(404, 'no_market', 'no such prediction');
  };
  const heldBy = async (marketId: string, userId: string) => {
    const [h] = await db
      .select()
      .from(pmarketPositions)
      .where(and(eq(pmarketPositions.marketId, marketId), eq(pmarketPositions.userId, userId)));
    return h;
  };

  /** the room's questions, to whoever is watching it */
  async function announce(roomId: string | null) {
    if (!roomId) return;
    const rows = await db
      .select()
      .from(pmarkets)
      .where(eq(pmarkets.roomId, roomId))
      .orderBy(desc(pmarkets.openedAt))
      .limit(12);
    d.broadcast(roomId, await views(rows));
  }

  /* ---------------- the house's budget ---------------- */

  async function budget(): Promise<AdminPredictions> {
    const now = clock(),
      from = weekStart(now);
    const [[atRisk], [closed]] = await Promise.all([
      db
        .select({ n: count(), seeds: sql<number>`coalesce(sum(${pmarkets.seed}), 0)::int` })
        .from(pmarkets)
        .where(and(eq(pmarkets.status, 'open'), eq(pmarkets.currency, 'coins'))),
      db
        .select({ net: sql<number>`coalesce(sum(${pmarkets.returned} - ${pmarkets.seed}), 0)::int` })
        .from(pmarkets)
        .where(and(ne(pmarkets.status, 'open'), gte(pmarkets.resolvedAt, from), eq(pmarkets.currency, 'coins'))),
    ]);
    const seeds = atRisk?.seeds ?? 0,
      netWeek = closed?.net ?? 0;
    const used = Math.max(0, -netWeek) + seeds;
    return {
      open: atRisk?.n ?? 0,
      seeds,
      netWeek,
      budget: s.weeklyBudget,
      left: Math.max(0, s.weeklyBudget - used),
      resetsAt: from + 7 * DAY,
      warn: used >= s.weeklyBudget * 0.8,
    };
  }
  /** when new questions start again, if the week's losses alone leave no room for one */
  async function resumesAt() {
    const b = await budget();
    return Math.max(0, -b.netWeek) + s.roundSeed > b.budget || (await d.house.playLow(s.roundSeed)) ? b.resetsAt : null;
  }

  /* ---------------- opening ---------------- */

  type Ask = {
    key: string;
    kind: PmMarket['kind'];
    question: string;
    rule: string;
    p0: number;
    seed: number;
    closesAt: number;
    settlesAt: number;
    roomId?: string;
    heat?: string;
    round?: number;
    sym?: string;
    strike?: number;
    seatA?: string;
    seatB?: string;
    callId?: string;
  };
  /* one at a time, so two rounds starting together cannot both take the last of the budget */
  let opening: Promise<unknown> = Promise.resolve();
  function open(a: Ask): Promise<boolean> {
    const run = opening.then(async () => {
      if ((await budget()).left < a.seed) return false;
      /* Play, the house's account, is running low: nothing new until the Monday top-up (docs/COINS.md section 2) */
      if (await d.house.playLow(a.seed)) return false;
      const now = clock();
      const { pool, spare } = curve.open(a.seed, a.p0);
      const { p0: _p0, key, ...q } = a;
      const id = newId('pm', 16);
      return db.transaction(async (tx) => {
        const made = await tx
          .insert(pmarkets)
          .values({
            ...q,
            id,
            key,
            openedAt: now,
            decayedAt: now,
            x: pool.x,
            y: pool.y,
            l: pool.l,
            spareYes: spare.yes,
            spareNo: spare.no,
            pot: a.seed,
            hist: [[now, cents(curve.priceYes(pool))]],
          })
          .onConflictDoNothing()
          .returning({ id: pmarkets.id });
        if (!made.length) return false;
        await d.house.move(tx, {
          userId: null,
          amt: -a.seed,
          kind: 'seed',
          marketId: id,
          ref: 'pm:seed:' + id,
          label: 'Seed · ' + a.question,
        });
        return true;
      });
    });
    opening = run.catch(() => undefined);
    return run;
  }

  /** a room whose rounds get questions: Paper, public (a bout or a listed show), our own results */
  const asksOn = (room: Room) =>
    room.play === 'paper' &&
    room.origin?.kind !== 'quick' &&
    (room.origin?.kind === 'bout' || listable(room)) &&
    !d.partner(room);

  async function playersOf(room: Room, heatId: string) {
    const heat = room.heats.find((h) => h.id === heatId);
    const seats = (heat?.seats ?? [])
      .map((code) => room.seats.find((x) => x.code === code))
      .filter((x) => !!x?.person && !x.sim && x.state !== 'left')
      .map((x) => x!);
    if (!seats.length) return [];
    const names = await db
      .select({ id: profiles.userId, handle: profiles.handle })
      .from(profiles)
      .where(
        inArray(
          profiles.userId,
          seats.map((x) => x.person!),
        ),
      );
    const handle = new Map(names.map((n) => [n.id, n.handle]));
    return seats.map((x) => ({ code: x.code, name: handle.get(x.person!) ? '@' + handle.get(x.person!) : x.name }));
  }

  /** a round is under way: open his two questions on it (once) */
  async function roundStarted(room: Room, heatId: string, n: number) {
    if (!asksOn(room)) return;
    const r = room.heats.find((h) => h.id === heatId)?.rounds.find((x) => x.n === n);
    if (!r || r.state !== 'live' || r.from == null || r.to == null) return;
    const now = clock();
    const closesAt = r.from + Math.round(Math.max(s.roundMinOpenSec * 1000, ((r.to - r.from) * s.roundClosePct) / 100));
    if (r.to - closesAt < BEFORE_BELL_MS || now >= closesAt) return;
    const base = `r:${room.id}:${heatId}:${n}:`;
    const [had] = await db
      .select({ id: pmarkets.id })
      .from(pmarkets)
      .where(inArray(pmarkets.key, [base + '1', base + '2']))
      .limit(1);
    if (had) return;
    const players = await playersOf(room, heatId);
    /* a solo round (one person on air) is asked too: people watching back them; "beats" needs a second person, so a
       solo round gets "finish green" and, where the market has a price, a price level */
    if (players.length < 1) return;
    const pick = <T>(a: T[]) => a[Math.floor(random() * a.length)]!;
    const common = { roomId: room.id, heat: heatId, round: n, seed: s.roundSeed, closesAt, settlesAt: r.to };
    const who = pick(players);
    await open({
      ...common,
      ...asks.green(who.name, n),
      key: base + '1',
      kind: 'green',
      seatA: who.code,
      p0: 0.5,
    });
    const sym = await d.marketOf(room);
    const px = sym ? d.prices.list().find((m) => m.sym === sym) : null;
    const vol = sym ? d.prices.volOf(sym) : null;
    const canPrice = !!sym && !!px?.price && !px.stale && !!vol;
    if (canPrice && (players.length < 2 || random() < 0.5)) {
      const { strike, p } = strikeAbove(px!.price!, vol!, (r.to - now) / MIN);
      await open({ ...common, ...asks.price(sym!, strike), key: base + '2', kind: 'price', sym: sym!, strike, p0: p });
    } else if (players.length > 1) {
      const k = Math.floor(random() * (players.length - 1));
      const a = players[k]!,
        b = players[k + 1]!;
      await open({
        ...common,
        ...asks.beats(a.name, b.name),
        key: base + '2',
        kind: 'beats',
        seatA: a.code,
        seatB: b.code,
        p0: 0.5,
      });
    }
    await announce(room.id);
  }

  /** the house's next market question, when one is due */
  async function marketDue() {
    const now = clock();
    const open_ = await db
      .select({ sym: pmarkets.sym, openedAt: pmarkets.openedAt })
      .from(pmarkets)
      .where(and(eq(pmarkets.kind, 'above'), eq(pmarkets.currency, 'coins'), gt(pmarkets.openedAt, now - 7 * DAY)))
      .orderBy(desc(pmarkets.openedAt));
    if (open_[0] && now - open_[0].openedAt < s.marketEveryMin * MIN) return false;
    const busy = new Set(
      (
        await db
          .select({ sym: pmarkets.sym })
          .from(pmarkets)
          .where(and(eq(pmarkets.kind, 'above'), eq(pmarkets.status, 'open'), gt(pmarkets.closesAt, now)))
      ).map((x) => x.sym),
    );
    /* the one asked about longest ago first */
    const last = (sym: string) => open_.find((x) => x.sym === sym)?.openedAt ?? 0;
    const order = d.symbols.filter((x) => !busy.has(x)).sort((a, b) => last(a) - last(b));
    for (const sym of order) {
      const px = d.prices.list().find((m) => m.sym === sym);
      const vol = d.prices.volOf(sym);
      if (!px?.price || px.stale || !vol) continue;
      const settlesAt = Math.ceil((now + s.marketLifeMin * MIN) / HOUR) * HOUR;
      const life = settlesAt - now;
      const closesAt = settlesAt - Math.round(Math.max(s.marketMinBeforeMin * MIN, (life * s.marketClosePct) / 100));
      if (closesAt <= now) return false;
      const expected = (await d.expects(sym, Math.round(life / HOUR)).catch(() => null)) ?? px.price;
      const { strike, p } = marketStrike(px.price, expected, vol, life / MIN);
      const key = `m:${sym}:${settlesAt}`;
      const made = await open({
        ...asks.above(sym, strike, settlesAt),
        key,
        kind: 'above',
        sym,
        strike,
        p0: p,
        seed: s.marketSeed,
        closesAt,
        settlesAt,
      });
      if (made && d.asked) {
        const [q] = await db.select({ id: pmarkets.id }).from(pmarkets).where(eq(pmarkets.key, key));
        if (q) d.asked(q.id);
      }
      return made;
    }
    return false;
  }

  /* ---------------- settling ---------------- */

  /** end a question once: pay the winners (or give back), return what is left to the house */
  async function resolve(id: string, outcome: 'yes' | 'no' | 'void', o: { price?: number; why?: string } = {}) {
    const done = await db.transaction(async (tx) => {
      const [m] = await tx.select().from(pmarkets).where(eq(pmarkets.id, id)).for('update');
      if (!m || m.status !== 'open') return null;
      const held = await tx
        .select()
        .from(pmarketPositions)
        .where(eq(pmarketPositions.marketId, id))
        .orderBy(asc(pmarketPositions.userId));
      let pay: Array<{ h: Held; amt: number }>;
      let returned: number;
      if (outcome === 'void') {
        /* each gets back what they put in less what sales already gave them. Someone who sold at a gain keeps it, so
           what is owed can pass what is there with the house's seed spent: then it is shared out in proportion */
        pay = held.map((h) => ({ h, amt: Math.max(0, h.paid - h.got) }));
        const owed = pay.reduce((n, p) => n + p.amt, 0),
          there = m.pot + m.fees;
        if (owed > there) pay = pay.map((p) => ({ h: p.h, amt: Math.floor((p.amt * there) / owed) }));
        await d.house.move(tx, {
          userId: null,
          amt: -m.fees,
          kind: 'fee',
          marketId: id,
          ref: 'pm:feeback:' + id,
          label: 'Fees back · ' + m.question,
        });
        returned = there - pay.reduce((n, p) => n + p.amt, 0);
      } else {
        let left = m.pot;
        pay = held.map((h) => {
          const amt = Math.min(left, h.side === outcome ? Math.floor(h.shares + 1e-6) : 0);
          left -= amt;
          return { h, amt };
        });
        returned = left;
      }
      for (const { h, amt } of pay) {
        await d.house.move(tx, {
          userId: h.userId,
          amt,
          kind: 'payout',
          marketId: id,
          ref: 'pm:pay:' + id,
          label: `${outcome === 'void' ? 'Prediction refunded' : 'Prediction paid'} · ${m.question}`,
        });
        await tx
          .update(pmarketPositions)
          .set({ payout: amt })
          .where(and(eq(pmarketPositions.marketId, id), eq(pmarketPositions.userId, h.userId)));
      }
      await d.house.move(tx, {
        userId: null,
        amt: returned,
        kind: 'settle',
        marketId: id,
        ref: 'pm:settle:' + id,
        label: 'Back to the house · ' + m.question,
      });
      const now = clock();
      const last = outcome === 'yes' ? 100 : outcome === 'no' ? 0 : cents(curve.priceYes(poolOf(m)));
      await tx
        .update(pmarkets)
        .set({
          status: outcome,
          resolvedAt: now,
          resolvedPrice: o.price ?? null,
          voidWhy: o.why ?? null,
          returned,
          heldAt: null,
          hist: [...m.hist, [now, last] as [number, number]].slice(-HISTORY),
        })
        .where(eq(pmarkets.id, id));
      return { m, pay };
    });
    if (!done) return;
    for (const { h, amt } of done.pay) {
      if (outcome === 'void' && !amt) continue;
      if (outcome !== 'void' && !h.shares) continue;
      await d
        .tell([h.userId], {
          kind: 'prediction',
          title:
            outcome === 'void'
              ? `Prediction called off · ${amt} coins back`
              : amt
                ? `Prediction paid · ${amt} coins`
                : 'Prediction missed',
          body:
            outcome === 'void'
              ? `“${done.m.question}” was called off: ${o.why ?? 'it could not be settled'}.`
              : `“${done.m.question}” settled ${outcome.toUpperCase()}.`,
          href: '/you/bouts',
        })
        .catch((e) => d.log.warn({ err: String(e), market: id }, 'prediction notice'));
    }
    await announce(done.m.roomId);
  }

  /** the price a question ends on: the live one just after the end, else our candle of the minute it ended */
  async function priceAt(sym: string, t: number): Promise<number | null> {
    if (clock() - t <= FRESH_MS) {
      const p = d.prices.list().find((m) => m.sym === sym);
      if (p?.price && !p.stale) return p.price;
    }
    const minute = Math.floor((t - 1) / MIN) * MIN;
    return (await d.candles(sym)).find((c) => c.t === minute)?.c ?? null;
  }

  async function openOn(roomId: string) {
    return db
      .select()
      .from(pmarkets)
      .where(and(eq(pmarkets.roomId, roomId), eq(pmarkets.status, 'open')));
  }

  /** a round's bell: its questions are answered by its result */
  async function roundEnded(room: Room, heatId: string, n: number) {
    const r = room.heats.find((h) => h.id === heatId)?.rounds.find((x) => x.n === n);
    if (r?.state !== 'done') return;
    const rows = (await openOn(room.id)).filter((m) => m.heat === heatId && m.round === n);
    for (const m of rows) {
      if (m.kind === 'price') {
        const at = Math.min(clock(), m.settlesAt);
        const px = await priceAt(m.sym!, at);
        if (px != null) await resolve(m.id, px > m.strike! ? 'yes' : 'no', { price: px });
        else if (clock() > at + NO_PRICE_VOID_MS)
          await resolve(m.id, 'void', { why: 'there was no price at the bell' });
        continue;
      }
      const a = r.result?.find((x) => x.seat === m.seatA),
        b = r.result?.find((x) => x.seat === m.seatB);
      if (!a || (m.kind === 'beats' && !b)) await resolve(m.id, 'void', { why: 'the round has no result for them' });
      else if (m.kind === 'green') await resolve(m.id, (a.net ?? 0) > 0 && !a.locked ? 'yes' : 'no');
      else await resolve(m.id, !a.locked && (!!b!.locked || a.rank < b!.rank) ? 'yes' : 'no');
    }
  }

  /** a show stopped before it had run: its open questions are called off */
  async function roomStopped(roomId: string, why: string) {
    for (const m of await openOn(roomId)) await resolve(m.id, 'void', { why });
  }

  /** the round's clock stops (trading with it) and starts again, the close and the end moving by the pause */
  async function hold(roomId: string) {
    await db
      .update(pmarkets)
      .set({ heldAt: clock() })
      .where(and(eq(pmarkets.roomId, roomId), eq(pmarkets.status, 'open'), isNull(pmarkets.heldAt)));
    await announce(roomId);
  }
  async function resume(roomId: string) {
    const now = clock();
    for (const m of await openOn(roomId)) {
      if (m.heldAt == null) continue;
      const by = now - m.heldAt;
      await db
        .update(pmarkets)
        .set({
          heldAt: null,
          closesAt: m.closesAt > m.heldAt ? m.closesAt + by : m.closesAt,
          settlesAt: m.settlesAt + by,
          decayedAt: m.decayedAt + by,
        })
        .where(eq(pmarkets.id, m.id));
    }
    await announce(roomId);
  }

  /* a room's events are taken in the order they came */
  const queues = new Map<string, Promise<void>>();
  function onRoom(room: Room, events: Array<[string, Record<string, unknown>]>): Promise<void> {
    const stop = events.find(([t, e]) => (t === 'room.ended' || t === 'room.closed') && e.by !== 'finished');
    const mine = events.filter(([t]) => ['room.bell', 'round.start', 'round.hold', 'round.end'].includes(t));
    if (!stop && !mine.length) return queues.get(room.id) ?? Promise.resolve();
    const work = async () => {
      /* stopped before its end: nothing on it can be answered, the round cut short included */
      if (stop) return roomStopped(room.id, 'the show was stopped');
      for (const [t, e] of mine) {
        if (t === 'room.bell') await roundStarted(room, room.heats[0]!.id, 1);
        else if (t === 'round.hold') await hold(room.id);
        else if (t === 'round.start' && e.resumed) await resume(room.id);
        else if (t === 'round.start') await roundStarted(room, String(e.heat), Number(e.round));
        else await roundEnded(room, String(e.heat), Number(e.round));
      }
    };
    const next = (queues.get(room.id) ?? Promise.resolve())
      .then(work)
      .catch((e) => d.log.error({ err: e, room: room.id }, 'predictions: room event'));
    queues.set(room.id, next);
    void next.then(() => {
      if (queues.get(room.id) === next) queues.delete(room.id);
    });
    return next;
  }

  /** every few seconds: end what is due, open what a restart missed, and the next market question */
  async function sweep() {
    const now = clock();
    const due = await db
      .select()
      .from(pmarkets)
      .where(
        and(
          eq(pmarkets.status, 'open'),
          eq(pmarkets.currency, 'coins'),
          or(sql`${pmarkets.settlesAt} <= ${now}`, sql`${pmarkets.heldAt} <= ${now - HELD_VOID_MS}`),
        ),
      )
      .orderBy(asc(pmarkets.settlesAt))
      .limit(100);
    for (const m of due) {
      try {
        if (m.heldAt != null) {
          if (now - m.heldAt >= HELD_VOID_MS) await resolve(m.id, 'void', { why: 'the round never restarted' });
          continue;
        }
        if (m.roomId) {
          const room = await d.rooms.get(m.roomId).catch((e) => {
            if (isApiError(e) && e.status === 404) return null;
            throw e;
          });
          const r = room?.heats.find((h) => h.id === m.heat)?.rounds.find((x) => x.n === m.round);
          if (room && r?.state === 'done') await roundEnded(room, m.heat!, m.round!);
          else if (!room || room.state === 'ended' || room.state === 'closed')
            await resolve(m.id, 'void', { why: 'the show was stopped' });
          continue;
        }
        if (m.kind === 'call') continue;
        const px = await priceAt(m.sym!, m.settlesAt);
        if (px != null) await resolve(m.id, px > m.strike! ? 'yes' : 'no', { price: px });
        else if (now > m.settlesAt + NO_PRICE_VOID_MS)
          await resolve(m.id, 'void', { why: 'there was no price at the time' });
      } catch (e) {
        d.log.error({ err: e, market: m.id }, 'predictions: settling');
      }
    }
    await calls();
    for (const room of await d.rooms.active()) {
      if (room.state !== 'live') continue;
      const heat = room.heats.find((h) => h.state === 'live');
      const r = heat?.rounds.find((x) => x.state === 'live');
      if (heat && r) await roundStarted(room, heat.id, r.n).catch((e) => d.log.warn({ err: String(e) }, 'predictions'));
    }
    await marketDue();
  }

  /** questions about calls: answered the moment our record holds the answer, No once the time is out */
  async function calls() {
    const now = clock();
    const rows = await db
      .select()
      .from(pmarkets)
      .where(and(eq(pmarkets.kind, 'call'), eq(pmarkets.status, 'open')));
    for (const m of rows) {
      try {
        const c = await d.callOf(m.callId!);
        if (!c) {
          await resolve(m.id, 'void', { why: 'the call is gone' });
          continue;
        }
        const hit = callAnswer(await d.record(m.sym!, m.openedAt, m.settlesAt), c, m.openedAt, m.settlesAt);
        if (hit) await resolve(m.id, hit);
        /* the last minute is written when the next one starts */
        else if (now >= m.settlesAt + 90_000) await resolve(m.id, 'no');
      } catch (e) {
        d.log.error({ err: e, market: m.id }, 'predictions: settling a call');
      }
    }
  }

  /** the coin question on a call (made with its USDC one): the same id if it is there already */
  async function openCall(a: {
    callId: string;
    sym: string;
    question: string;
    rule: string;
    p0: number;
    closesAt: number;
    settlesAt: number;
  }): Promise<string | null> {
    const key = 'call:' + a.callId;
    const find = async () => (await db.select({ id: pmarkets.id }).from(pmarkets).where(eq(pmarkets.key, key)))[0]?.id;
    const had = await find();
    if (had) return had;
    await open({ ...a, key, kind: 'call', seed: s.marketSeed });
    return (await find()) ?? null;
  }

  /* ---------------- trading ---------------- */

  /** the question, locked, if it can be traded now */
  async function tradable(tx: Tx, id: string) {
    const [m] = await tx.select().from(pmarkets).where(eq(pmarkets.id, id)).for('update');
    if (!m || m.currency !== 'coins') return fail(404, 'no_market', 'no such prediction');
    const state = stateOf(m, clock());
    if (state === 'held') fail(409, 'on_hold', 'The round is on hold');
    if (state !== 'open') fail(409, 'closed', 'This prediction has closed');
    return m;
  }

  /** nobody puts coins on their own show, except on a price question (his rule), nor on a question about their call */
  async function notYourOwn(m: { roomId: string | null; kind: string; callId: string | null }, userId: string) {
    if (m.callId && (await d.callOf(m.callId))?.userId === userId)
      fail(409, 'own_call', 'You cannot trade a question about your own call');
    if (!m.roomId || m.kind === 'price') return;
    const room = await d.rooms.get(m.roomId);
    if (room.host === userId || room.seats.some((x) => x.person === userId))
      fail(409, 'own_show', 'Nobody can stake on their own bout');
  }

  /** the answer to an order already done (the browser sent it again) */
  async function again(userId: string, key: string) {
    const [t] = await db
      .select()
      .from(pmarketTrades)
      .where(and(eq(pmarketTrades.userId, userId), eq(pmarketTrades.key, key)));
    return t;
  }
  async function traded(userId: string, tradeId: string) {
    const [t] = await db.select().from(pmarketTrades).where(eq(pmarketTrades.id, tradeId));
    const m = await rowOf(t!.marketId);
    const h = (await heldBy(m.id, userId))!;
    const [view] = await views([m]);
    return {
      market: view!,
      mine: positionView(m, h),
      trade: {
        id: t!.id,
        at: t!.at,
        action: t!.action as 'buy',
        side: t!.side as Side,
        shares: t!.shares,
        coins: t!.coins,
        fee: t!.fee,
        price: t!.shares > 0 ? cents((t!.action === 'buy' ? t!.coins - t!.fee : t!.coins + t!.fee) / t!.shares) : 0,
        after: view!.yes,
      },
      balance: (await d.points.wallet(userId)).balance,
    };
  }

  type Order =
    | { action: 'buy'; side: Side; coins: number; minShares?: number | undefined; key: string }
    | { action: 'sell'; side: Side; shares: number; minCoins?: number | undefined; key: string };

  async function order(userId: string, id: string, o: Order, ip: string | null) {
    const market = await rowOf(id);
    const seen = await again(userId, o.key);
    if (seen) return traded(userId, seen.id);
    if (o.action === 'buy') await notYourOwn(market, userId);
    const tag = addressTag(ip);
    const tradeId = newId('pt', 16);
    const done = await d.points.coinTurn(userId, async () => {
      const repeat = await again(userId, o.key);
      if (repeat) return repeat.id;
      await db.transaction(async (tx) => {
        const m = await tradable(tx, id);
        const now = clock();
        const [h] = await tx
          .select()
          .from(pmarketPositions)
          .where(and(eq(pmarketPositions.marketId, id), eq(pmarketPositions.userId, userId)));
        const at = decayed(m, now);
        let pool: curve.Pool, shares: number, coins: number, fee: number, pot: number;
        let spareYes = at.spareYes,
          spareNo = at.spareNo;
        if (o.action === 'buy') {
          if (h && h.shares > 0 && h.side !== o.side)
            fail(409, 'other_side', `You already backed ${h.side.toUpperCase()} here`);
          if ((h?.paid ?? 0) + o.coins > s.personCap)
            fail(409, 'cap', `At most ${s.personCap} coins a person on one prediction`);
          if (tag) {
            const [other] = await tx
              .select({ u: pmarketPositions.userId })
              .from(pmarketPositions)
              .where(
                and(
                  eq(pmarketPositions.marketId, id),
                  eq(pmarketPositions.ip, tag),
                  ne(pmarketPositions.userId, userId),
                  ne(pmarketPositions.side, o.side),
                  gt(pmarketPositions.shares, 0),
                ),
              )
              .limit(1);
            if (other) fail(409, 'linked_account', 'Another account on your connection holds the other side here');
          }
          const q = quoteBuy(at.pool, o.side, o.coins);
          if (curve.priceOf(q.pool, o.side) > 0.99) fail(409, 'too_big', 'That would push the price past 99');
          if (o.minShares != null && q.view.shares < o.minShares)
            fail(409, 'price_moved', 'The price moved: look again');
          ({ shares, coins, fee } = q.view);
          pool = q.pool;
          pot = m.pot + q.sets;
        } else {
          if (!h || h.side !== o.side || h.shares <= 0) fail(409, 'nothing_to_sell', 'You hold none of those shares');
          shares = Math.min(o.shares, h!.shares);
          if (o.shares > h!.shares + 1e-6) fail(409, 'nothing_to_sell', `You hold ${h!.shares} shares`);
          const q = quoteSell(at.pool, o.side, shares);
          if (q.view.coins <= 0) fail(409, 'too_small', 'Too few shares to be worth a coin');
          if (o.minCoins != null && q.view.coins < o.minCoins) fail(409, 'price_moved', 'The price moved: look again');
          ({ coins, fee } = q.view);
          pool = q.pool;
          pot = m.pot - q.gross;
          spareYes += q.kept;
          spareNo += q.kept;
        }
        const moved = await d.house.move(tx, {
          userId,
          amt: o.action === 'buy' ? -coins : coins,
          kind: 'trade',
          marketId: id,
          ref: 'pm:t:' + tradeId,
          label: `Prediction ${o.action === 'buy' ? '·' : 'sold ·'} ${m.question}`,
        });
        if (!moved) fail(409, 'not_enough_coins', 'Not enough coins');
        await d.house.move(tx, {
          userId: null,
          amt: fee,
          kind: 'fee',
          marketId: id,
          ref: 'pm:fee:' + tradeId,
          label: 'Fee · ' + m.question,
        });
        await tx
          .update(pmarkets)
          .set({
            x: pool.x,
            y: pool.y,
            l: pool.l,
            spareYes,
            spareNo,
            decayedAt: at.decayedAt,
            pot,
            fees: m.fees + fee,
            volume: m.volume + coins,
            hist: [...m.hist, [now, cents(curve.priceYes(pool))] as [number, number]].slice(-HISTORY),
          })
          .where(eq(pmarkets.id, id));
        const next = {
          side: o.side,
          shares: down((h?.shares ?? 0) + (o.action === 'buy' ? shares : -shares)),
          paid: (h?.paid ?? 0) + (o.action === 'buy' ? coins : 0),
          got: (h?.got ?? 0) + (o.action === 'sell' ? coins : 0),
          fees: (h?.fees ?? 0) + fee,
          ip: tag ?? h?.ip ?? null,
        };
        await tx
          .insert(pmarketPositions)
          .values({ marketId: id, userId, ...next })
          .onConflictDoUpdate({ target: [pmarketPositions.marketId, pmarketPositions.userId], set: next });
        await tx.insert(pmarketTrades).values({
          id: tradeId,
          marketId: id,
          userId,
          action: o.action,
          side: o.side,
          shares,
          coins,
          fee,
          key: o.key,
          at: now,
        });
      });
      return tradeId;
    });
    await announce(market.roomId);
    return traded(userId, done);
  }

  /* ---------------- reading ---------------- */

  return {
    async list(viewer: string | null, f: { room?: string | undefined; sym?: string | undefined }): Promise<PmList> {
      const now = clock();
      const rows = await db
        .select()
        .from(pmarkets)
        .where(
          and(
            eq(pmarkets.currency, 'coins'),
            f.room
              ? eq(pmarkets.roomId, f.room)
              : or(eq(pmarkets.status, 'open'), gt(pmarkets.resolvedAt, now - 6 * HOUR)),
            f.sym ? eq(pmarkets.sym, f.sym) : undefined,
          ),
        )
        .orderBy(sql`(${pmarkets.status} = 'open') desc`, desc(pmarkets.openedAt))
        .limit(60);
      const all = await views(rows);
      const mine =
        viewer && rows.length
          ? await db
              .select()
              .from(pmarketPositions)
              .where(
                and(
                  eq(pmarketPositions.userId, viewer),
                  inArray(
                    pmarketPositions.marketId,
                    rows.map((r) => r.id),
                  ),
                ),
              )
          : [];
      return {
        at: now,
        live: all.filter((m) => m.room),
        markets: all.filter((m) => !m.room && m.kind !== 'call'),
        calls: all.filter((m) => m.kind === 'call'),
        mine: mine.map((h) =>
          positionView(
            rows.find((r) => r.id === h.marketId)!,
            h,
          ),
        ),
        cap: s.personCap,
        resumesAt: await resumesAt(),
      };
    },
    async get(viewer: string | null, id: string) {
      const m = await rowOf(id);
      const h = viewer ? await heldBy(id, viewer) : undefined;
      return { market: (await views([m]))[0]!, mine: h ? positionView(m, h) : null, cap: s.personCap };
    },
    /** the open questions about a market (its page) */
    async openOnSym(sym: string): Promise<PmMarket[]> {
      return views(
        await db
          .select()
          .from(pmarkets)
          .where(and(eq(pmarkets.sym, sym), eq(pmarkets.status, 'open'), gt(pmarkets.closesAt, clock())))
          .orderBy(asc(pmarkets.settlesAt))
          .limit(5),
      );
    },
    async mine(userId: string) {
      const held = await db
        .select({ h: pmarketPositions, m: pmarkets })
        .from(pmarketPositions)
        .innerJoin(pmarkets, eq(pmarkets.id, pmarketPositions.marketId))
        .where(eq(pmarketPositions.userId, userId))
        .orderBy(desc(pmarkets.openedAt))
        .limit(50);
      const all = await views(held.map((x) => x.m));
      return { items: held.map((x, i) => ({ market: all[i]!, mine: positionView(x.m, x.h) })) };
    },
    async quote(id: string, side: Side, q: { coins?: number | undefined; shares?: number | undefined }) {
      if ((q.coins == null) === (q.shares == null)) fail(400, 'bad_quote', 'ask about coins to buy or shares to sell');
      const m = await rowOf(id);
      if (stateOf(m, clock()) !== 'open') fail(409, 'closed', 'This prediction has closed');
      const { pool } = decayed(m, clock());
      return q.coins != null ? quoteBuy(pool, side, q.coins).view : quoteSell(pool, side, q.shares!).view;
    },
    buy: (userId: string, id: string, o: Omit<Extract<Order, { action: 'buy' }>, 'action'>, ip: string | null) =>
      order(userId, id, { ...o, action: 'buy' }, ip),
    sell: (userId: string, id: string, o: Omit<Extract<Order, { action: 'sell' }>, 'action'>, ip: string | null) =>
      order(userId, id, { ...o, action: 'sell' }, ip),
    onRoom,
    sweep,
    openCall,
    /** where a coin question stands (the USDC one made from it settles with it) */
    async find(id: string) {
      const [m] = await db.select().from(pmarkets).where(eq(pmarkets.id, id));
      return m ? (await views([m]))[0]! : null;
    },
    /** the two sides of one question know each other */
    async twin(id: string, other: string) {
      await db.update(pmarkets).set({ twin: other }).where(eq(pmarkets.id, id));
    },
    budget,
    /* for tests */
    resolve,
    marketDue,
  };
}
export type Pmarkets = ReturnType<typeof createPmarkets>;
