// Zuby on the server (seam 7 of the Callout integration; decided 26 Nov 2026). Everything the founder's browser kept
// about Zuby runs here, so it is one Zuby for everyone and its record is real:
// - the record: each listed market's 1-minute forecast, made from a candle on a 24-minute grid, is graded 24 candles later
//   from this server's price record and kept. Nothing is back-dated or made up: a restart grades what it missed from the
//   same candles (the forecast depends on them only);
// - its Rating (the Skill board's reference row): the day's first three graded forecasts are scored like trades, each on a
//   line from its own range, and rated by his `rateOf`;
// - fades: a paper trade opened against the forecast is a duel, decided after 24 candles of its timeframe or when it
//   closes (in profit, you beat Zuby); your head-to-head is kept;
// - his replies (brain.ts), answered from your real trades, the real calls and the record;
// - the Live ghost: in each round of a Paper room, Zuby's own call on the room's market at 10× from the forecast's sign at
//   the start, scored at the bell by his formula;
// - the forecast at a call's entry, for his "Vs Zuby" record.
import {
  ZUBY,
  type Candle,
  type ChartTf,
  type ZubyForecast,
  type ZubyGhost,
  type ZubyReply,
  type ZubyState,
} from '@earnduel/contract';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { paperTrades, zubyDuels, zubyGhosts, zubyGrades } from '../../db/schema';
import { fail } from '../../core/errors';
import { TF_MS } from '../calls/service';
import type { Desk } from '../desk/service';
import type { Prices } from '../feeds/prices';
import { DAY_MS, EDGE, RATE, edgeAt, luckOf, rateOf, tfVol, utcDay } from '../points/rules';
import { brain, type BrainCall } from './brain';
import { KSTEPS, forecast, gradeAt, lineOf } from './forecast';

const MIN = 60_000;
/** forecasts are made on this grid of 1-minute candles (one every 24, so no two being graded overlap) */
const GRID_MS = KSTEPS * MIN;
/** a restart grades what it missed within this long */
const CATCH_UP_MS = 6 * 3600_000;
/** graded forecasts that were not scored are kept this long; scored ones as long as a Rating looks back */
const KEEP_MS = 7 * DAY_MS;
const SWEEP_MS = 60_000;
/** the record and the Rating are worked out again at most this often */
const STATE_MS = 15_000;
/** the latest duels listed in your head-to-head */
const DUELS_SHOWN = 10;
/** a trade sent as a fade is checked as it fills; after this long without a duel it is listed as a plain trade */
const FADE_CHECK_MS = 10_000;
/** his ghost: 10× on a stake as large as a seat's account, so its score is the market's move at 10× */
const GHOST_LEV = 10;

export interface ZubyDeps {
  db: Db;
  clock: () => number;
  prices: Prices;
  /** the price record's candles (oldest first, the one forming last) */
  candles: (sym: string, tf: ChartTf) => Promise<Candle[]>;
  desk: Desk;
  /** the markets whose forecasts are graded */
  symbols: string[];
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
  timers?: boolean;
}

interface RoomLike {
  id: string;
  heats: Array<{ id: string; rounds: Array<{ n: number; from?: number; to?: number; min: number }> }>;
}

export function createZuby(d: ZubyDeps) {
  const { db, clock } = d;
  const timers: NodeJS.Timeout[] = [];
  /* the open calls on a market, from the calls service once it exists (it is made after Zuby) */
  let callsOn: ((sym: string) => Promise<BrainCall[]>) | null = null;
  let cached: { at: number; v: Omit<ZubyState, 'you' | 'at'> } | null = null;
  /* the sweep runs one at a time */
  let sweeping: Promise<void> | null = null;

  const listed = () =>
    d.prices
      .list()
      .filter((m) => m.price != null)
      .map((m) => ({ sym: m.sym, name: m.name, price: m.price as number, vol: m.vol }));
  const priceOf = (sym: string) => d.prices.list().find((m) => m.sym === sym)?.price ?? null;

  /* ---------------- the record ---------------- */

  /** Grade every forecast on the grid whose 24 candles have closed since `from` (each once: the table's key). */
  async function grade(from = clock() - CATCH_UP_MS) {
    const now = clock();
    /* the newest grid candle whose 24th candle after has closed */
    const last = Math.floor((now - (KSTEPS + 1) * MIN) / GRID_MS) * GRID_MS;
    for (const sym of d.symbols) {
      const cs = await d.candles(sym, '1m');
      if (cs.length < KSTEPS + 6) continue;
      const at = new Map(cs.map((c, i) => [c.t, i]));
      for (let T = Math.max(Math.ceil(from / GRID_MS) * GRID_MS, cs[0]!.t); T <= last; T += GRID_MS) {
        const i = at.get(T);
        /* a gap in the record (no candle at the start or at the 24th after) grades nothing */
        if (i == null || cs[i + KSTEPS]?.t !== T + GRID_MS) continue;
        const g = gradeAt(cs, i);
        if (!g) continue;
        const L = lineOf(cs, i, g.K);
        await db
          .insert(zubyGrades)
          .values({
            sym,
            tf: '1m',
            t: T,
            pred: g.pred,
            act: g.act,
            hit: g.hit,
            gradedAt: now,
            edge: edgeAt(L, cs[i + KSTEPS]!.c),
            lk: luckOf(L),
          })
          .onConflictDoNothing();
      }
    }
    await scoreDays(from);
  }

  /** the day's first three graded forecasts are the scored ones (his three a day), by the time they were made */
  async function scoreDays(from: number) {
    for (let day = utcDay(from); day <= utcDay(clock()); day++) {
      const rows = await db
        .select({ sym: zubyGrades.sym, t: zubyGrades.t, scored: zubyGrades.scored })
        .from(zubyGrades)
        .where(and(gte(zubyGrades.t, day * DAY_MS), lt(zubyGrades.t, (day + 1) * DAY_MS)))
        .orderBy(asc(zubyGrades.t), asc(zubyGrades.sym))
        .limit(EDGE.cap);
      for (const r of rows)
        if (!r.scored)
          await db
            .update(zubyGrades)
            .set({ scored: true })
            .where(and(eq(zubyGrades.sym, r.sym), eq(zubyGrades.tf, '1m'), eq(zubyGrades.t, r.t)));
    }
  }

  async function shared(): Promise<Omit<ZubyState, 'you' | 'at'>> {
    const now = clock();
    if (cached && now - cached.at < STATE_MS) return cached.v;
    const recent = await db
      .select()
      .from(zubyGrades)
      .orderBy(desc(zubyGrades.gradedAt), desc(zubyGrades.t), asc(zubyGrades.sym))
      .limit(ZUBY.recordOf);
    const hits = recent.filter((g) => g.hit).length;
    const scored = await db
      .select({ edge: zubyGrades.edge, lk: zubyGrades.lk, t: zubyGrades.t })
      .from(zubyGrades)
      .where(and(eq(zubyGrades.scored, true), gte(zubyGrades.t, now - RATE.window * DAY_MS)));
    const v = {
      record: { n: recent.length, hits, pct: recent.length ? Math.round((hits / recent.length) * 100) : 0 },
      grades: recent.slice(0, ZUBY.strip).map((g) => ({
        sym: g.sym,
        tf: g.tf as ChartTf,
        pred: g.pred,
        act: g.act,
        hit: g.hit,
        at: g.gradedAt,
      })),
      rating: rateOf(
        scored.map((x) => ({ edge: x.edge, lk: x.lk ?? 0, t: x.t })),
        now,
        EDGE.cap,
      ),
    };
    cached = { at: now, v };
    return v;
  }

  async function you(userId: string): Promise<NonNullable<ZubyState['you']>> {
    const rows = await db
      .select()
      .from(zubyDuels)
      .where(and(eq(zubyDuels.userId, userId), isNotNull(zubyDuels.decidedAt)))
      .orderBy(desc(zubyDuels.decidedAt));
    let streak = 0;
    for (const r of rows) {
      if (!r.won) break;
      streak++;
    }
    /* your open trades sent as fades: the ones the server did not make duels (checked a few seconds after they open) */
    const fades = (await d.desk.account(userId)).open.filter(
      (t) => t.meta.tag === 'fade' && clock() - t.openedAt >= FADE_CHECK_MS,
    );
    const duels = fades.length
      ? new Set(
          (
            await db
              .select({ id: zubyDuels.tradeId })
              .from(zubyDuels)
              .where(
                inArray(
                  zubyDuels.tradeId,
                  fades.map((t) => t.id),
                ),
              )
          ).map((r) => r.id),
        )
      : new Set<string>();
    return {
      plain: fades.filter((t) => !duels.has(t.id)).map((t) => t.id),
      w: rows.filter((r) => r.won).length,
      l: rows.filter((r) => !r.won).length,
      streak,
      duels: rows.slice(0, DUELS_SHOWN).map((r) => ({
        trade: r.tradeId,
        sym: r.sym,
        won: !!r.won,
        pnl: r.pnl ?? 0,
        at: r.decidedAt as number,
      })),
    };
  }

  async function state(userId: string | null): Promise<ZubyState> {
    return { ...(await shared()), you: userId ? await you(userId) : null, at: clock() };
  }

  /** the forecast now on a market's timeframe */
  async function now(sym: string, tf: ChartTf): Promise<ZubyForecast> {
    if (!d.prices.list().some((m) => m.sym === sym)) fail(404, 'no_market', 'no such market: ' + sym);
    const cs = await d.candles(sym, tf);
    const K = forecast(cs, cs.length - 1);
    if (!K) fail(404, 'not_enough', 'Not enough candles yet.');
    return { sym, tf, t: K!.t, steps: K!.steps, path: K!.path, chg: K!.chg };
  }
  /** the predicted move now, in percent, or null (no read yet): the `zuby` alert's check */
  async function chgNow(sym: string, tf: ChartTf): Promise<number | null> {
    const cs = await d.candles(sym, tf);
    return forecast(cs, cs.length - 1)?.chg ?? null;
  }

  /**
   * Whether the forecast from the candle a call was posted in pointed the way the price went by its close (`move`, the
   * price's change; his `krRight`). Null with too little history.
   */
  async function rightAt(sym: string, tf: ChartTf, t0: number, move: number): Promise<boolean | null> {
    const cs = await d.candles(sym, tf);
    const start = Math.floor(t0 / TF_MS[tf]) * TF_MS[tf];
    const i = cs.findIndex((c) => c.t === start);
    if (i < 0) return null;
    const K = forecast(cs, i);
    return K ? Math.sign(K.chg) === Math.sign(move) : null;
  }

  /* ---------------- his replies ---------------- */

  async function ask(userId: string | null, q: string, sym: string, tf: ChartTf): Promise<ZubyReply> {
    const markets = listed();
    const trades = userId
      ? (await d.desk.account(userId)).open.map((t) => ({
          id: t.id,
          sym: t.sym,
          side: t.side,
          margin: t.margin,
          qty: t.qty,
          entry: t.entry,
        }))
      : null;
    const s = await shared();
    return brain(q, {
      markets,
      chart: { sym, tf },
      candles: d.candles,
      trades,
      record: s.record,
      calls: (k) => (callsOn ? callsOn(k) : Promise.resolve([])),
    });
  }

  /* ---------------- fades: you against the forecast ---------------- */

  /**
   * A paper trade opened as a fade: its duel starts, if it really goes against Zuby. The read is this server's forecast
   * on the trade's market and timeframe as it fills, never the copy the browser sent; a "fade" on Zuby's own side, or on
   * a market Zuby has no read on yet, stays a plain trade (no duel, nothing on the head-to-head). Returns whether a
   * duel started.
   */
  async function fadeOpened(t: {
    id: string;
    userId: string;
    sym: string;
    side: 'long' | 'short';
    openedAt: number;
    tf: ChartTf;
  }) {
    const chg = await chgNow(t.sym, t.tf);
    if (chg == null || chg === 0 || Math.sign(chg) === (t.side === 'long' ? 1 : -1)) return false;
    await db
      .insert(zubyDuels)
      .values({
        tradeId: t.id,
        userId: t.userId,
        sym: t.sym,
        tf: t.tf,
        chg,
        openedAt: t.openedAt,
        decideAt: t.openedAt + KSTEPS * TF_MS[t.tf],
      })
      .onConflictDoNothing();
    return true;
  }
  /** decide a duel once, at this profit */
  async function decide(tradeId: string, pnl: number) {
    await db
      .update(zubyDuels)
      .set({ won: pnl > 0, pnl: Math.round(pnl * 100) / 100, decidedAt: clock() })
      .where(and(eq(zubyDuels.tradeId, tradeId), isNull(zubyDuels.decidedAt)));
  }
  /** a paper trade closed: a fade still open is decided at its result */
  async function tradeClosed(t: { id: string; pnl: number | null }) {
    if (t.pnl != null) await decide(t.id, t.pnl);
  }
  /** the duels whose 24 candles have passed: decided at the open trade's profit now (his `duelEnd`) */
  async function duelsDue() {
    const due = await db
      .select()
      .from(zubyDuels)
      .where(and(isNull(zubyDuels.decidedAt), lte(zubyDuels.decideAt, clock())));
    for (const r of due) {
      const acct = await d.desk.account(r.userId);
      const open = acct.open.find((t) => t.id === r.tradeId);
      const shut = acct.history.find((t) => t.id === r.tradeId);
      if (open) {
        const px = priceOf(open.sym);
        if (px == null) continue;
        await decide(r.tradeId, open.qty * (px - open.entry) * (open.side === 'long' ? 1 : -1));
      } else if (shut?.pnl != null) await decide(r.tradeId, shut.pnl);
      else if (!shut) {
        /* closed longer ago than the account's history reaches (a restart missed its close): its saved result. A duel
           starts only at a fill, so the trade exists; one with no result yet waits for the next sweep, never a loss */
        const [row] = await db
          .select({ pnl: paperTrades.pnl })
          .from(paperTrades)
          .where(and(eq(paperTrades.id, r.tradeId), isNotNull(paperTrades.closedAt)));
        if (row?.pnl != null) await decide(r.tradeId, row.pnl);
      }
    }
  }

  /* ---------------- the Live ghost ---------------- */

  /** a Paper room's round started: Zuby takes its side on the room's market at the price now */
  async function ghostStart(roomId: string, heat: string, round: number, sym: string) {
    const px = priceOf(sym);
    if (px == null) return;
    const cs = await d.candles(sym, '1m');
    const K = forecast(cs, cs.length - 1);
    await db
      .insert(zubyGhosts)
      .values({
        roomId,
        heat,
        round,
        sym,
        side: K && K.chg < 0 ? 'short' : 'long',
        entry: px,
        at: clock(),
      })
      .onConflictDoNothing();
  }
  /** the bell: the ghost is scored by his formula, 50 × its profit ÷ (its size × the market's swing over the round) */
  async function ghostEnd(roomId: string, heat: string, round: number, roundMs: number) {
    const [g] = await db
      .select()
      .from(zubyGhosts)
      .where(and(eq(zubyGhosts.roomId, roomId), eq(zubyGhosts.heat, heat), eq(zubyGhosts.round, round)));
    if (!g || g.sc != null) return;
    const m = d.prices.list().find((x) => x.sym === g.sym);
    if (m?.price == null || !m.vol) return;
    const dir = g.side === 'long' ? 1 : -1;
    /* his eq − CAP = CAP × 10 × dir × (price ÷ entry − 1); divided by CAP × 10 × the swing, the CAP and the 10 cancel */
    const pl = GHOST_LEV * dir * (m.price / g.entry - 1);
    const sc = Math.round(Math.max(-100, Math.min(100, (50 * pl) / (GHOST_LEV * tfVol(m.vol, roundMs)))));
    await db
      .update(zubyGhosts)
      .set({ sc })
      .where(
        and(
          eq(zubyGhosts.roomId, roomId),
          eq(zubyGhosts.heat, heat),
          eq(zubyGhosts.round, round),
          isNull(zubyGhosts.sc),
        ),
      );
  }
  /** a room's events: a round starting or ending moves its ghost. `sym` is the room's market (see app.ts). */
  async function onRoom(room: RoomLike, events: Array<[string, Record<string, unknown>]>, sym: string | null) {
    if (!sym) return;
    for (const [t, e] of events) {
      if (t !== 'round.start' && t !== 'round.end') continue;
      const heat = String(e.heat),
        n = Number(e.round);
      if (t === 'round.start') await ghostStart(room.id, heat, n, sym);
      else {
        const r = room.heats.find((h) => h.id === heat)?.rounds.find((x) => x.n === n);
        const ms = r?.from != null && r.to != null ? r.to - r.from : (r?.min ?? 1) * MIN;
        await ghostEnd(room.id, heat, n, ms);
      }
    }
  }
  async function ghosts(roomId: string): Promise<ZubyGhost[]> {
    const rows = await db.select().from(zubyGhosts).where(eq(zubyGhosts.roomId, roomId)).orderBy(asc(zubyGhosts.at));
    return rows.map((g) => ({
      heat: g.heat,
      round: g.round,
      sym: g.sym,
      side: g.side === 'short' ? 'short' : 'long',
      entry: g.entry,
      sc: g.sc,
      at: g.at,
    }));
  }

  /* ---------------- the sweep ---------------- */

  async function sweep() {
    if (sweeping) return sweeping;
    sweeping = (async () => {
      await grade();
      await duelsDue();
    })().finally(() => (sweeping = null));
    return sweeping;
  }
  async function prune() {
    await db
      .delete(zubyGrades)
      .where(
        sql`(${zubyGrades.scored} = false and ${zubyGrades.t} < ${clock() - KEEP_MS}) or ${zubyGrades.t} < ${clock() - RATE.window * DAY_MS}`,
      );
  }

  return {
    start() {
      if (!(d.timers ?? true)) return;
      const run = () => void sweep().catch((e) => d.log.warn({ err: String(e) }, 'zuby sweep'));
      run();
      const t = setInterval(run, SWEEP_MS);
      t.unref();
      const p = setInterval(() => void prune().catch((e) => d.log.warn({ err: String(e) }, 'zuby prune')), 3600_000);
      p.unref();
      timers.push(t, p);
    },
    stop() {
      for (const t of timers.splice(0)) clearInterval(t);
    },
    /** the calls service plugs in here */
    linkCalls(f: (sym: string) => Promise<BrainCall[]>) {
      callsOn = f;
    },
    sweep,
    grade,
    prune,
    state,
    now,
    chgNow,
    rightAt,
    ask,
    fadeOpened,
    tradeClosed,
    onRoom,
    ghosts,
  };
}
export type Zuby = ReturnType<typeof createZuby>;
