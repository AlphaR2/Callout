// The markets' price history, kept by this server from the live book: every market Paper lists is listened to all the time
// (show or no show), and each minute's mid (open, high, low, close) is written as one row. A desk's chart asks for it so a
// market opens with hours behind it, not just the minutes since its room started. Only the live book is recorded:
// rehearsal prices never are. Minutes older than 7 days are pruned; each minute is also folded into its hour
// (`market_hours`), which is kept for good, so the Callout charts' 1H, 4H and 1D candles grow with the record. Since 27 Nov
// 2026 the history our record lacks, and each candle's volume, come from an outside source (backfill.ts). The record also
// gives each market's measured volatility.
import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import type { Candle, ChartTf } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { marketCandles, marketHours } from '../../db/schema';
import type { MarketFeed } from './phoenix';

const MIN = 60_000;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const KEEP_MS = 7 * DAY;
/** The Callout chart shows 320 candles. */
const CANDLES = 320;
/** Each timeframe: its candle length, how far back it reaches, and whether it is folded from the minutes (kept 7 days)
 *  or from the hours (kept for good). 1m and 5m keep the spans a desk's chart has always had. */
const TFS: Record<ChartTf, { ms: number; span: number; from: 'minutes' | 'hours' }> = {
  '1m': { ms: MIN, span: 6 * HOUR, from: 'minutes' },
  '5m': { ms: 5 * MIN, span: 48 * HOUR, from: 'minutes' },
  '15m': { ms: 15 * MIN, span: CANDLES * 15 * MIN, from: 'minutes' },
  '30m': { ms: 30 * MIN, span: CANDLES * 30 * MIN, from: 'minutes' },
  '1H': { ms: HOUR, span: CANDLES * HOUR, from: 'hours' },
  '4H': { ms: 4 * HOUR, span: CANDLES * 4 * HOUR, from: 'hours' },
  '1D': { ms: DAY, span: CANDLES * DAY, from: 'hours' },
};
export type HistoryTf = ChartTf;
/** volatility is measured over the last day of minutes, once there are at least this many */
const VOL_MIN_MINUTES = 60;

interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** volume, from the history source (backfill.ts); our own minutes have none until it fills them */
  v?: number;
}

export interface HistoryDeps {
  db: Db;
  feed: MarketFeed;
  clock: () => number;
  symbols: string[];
  log: { warn(obj: object, msg?: string): void };
}

export function createHistory(d: HistoryDeps) {
  /* each market's minute in progress (written when the next minute starts, and on stop) */
  const bars = new Map<string, Bar>();
  const off: Array<() => void> = [];
  let prune: NodeJS.Timeout | null = null;

  async function write(sym: string, b: Bar) {
    /* a minute written twice (a restart inside it) keeps its first open and widens its range */
    await d.db
      .insert(marketCandles)
      .values({ sym, ...b })
      .onConflictDoUpdate({
        target: [marketCandles.sym, marketCandles.t],
        set: {
          h: sql`greatest(${marketCandles.h}, excluded.h)`,
          l: sql`least(${marketCandles.l}, excluded.l)`,
          c: sql`excluded.c`,
        },
      });
    /* and into its hour: the hour's first minute gives the open, each later one widens the range and moves the close
       (minutes of a market are written in order) */
    await d.db
      .insert(marketHours)
      .values({ sym, ...b, t: Math.floor(b.t / HOUR) * HOUR })
      .onConflictDoUpdate({
        target: [marketHours.sym, marketHours.t],
        set: {
          h: sql`greatest(${marketHours.h}, excluded.h)`,
          l: sql`least(${marketHours.l}, excluded.l)`,
          c: sql`excluded.c`,
        },
      });
  }
  const save = (sym: string, b: Bar) =>
    write(sym, b).catch((e) => d.log.warn({ err: String(e), sym }, 'history: a minute was not written'));

  /** one price from the live book */
  function seen(sym: string, px: number, at: number) {
    if (!(px > 0)) return;
    const t = Math.floor(at / MIN) * MIN;
    const cur = bars.get(sym);
    if (cur && cur.t === t) {
      cur.h = Math.max(cur.h, px);
      cur.l = Math.min(cur.l, px);
      cur.c = px;
      return;
    }
    if (cur && t > cur.t) void save(sym, cur);
    if (!cur || t > cur.t) bars.set(sym, { t, o: px, h: px, l: px, c: px });
  }

  /** five 1-minute bars into one 5-minute bar, oldest first */
  const fold = (rows: Bar[], ms: number): Bar[] => {
    const out: Bar[] = [];
    for (const r of rows) {
      const t = Math.floor(r.t / ms) * ms;
      const last = out[out.length - 1];
      if (last && last.t === t) {
        last.h = Math.max(last.h, r.h);
        last.l = Math.min(last.l, r.l);
        last.c = r.c;
        last.v = (last.v ?? 0) + (r.v ?? 0);
      } else out.push({ ...r, t });
    }
    return out;
  };

  /** record one market's minutes from its live book */
  function record(sym: string) {
    off.push(
      d.feed.subscribe(sym, (m, source) => {
        if (source !== 'live' || m.kind !== 'book') return;
        const b = Number(m.bids?.[0]?.[0]),
          a = Number(m.asks?.[0]?.[0]);
        if (b > 0 && a > 0) seen(sym, (a + b) / 2, m.recvT ?? d.clock());
      }),
    );
  }

  return {
    /** a market learnt of after the start */
    add: record,
    /** listen to every market's live book, and prune once an hour */
    start() {
      for (const sym of d.symbols) record(sym);
      const cut = () =>
        void d.db
          .delete(marketCandles)
          .where(lt(marketCandles.t, d.clock() - KEEP_MS))
          .catch((e) => d.log.warn({ err: String(e) }, 'history: prune'));
      cut();
      prune = setInterval(cut, 3600_000);
      prune.unref();
    },

    /** stop listening and write the minutes in progress */
    async stop() {
      for (const f of off.splice(0)) f();
      if (prune) clearInterval(prune);
      await Promise.all([...bars].map(([sym, b]) => save(sym, b)));
      bars.clear();
    },

    /** the chart's history for a market on a timeframe, oldest first, with the candle in progress at the end (the
     *  minute in progress included): 1m and 5m as a desk has always had them, the others up to 320 candles */
    /** every minute we keep between two times, oldest first (the one in progress included): what a question is settled on */
    async record(sym: string, from: number, to: number): Promise<Array<{ t: number; h: number; l: number }>> {
      const rows = await d.db
        .select({ t: marketCandles.t, h: marketCandles.h, l: marketCandles.l })
        .from(marketCandles)
        .where(and(eq(marketCandles.sym, sym), gte(marketCandles.t, from), lt(marketCandles.t, to)))
        .orderBy(asc(marketCandles.t));
      const now = bars.get(sym);
      if (now && now.t >= from && now.t < to && rows.at(-1)?.t !== now.t) rows.push({ t: now.t, h: now.h, l: now.l });
      return rows;
    },
    async candles(sym: string, tf: HistoryTf): Promise<Candle[]> {
      const now = d.clock();
      const { ms, span, from } = TFS[tf];
      const table = from === 'minutes' ? marketCandles : marketHours;
      const since = Math.floor((now - span) / ms) * ms;
      const rows = await d.db
        .select({ t: table.t, o: table.o, h: table.h, l: table.l, c: table.c, v: table.v })
        .from(table)
        .where(and(eq(table.sym, sym), gte(table.t, since)))
        .orderBy(asc(table.t));
      /* the minute in progress is only in memory: it joins its minute (or its hour) */
      const cur = bars.get(sym);
      let all: Bar[] = rows;
      if (cur && cur.t >= since) {
        const t = from === 'minutes' ? cur.t : Math.floor(cur.t / HOUR) * HOUR;
        const last = rows[rows.length - 1];
        if (last && last.t === t) {
          if (from === 'hours')
            all = [...rows.slice(0, -1), { ...last, h: Math.max(last.h, cur.h), l: Math.min(last.l, cur.l), c: cur.c }];
        } else all = [...rows, { ...cur, t }];
      }
      /* a mid is the average of two prices: rounded so it reads as a price, not 105.61500000000001; to figures, since a
         coin can cost a ten-billionth */
      const r = (x: number) => Number(x.toPrecision(12));
      const unit = from === 'minutes' ? MIN : HOUR;
      return (ms === unit ? all : fold(all, ms)).map((b) => ({
        t: b.t,
        o: r(b.o),
        h: r(b.h),
        l: r(b.l),
        c: r(b.c),
        v: r(b.v ?? 0),
      }));
    },

    /**
     * Each market's volatility: how much a one-minute close typically moves, as a fraction of price (the standard
     * deviation of one-minute log returns over the last day of the record). A market with less than an hour of record
     * is left out. Gaps in the record are skipped, not bridged.
     */
    async volatility(): Promise<Map<string, number>> {
      const rows = await d.db
        .select({ sym: marketCandles.sym, t: marketCandles.t, c: marketCandles.c })
        .from(marketCandles)
        .where(gte(marketCandles.t, d.clock() - DAY))
        .orderBy(asc(marketCandles.sym), asc(marketCandles.t));
      const out = new Map<string, number>();
      let i = 0;
      while (i < rows.length) {
        const sym = rows[i]!.sym;
        const rets: number[] = [];
        let prev = rows[i]!;
        for (i++; i < rows.length && rows[i]!.sym === sym; i++) {
          const x = rows[i]!;
          if (x.t - prev.t === MIN && prev.c > 0 && x.c > 0) rets.push(Math.log(x.c / prev.c));
          prev = x;
        }
        if (rets.length < VOL_MIN_MINUTES) continue;
        const mu = rets.reduce((a, b) => a + b, 0) / rets.length;
        const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / (rets.length - 1));
        if (sd > 0) out.set(sym, sd);
      }
      return out;
    },

    /** for tests: a price as if it came from the live book */
    seen,
  };
}
export type History = ReturnType<typeof createHistory>;
