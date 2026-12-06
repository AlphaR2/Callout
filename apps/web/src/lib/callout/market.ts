// Seam 1 of the Callout integration: the founder's market (src/callout/core/market.ts) filled from our server instead of
// his simulation. His components read `PAIRS`, each pair's `price` and `get(tf)` series, and redraw on the bus's `tick`;
// this adapter keeps exactly those objects up to date and fires exactly those events, so his code is untouched.
//
// - The market list and the first prices: GET /v1/prices. Our markets, in our order, under our names; a market the live
//   book has not priced yet joins the list when its first price arrives.
// - Every price after that: the public price socket (/v1/prices/live), batched by the server four times a second.
// - Candles: GET /v1/markets/:sym/candles, per timeframe, the first time a chart asks for it. The server keeps its own
//   record (no outside history), so long timeframes start short and grow.
// - Candle times follow the server's clock (each message carries it), never this device's.
//
// Nothing here decides anything: no price is made up, nothing moves without a message from the server. A market whose
// live book went quiet keeps its last price and is listed in `stale` (his screens have no stale state yet).
import { candle, priceList, priceMessage, pricesUrl, type PriceMarket } from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { SEAMS } from '@/callout/seams';
import { PAIRS, TF } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { setTrade } from '@/callout/core/trade';
import type { Candle, Pair, Series, Timeframe } from '@/callout/types/market';

/** His six markets, in his order (core/market.ts SEEDS): listed first when the server lists them, so his markets sheet
 *  and rail open on the majors as his do. The rest follow in the server's order. */
export const LEAD = ['BTC', 'ETH', 'SOL', 'DOGE', 'PEPE', 'TON'];
const leadOf = (sym: string) => {
  const i = LEAD.indexOf(sym);
  return i < 0 ? LEAD.length : i;
};

/** The coin dot for every market: the kit's neutral (ink-300). His six assets had brand colours; ours are a list. */
export const MARKET_DOT = '#A2A6B0';
/** Until the server has a day of record for a market, its volatility is unknown; his display code needs a number. It is
 *  never used to decide anything (the server works Edge out), only to draw. */
export const VOL_UNKNOWN = 0.002;
/** a series keeps at most this many candles (his limit) */
const MAX_CANDLES = 900;
/** candles roll over on time even when a quiet market's price does not change */
const ROLL_MS = 1000;
const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];
/** fewer candles than this and a chart says its history is still building (a market the history sources do not cover) */
const THIN = 30;

const candlesResponse = z.object({ candles: z.array(candle) });

export interface MarketDeps {
  /** our server, NEXT_PUBLIC_API_URL */
  api: string;
  fetch?: typeof fetch;
  WebSocket?: typeof WebSocket;
}

export interface MarketFeedHandle {
  /** resolves once the market list is in `PAIRS` */
  ready: Promise<void>;
  /** markets whose live book went quiet (their price is the last one seen) */
  readonly stale: ReadonlySet<string>;
  stop(): void;
}

export function connectMarket(d: MarketDeps): MarketFeedHandle {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const Socket = d.WebSocket ?? WebSocket;
  const bySym = new Map<string, Pair>();
  /* markets listed without a price yet: they become pairs on their first price */
  const pending = new Map<string, PriceMarket>();
  const stale = new Set<string>();
  /* this device's clock + offset = the server's clock (from the last message) */
  let offset = 0;
  const serverNow = () => Date.now() + offset;
  /* his random walk must not start: the prices and candles are ours (seams.ts) */
  SEAMS.market = true;
  /* a reload of a series replaces only what its own request started (a newer request wins) */
  const loads = new WeakMap<Series, number>();
  /* series whose history the server has answered for (the chart's loading state ends) */
  const done = new WeakSet<Series>();
  /* his chart shows a quiet state while a series loads, or while it has too little history to read (seams.ts) */
  SEAMS.chartState = (sym, tf) => {
    const s = bySym.get(sym)?.S[tf as Timeframe];
    if (!s || !done.has(s)) return 'loading';
    return s.c.length < THIN ? 'thin' : null;
  };
  let stopped = false;
  let ws: WebSocket | null = null;
  let tries = 0;
  let opened = false;
  let retry: ReturnType<typeof setTimeout> | null = null;

  function makePair(m: PriceMarket & { price: number }): Pair {
    const p: Pair = {
      s: m.sym,
      tab: m.tab,
      source: m.source,
      scores: m.scores,
      open: m.open,
      name: m.name,
      base: m.price,
      vol: m.vol ?? VOL_UNKNOWN,
      color: MARKET_DOT,
      price: m.price,
      S: {},
      markers: [],
      bias: 0,
      get(tf: Timeframe): Series {
        return this.S[tf] ?? (this.S[tf] = openSeries(this, tf));
      },
    };
    return p;
  }

  /** a series starts with the candle forming now, and its history follows from the server */
  function openSeries(p: Pair, tf: Timeframe): Series {
    const ms = TF[tf];
    const t = Math.floor(serverNow() / ms) * ms;
    const s: Series = {
      tf,
      ms,
      c: [{ id: 0, t, o: p.price, h: p.price, l: p.price, c: p.price, v: 0 }],
      listeners: new Set(),
    };
    void loadSeries(p, s);
    return s;
  }

  async function loadSeries(p: Pair, s: Series) {
    const n = (loads.get(s) ?? 0) + 1;
    loads.set(s, n);
    let rows: z.infer<typeof candle>[];
    try {
      const r = await doFetch(`${api}/v1/markets/${encodeURIComponent(p.s)}/candles?tf=${encodeURIComponent(s.tf)}`);
      if (!r.ok) return answered(s);
      rows = candlesResponse.parse(await r.json()).candles;
    } catch {
      return answered(s); // the chart keeps what it has; the next reconnect asks again
    }
    if (stopped || loads.get(s) !== n) return;
    if (!rows.length) return answered(s);
    const hist: Candle[] = rows
      .slice(-MAX_CANDLES)
      .map((x, i) => ({ id: i, t: x.t, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v }));
    /* the newest candle meets the live price: the same bucket takes it in, a later bucket starts from it */
    const last = hist[hist.length - 1]!;
    const t = Math.floor(serverNow() / s.ms) * s.ms;
    if (last.t === t) {
      last.c = p.price;
      last.h = Math.max(last.h, p.price);
      last.l = Math.min(last.l, p.price);
    } else if (last.t < t) {
      hist.push({
        id: last.id + 1,
        t,
        o: last.c,
        h: Math.max(last.c, p.price),
        l: Math.min(last.c, p.price),
        c: p.price,
        v: 0,
      });
      if (hist.length > MAX_CANDLES) hist.shift();
    }
    s.c.splice(0, s.c.length, ...hist); // his series are mutated in place, never replaced
    s.listeners.forEach((f) => f());
    answered(s);
  }

  /** a series' first answer from the server came (or failed): the chart stops showing "loading" */
  function answered(s: Series) {
    if (!done.has(s)) {
      done.add(s);
      emit('trade');
    }
    emit('tick');
  }

  /** a price, or just the time passing: the forming candle takes it, and a new one starts when its bucket is over (at
   *  most one per call, as his market does). Returns whether a candle was added. */
  function step(p: Pair, px: number, at: number): boolean {
    p.price = px;
    let added = false;
    for (const k in p.S) {
      const s = p.S[k as Timeframe]!;
      let q = s.c[s.c.length - 1]!;
      if (at >= q.t + s.ms) {
        q = { id: q.id + 1, t: Math.floor(at / s.ms) * s.ms, o: q.c, h: q.c, l: q.c, c: q.c, v: 0 };
        s.c.push(q);
        if (s.c.length > MAX_CANDLES) s.c.shift();
        s.listeners.forEach((f) => f());
        added = true;
      }
      q.c = px;
      if (px > q.h) q.h = px;
      if (px < q.l) q.l = px;
    }
    return added;
  }

  /** a listed market: updates its pair, or makes one (at the end of the list) once it has a price */
  function take(m: PriceMarket): boolean {
    if (m.stale) stale.add(m.sym);
    else stale.delete(m.sym);
    const p = bySym.get(m.sym);
    if (p) {
      p.scores = m.scores;
      p.open = m.open;
      if (m.price != null) step(p, m.price, serverNow());
      if (m.vol != null) p.vol = m.vol;
      return false;
    }
    if (m.price == null) {
      pending.set(m.sym, m);
      return false;
    }
    pending.delete(m.sym);
    const q = makePair({ ...m, price: m.price });
    bySym.set(m.sym, q);
    PAIRS.push(q);
    return true;
  }

  function onMessage(raw: string) {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return;
    }
    const m = priceMessage.safeParse(json);
    if (!m.success) return;
    const msg = m.data;
    if (msg.t === 'pong') return;
    offset = msg.at - Date.now();
    if (msg.t === 'snap') {
      for (const x of msg.markets) take(x);
    } else {
      for (const [sym, px] of Object.entries(msg.px)) {
        const p = bySym.get(sym);
        if (p) step(p, px, msg.at);
        else {
          const w = pending.get(sym);
          if (w) take({ ...w, price: px, stale: false });
        }
      }
      for (const sym of msg.stale ?? []) stale.add(sym);
      for (const sym of msg.live ?? []) stale.delete(sym);
    }
    emit('tick');
  }

  function connect() {
    if (stopped) return;
    const sock = new Socket(pricesUrl(api));
    ws = sock;
    sock.onopen = () => {
      tries = 0;
      /* after a break, every chart that is open asks for its history again (the gap is filled by the server's record) */
      if (opened) for (const p of bySym.values()) for (const k in p.S) void loadSeries(p, p.S[k as Timeframe]!);
      opened = true;
    };
    sock.onmessage = (e) => onMessage(String(e.data));
    sock.onclose = () => {
      if (ws === sock) ws = null;
      if (stopped) return;
      const wait = BACKOFF_MS[Math.min(tries++, BACKOFF_MS.length - 1)]!;
      retry = setTimeout(connect, wait * (0.75 + Math.random() * 0.5));
    };
  }

  const roll = setInterval(() => {
    const at = serverNow();
    let added = false;
    for (const p of bySym.values()) if (step(p, p.price, at)) added = true;
    if (added) emit('tick');
  }, ROLL_MS);

  const ready = (async () => {
    const r = await doFetch(`${api}/v1/prices`);
    if (!r.ok) throw new Error(`the market list did not load (${r.status})`);
    const list = priceList.parse(await r.json());
    offset = list.at - Date.now();
    if (stopped) return;
    PAIRS.splice(0, PAIRS.length); // his simulated assets never reach a page
    bySym.clear();
    /* his six first, then the rest as the server lists them (a stable sort keeps the server's order among equals) */
    for (const m of [...list.markets].sort((a, b) => leadOf(a.sym) - leadOf(b.sym))) take(m);
    /* his start-up already picked his simulated BTC for the chart (core/state.ts, at import): put ours of the same name
       on it, else the first listed, so the chart, the header and the ticket show our market */
    const was = ST.pair as Pair | undefined;
    const ours = (was && bySym.get(was.s)) ?? PAIRS[0];
    if (ours && was !== ours) setTrade(ours, ST.tf);
    emit('tick');
    connect();
  })();

  return {
    ready,
    stale,
    stop() {
      stopped = true;
      SEAMS.market = false;
      SEAMS.chartState = null;
      clearInterval(roll);
      if (retry) clearTimeout(retry);
      ws?.close();
      ws = null;
    },
  };
}
