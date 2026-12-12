// The Nigerian stocks beside Perps: paper calls on NGX equities, long and short at 1×, priced in naira. Same shape as the
// CoinGecko markets (modules/databank): a registry filled from the provider's list, a poll, and a feed in Phoenix's shape
// (a book made around the price) so the desk, the candle record, alerts and the price socket treat them as any market.
// What is different is the clock. NGX trades 10:00 to 14:30 WAT on weekdays, and the price only moves then (the provider
// is about 30 minutes behind). In session the price is polled every few minutes and goes stale, pausing trading, if the
// polls stop. After the close it is the day's final price, and a call can be opened or closed on it at that price (Daniel,
// 12 Dec 2026): the chart shows what NGX printed and nothing invented. The final price is read once the provider has it
// (it captures the close after 16:00 WAT); the rest of the night the server sleeps until the next open. Rooms and bouts
// never see these markets: they take Phoenix's.
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { marketHours, ngxMarkets, paperTrades } from '../../db/schema';
import { Fanout, type MarketFeed } from '../feeds/phoenix';
import { type NgxDay, type NgxProvider, NgxProviderError, type NgxStock } from './provider';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Lagos is UTC+1 all year */
const WAT = HOUR;
/** the book is said again this often while its price is fresh (the desk calls a book stale after 15 s) */
const BEAT_MS = 2000;
const LEVELS = 5;
/** a list shorter than this is a failed read, not a market: nothing is closed on the strength of it */
const MIN_LIST = 40;
/** after the close, a price this old is no longer the last one (a long weekend and a holiday fit in it) */
const CLOSED_FRESH_MS = 5 * DAY;
/** a polled price is live for this many polls in session */
const MISSED_POLLS = 3;
/** the trading days asked for a new stock: about three years (the Hobby plan trims it to that, bigger plans give it all) */
const HISTORY_DAYS = 800;
/** a plan without history, or a rate limit, is not asked again for this long */
const NO_HISTORY_MS = DAY;
const RATE_LIMITED_MS = 15 * MIN;

export const NGX_TAB = 'ng' as const;

export interface NgxMarket {
  sym: string;
  /** the ticker: the registry's key, as CoinGecko's markets carry theirs */
  id: string;
  name: string;
  tab: typeof NGX_TAB;
  dec: number;
  rank: number;
  open: boolean;
  source: 'ngx';
  board: string | null;
  sector: string | null;
}

export interface NgxDeps {
  db: Db;
  clock: () => number;
  provider: NgxProvider;
  /** milliseconds between polls while NGX is trading; 0: no polling */
  pollMs: number;
  /** milliseconds between two history requests (Kobo's Hobby plan allows 15 a minute); default 5000 */
  gapMs?: number;
  spreadBps: number;
  /** the size the paper book shows on each side, in paper dollars (an order takes at most a quarter of it) */
  bookUsd: number;
  log: { info?(obj: object, msg?: string): void; warn(obj: object, msg?: string): void };
  timers?: boolean;
}

/** a naira price shown to about five figures, never fewer than two decimals (the NGX ticks a stock by 5 kobo) */
export const ngxDecimals = (price: number) => Math.max(2, Math.min(4, 4 - Math.floor(Math.log10(price))));

/** the Lagos weekday (0 Sunday) and minute of the day */
function lagos(ms: number) {
  const d = new Date(ms + WAT);
  return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** how long until five minutes before the next weekday 10:00 WAT open, never less than `floor` (holidays are not known
 *  ahead: a closed Monday is found out by the status read, and the wait starts again) */
export function untilNextOpen(now: number, floor = 5 * MIN): number {
  for (let i = 0; i < 8; i++) {
    const t = now + i * DAY;
    const { day, min } = lagos(t);
    if (day === 0 || day === 6) continue;
    const at = t - min * MIN + 10 * HOUR - 5 * MIN;
    if (at - now >= floor) return at - now;
  }
  return floor;
}

export function createNgx(d: NgxDeps) {
  const markets = new Map<string, NgxMarket>();
  const prices = new Map<string, { px: number; polledAt: number }>();
  const fans = new Map<string, Fanout>();
  const watchers = new Set<(m: NgxMarket) => void>();
  /* closed markets somebody still holds: priced and listed until they are out */
  let held = new Set<string>();
  let inSession = false;
  /** the day's close has been read since the market shut (or the market has not opened today) */
  let finalRead = false;
  let stopped = false;
  let filling: Promise<void> | null = null;
  /** no history is asked for before this time (the plan has none, or the limit was hit) */
  let historyPausedUntil = 0;
  let pollTimer: NodeJS.Timeout | null = null;
  const timers: NodeJS.Timeout[] = [];

  const live = () => [...markets.values()].filter((m) => m.open || held.has(m.sym));
  const rowToMarket = (r: typeof ngxMarkets.$inferSelect): NgxMarket => ({
    sym: r.sym,
    id: r.sym,
    name: r.name,
    tab: NGX_TAB,
    dec: r.dec,
    rank: r.rank,
    open: r.open,
    source: 'ngx',
    board: r.board,
    sector: r.sector,
  });

  async function load() {
    const rows = await d.db.select().from(ngxMarkets);
    for (const r of rows) {
      const known = markets.has(r.sym);
      const m = rowToMarket(r);
      markets.set(r.sym, m);
      /* the last price we knew: a restart does not blank the tab while the first poll is on its way */
      if (r.price && r.price > 0 && !prices.has(r.sym)) prices.set(r.sym, { px: r.price, polledAt: r.refreshedAt });
      if (!known) for (const f of watchers) f(m);
    }
    await readHeld();
  }

  async function readHeld() {
    const rows = await d.db
      .selectDistinct({ sym: paperTrades.sym })
      .from(paperTrades)
      .where(isNull(paperTrades.closedAt));
    held = new Set(rows.map((r) => r.sym).filter((s) => markets.has(s)));
  }

  /** bring the registry and the prices up to date from one read of the provider's list; all or nothing */
  async function apply(list: NgxStock[]) {
    if (list.length < MIN_LIST) throw new Error(`NGX list has only ${list.length} stocks`);
    const now = d.clock();
    const ranked = [...list].sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
    await d.db.transaction(async (tx) => {
      await tx.update(ngxMarkets).set({ open: false });
      let rank = 0;
      for (const s of ranked) {
        const set = {
          name: s.name,
          board: s.board,
          sector: s.sector,
          dec: ngxDecimals(s.price),
          open: true,
          rank: ++rank,
          price: s.price,
          mcap: s.mcap,
          volume: s.volume,
          tradeDate: s.tradeDate,
          refreshedAt: now,
        };
        await tx
          .insert(ngxMarkets)
          .values({ sym: s.sym, ...set })
          .onConflictDoUpdate({ target: ngxMarkets.sym, set });
      }
    });
    for (const s of list) prices.set(s.sym, { px: s.price, polledAt: now });
    await load();
    await readHeld();
    beat();
  }

  /** a trading day is one bar at the day's start (UTC), in the table the 1D chart folds from; the other timeframes keep
   *  to our own record of the session */
  const dayStart = (date: string) => Date.parse(date + 'T00:00:00Z');

  /** write days of one stock: the history keeps what is there, the evening's official bar replaces ours */
  async function saveDays(sym: string, days: NgxDay[], replace: boolean) {
    const rows = days
      .map((x) => ({ sym, t: dayStart(x.date), o: x.o, h: x.h, l: x.l, c: x.c, v: x.v }))
      .filter((r) => Number.isFinite(r.t));
    for (let j = 0; j < rows.length; j += 500) {
      const q = d.db.insert(marketHours).values(rows.slice(j, j + 500));
      if (replace)
        await q.onConflictDoUpdate({
          target: [marketHours.sym, marketHours.t],
          set: { o: sql`excluded.o`, h: sql`excluded.h`, l: sql`excluded.l`, c: sql`excluded.c`, v: sql`excluded.v` },
        });
      else await q.onConflictDoNothing();
    }
  }

  /** once the day's final price is read, its official bar for every stock that has a range: no request of its own */
  async function saveCloses(list: NgxStock[]) {
    for (const s of list) {
      if (!s.tradeDate || s.open == null || s.high == null || s.low == null) continue;
      await saveDays(
        s.sym,
        [
          {
            date: s.tradeDate,
            o: s.open,
            h: Math.max(s.high, s.open, s.price),
            l: Math.min(s.low, s.open, s.price),
            c: s.price,
            v: s.volume,
          },
        ],
        true,
      );
    }
  }

  /** the daily history of every listed stock that has none yet, one at a time and paced, while the plan allows it */
  async function fill() {
    if (d.clock() < historyPausedUntil) return;
    const rows = await d.db
      .select({ sym: ngxMarkets.sym })
      .from(ngxMarkets)
      .where(and(eq(ngxMarkets.open, true), isNull(ngxMarkets.historyAt)))
      .orderBy(asc(ngxMarkets.rank));
    for (const r of rows) {
      if (stopped) return;
      try {
        await saveDays(r.sym, await d.provider.history(r.sym, HISTORY_DAYS), false);
        await d.db.update(ngxMarkets).set({ historyAt: d.clock() }).where(eq(ngxMarkets.sym, r.sym));
      } catch (e) {
        if (e instanceof NgxProviderError && (e.status === 403 || e.status === 429)) {
          historyPausedUntil = d.clock() + (e.status === 403 ? NO_HISTORY_MS : RATE_LIMITED_MS);
          d.log.warn(
            { status: e.status },
            e.status === 403 ? 'ngx: this plan has no price history' : 'ngx: history rate limit',
          );
          return;
        }
        d.log.warn({ err: String(e), sym: r.sym }, 'ngx: history');
      }
      const gap = d.gapMs ?? 5000;
      if (gap > 0) await new Promise((res) => setTimeout(res, gap).unref());
    }
  }
  const fillSoon = () => {
    filling ??= fill()
      .catch((e) => d.log.warn({ err: String(e) }, 'ngx: history'))
      .finally(() => (filling = null));
  };

  /** the market's state from the provider, with Lagos's clock to fall back on when it cannot be reached */
  async function sessionOpen(): Promise<{ open: boolean; holiday: string | null }> {
    try {
      return await d.provider.status();
    } catch (e) {
      d.log.warn({ err: String(e) }, 'ngx: market status');
      const { day, min } = lagos(d.clock());
      return { open: day >= 1 && day <= 5 && min >= 10 * 60 && min < 14 * 60 + 30, holiday: null };
    }
  }

  /** one round: read the status, read the list when it is worth reading, and say how long to sleep */
  async function cycle(): Promise<number> {
    try {
      const st = await sessionOpen();
      const now = d.clock();
      inSession = st.open;
      if (st.open) finalRead = false;
      const { day, min } = lagos(now);
      const shut = day === 0 || day === 6 || st.holiday != null || min < 10 * 60;
      /* the first read after the close may be the last session's last trades, not its final price: read again until one
         comes after 16:00 WAT (or the market never opened that day) */
      const needList = st.open || !finalRead || prices.size === 0;
      if (needList) {
        const snap = await d.provider.stocks();
        await apply(snap.stocks);
        if (!st.open && (shut || min >= 16 * 60)) {
          finalRead = true;
          await saveCloses(snap.stocks);
        }
        d.log.info?.({ stocks: snap.stocks.length, open: st.open }, 'ngx: prices read');
        if (d.timers ?? true) fillSoon();
      }
      if (st.open) return d.pollMs;
      return finalRead ? Math.min(untilNextOpen(now), 6 * HOUR) : 30 * MIN;
    } catch (e) {
      d.log.warn({ err: String(e) }, 'ngx: prices');
      return Math.max(d.pollMs, 5 * MIN);
    }
  }

  /** a price may be called live: read lately while NGX trades, or the day's last while it is shut */
  const fresh = (polledAt: number, now: number) =>
    now - polledAt < (inSession ? MISSED_POLLS * d.pollMs + 30_000 : CLOSED_FRESH_MS);

  function bookOf(sym: string, now: number) {
    const p = prices.get(sym);
    if (!p || !fresh(p.polledAt, now)) return null;
    const half = d.spreadBps / 2 / 10_000;
    const qty = d.bookUsd / LEVELS / p.px;
    const side = (dir: 1 | -1): Array<[number, number]> =>
      Array.from({ length: LEVELS }, (_, i) => [p.px * (1 + dir * (half + i * 0.0001)), qty]);
    return { kind: 'book' as const, sym, bids: side(-1), asks: side(1), recvT: now };
  }

  /** say every fresh book again */
  function beat() {
    const now = d.clock();
    for (const [sym, fan] of fans) {
      const book = bookOf(sym, now);
      if (book) fan.send(book, 'live', (e) => d.log.warn({ err: String(e), sym }, 'ngx: listener'));
    }
  }

  const feed: Pick<MarketFeed, 'subscribe' | 'status' | 'close'> = {
    subscribe(sym, fn) {
      let fan = fans.get(sym);
      if (!fan) fans.set(sym, (fan = new Fanout()));
      const off = fan.add(fn);
      /* 1× only: a daily-read price carries no leverage */
      fn({ kind: 'meta', sym, maxLeverage: 1, name: markets.get(sym)?.name, recvT: d.clock() }, 'live');
      const book = bookOf(sym, d.clock());
      if (book) fn(book, 'live');
      return off;
    },
    status: () =>
      Object.fromEntries(
        [...fans.keys()].map((s) => [
          s,
          { source: 'live' as const, lastBookAt: prices.get(s)?.polledAt ?? 0, retries: 0 },
        ]),
      ),
    close: () => fans.clear(),
  };

  return {
    load,
    cycle,
    fill,
    beat,
    feed,
    /** is the exchange trading now, as last read */
    inSession: () => inSession,
    has: (sym: string) => markets.has(sym),
    market: (sym: string) => markets.get(sym) ?? null,
    /** the markets shown: the open ones, and closed ones somebody still holds */
    list: () => live().sort((a, b) => a.rank - b.rank),
    /** told of every market, those already known and each new one */
    watch(f: (m: NgxMarket) => void) {
      watchers.add(f);
      for (const m of markets.values()) f(m);
    },
    /** start polling (returns at once) */
    start() {
      if (!d.pollMs || !(d.timers ?? true)) return;
      const again = async () => {
        if (stopped) return;
        const wait = await cycle();
        if (stopped) return;
        pollTimer = setTimeout(() => void again(), wait);
        pollTimer.unref();
      };
      void again();
      const b = setInterval(beat, BEAT_MS);
      b.unref();
      timers.push(b);
    },
    async stop() {
      stopped = true;
      if (pollTimer) clearTimeout(pollTimer);
      for (const t of timers.splice(0)) clearInterval(t);
      await filling;
    },
  };
}
export type Ngx = ReturnType<typeof createNgx>;
