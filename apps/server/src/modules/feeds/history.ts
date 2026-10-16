// The markets' price history, kept by this server from the live book: every market Paper lists is listened to all the time
// (show or no show), and each minute's mid (open, high, low, close) is written as one row. A desk's chart asks for it so a
// market opens with hours behind it, not just the minutes since its room started. Only the live book is recorded:
// rehearsal prices never are. Rows older than 7 days are pruned.
import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import type { Candle } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { marketCandles } from '../../db/schema';
import type { MarketFeed } from './phoenix';

const MIN = 60_000;
const KEEP_MS = 7 * 24 * 3600_000;
/** how much each timeframe of the chart asks for */
const SPAN = { '1m': 6 * 3600_000, '5m': 48 * 3600_000 } as const;
export type HistoryTf = keyof typeof SPAN;

interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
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
      } else out.push({ ...r, t });
    }
    return out;
  };

  return {
    /** listen to every market's live book, and prune once an hour */
    start() {
      for (const sym of d.symbols)
        off.push(
          d.feed.subscribe(sym, (m, source) => {
            if (source !== 'live' || m.kind !== 'book') return;
            const b = Number(m.bids?.[0]?.[0]),
              a = Number(m.asks?.[0]?.[0]);
            if (b > 0 && a > 0) seen(sym, (a + b) / 2, m.recvT ?? d.clock());
          }),
        );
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

    /** the chart's history for a market: 6 hours of 1-minute bars, or 2 days of 5-minute bars, with the minute in
     *  progress at the end */
    async candles(sym: string, tf: HistoryTf): Promise<Candle[]> {
      const now = d.clock();
      const rows = await d.db
        .select({ t: marketCandles.t, o: marketCandles.o, h: marketCandles.h, l: marketCandles.l, c: marketCandles.c })
        .from(marketCandles)
        .where(and(eq(marketCandles.sym, sym), gte(marketCandles.t, now - SPAN[tf])))
        .orderBy(asc(marketCandles.t));
      const cur = bars.get(sym);
      const all = cur && !rows.some((r) => r.t === cur.t) ? [...rows, { ...cur }] : rows;
      /* a mid is the average of two prices: rounded so it reads as a price, not 105.61500000000001 */
      const r = (x: number) => Math.round(x * 1e8) / 1e8;
      return (tf === '5m' ? fold(all, 5 * MIN) : all).map((b) => ({
        t: b.t,
        o: r(b.o),
        h: r(b.h),
        l: r(b.l),
        c: r(b.c),
        v: 0,
      }));
    },

    /** for tests: a price as if it came from the live book */
    seen,
  };
}
export type History = ReturnType<typeof createHistory>;
