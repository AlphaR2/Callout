/**
 * The simulated market: six assets, one live price each, and candle series built from that price.
 * (Prototype: the "market" section of engine.js.) Nothing here talks to a server.
 * `init()` starts the 250 ms loop; `stepMarket()` is one turn of that loop.
 */
import type { Candle, Pair, Series, Timeframe } from '../types/market';
import { emit } from './bus';
import { gauss, pad2 } from './format';
import { every } from './timers';
import { SEAMS } from '../seams';

/** Length of each timeframe in milliseconds. */
export const TF: Record<Timeframe, number> = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1H': 36e5, '4H': 144e5, '1D': 864e5 };
/** The timeframes in order, shortest first. */
export const TFK = Object.keys(TF) as Timeframe[];
/** Each timeframe spelled out, e.g. '15 minutes'. */
export const TFNAME: Record<Timeframe, string> = { '1m': '1 minute', '5m': '5 minutes', '15m': '15 minutes', '30m': '30 minutes', '1H': '1 hour', '4H': '4 hours', '1D': '1 day' };
/** Short month names, January first. */
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A candle's time label for a chart whose candles are `ms` long, in the viewer's local time:
 * 'Jan 5' for daily candles, '5 09h' (day of month, hour) from 4 hours up, otherwise 'HH:MM'.
 */
export function fmtTime(t: number, ms: number): string {
  const d = new Date(t);
  if (ms >= 864e5) return `${MON[d.getMonth()]} ${d.getDate()}`;
  if (ms >= 144e5) return `${d.getDate()} ${pad2(d.getHours())}h`;
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * How much a candle of length `ms` typically moves, as a fraction of price.
 * Longer candles move more, but less than a pure random walk would: keeps daily charts believable.
 */
export const tfVol = (p: Pick<Pair, 'vol'>, ms: number): number => p.vol * Math.pow(ms / 6e4, .4);

/**
 * Make `n` candles of believable history for a pair on a timeframe, ending now at the pair's live price.
 * The last candle is the one still forming. Candle ids run 0 to n-1.
 */
export function genSeries(p: Pick<Pair, 'vol' | 'price'>, tf: Timeframe, n = 320): Series {
  const ms = TF[tf], sv = tfVol(p, ms), c: Candle[] = [];
  let x = 1, tr = 0;
  const t0 = Math.floor(Date.now() / ms) * ms - (n - 1) * ms;
  for (let i = 0; i < n; i++) {
    tr = tr * .9 + gauss() * .09;
    const o = x, cl = o * (1 + (gauss() + tr) * sv),
      h = Math.max(o, cl) * (1 + Math.abs(gauss()) * sv * .5),
      l = Math.min(o, cl) * (1 - Math.abs(gauss()) * sv * .5);
    c.push({ id: i, t: t0 + i * ms, o, h, l, c: cl, v: (.35 + Math.random()) * (1 + Math.abs(cl - o) / o / sv) });
    x = cl;
  }
  const last = c[n - 1], fr = (Date.now() - last.t) / ms;
  last.o = c[n - 2].c;
  last.c = last.o * (1 + gauss() * sv * Math.sqrt(fr));
  last.h = Math.max(last.o, last.c);
  last.l = Math.min(last.o, last.c);
  last.v = 1.5 * fr;
  const k = p.price / last.c;
  c.forEach((q) => { q.o *= k; q.h *= k; q.l *= k; q.c *= k; });
  return { tf, ms, c, listeners: new Set() };
}

/** The fixed facts about each asset; the live fields are added below. */
const SEEDS: Pick<Pair, 's' | 'name' | 'base' | 'vol' | 'color'>[] = [
  { s: 'BTC', name: 'Bitcoin', base: 98420, vol: .0012, color: '#F7931A' },
  { s: 'ETH', name: 'Ethereum', base: 3420, vol: .0018, color: '#9A9AFF' },
  { s: 'SOL', name: 'Solana', base: 184.2, vol: .0026, color: '#14F195' },
  { s: 'DOGE', name: 'Dogecoin', base: .2143, vol: .0032, color: '#D9B94A' },
  { s: 'PEPE', name: 'Pepe', base: .0000182, vol: .0045, color: '#6CCB5F' },
  { s: 'TON', name: 'Toncoin', base: 5.42, vol: .0024, color: '#2AA9F0' },
];

/** Every tradable asset, in display order. Each starts within about 1% of its base price. */
export const PAIRS: Pair[] = SEEDS.map((p): Pair => ({
  ...p,
  price: p.base * (1 + gauss() * .006),
  S: {},
  markers: [],
  bias: 0,
  get(tf: Timeframe): Series { return this.S[tf] || (this.S[tf] = genSeries(this, tf)); },
}));

/**
 * The pair with this symbol, e.g. `pairOf('BTC')`.
 * Typed as always found because every caller passes a symbol taken from `PAIRS`; for a symbol that is not
 * listed it returns `undefined` at run time, exactly as the prototype did, so check before trusting free text.
 */
export const pairOf = (s: string): Pair => PAIRS.find((p) => p.s === s) as Pair;

/** How often the market moves, in milliseconds. */
export const TICK = 250;

/**
 * One market tick: move every pair's price a little, then bring every loaded candle series up to date.
 * When `now` has passed the end of a series' newest candle, a new candle is started (at most one per call),
 * the series is trimmed to 900 candles and its listeners are told. Ends with `emit('tick')`.
 * The loop started by `init()` calls this every `TICK` ms; call it yourself to move the market by hand.
 */
export function stepMarket(now: number = Date.now()): void {
  for (const p of PAIRS) {
    const sig = p.vol * Math.sqrt(TICK / 6e4) * 1.4;
    p.bias = p.bias * .995 + gauss() * sig * .012;
    p.price *= 1 + gauss() * sig + p.bias;
    for (const k in p.S) {
      const s = p.S[k as Timeframe] as Series;
      let q = s.c[s.c.length - 1];
      if (now >= q.t + s.ms) {
        q = { id: q.id + 1, t: Math.floor(now / s.ms) * s.ms, o: q.c, h: q.c, l: q.c, c: q.c, v: 0 };
        s.c.push(q);
        if (s.c.length > 900) s.c.shift();
        s.listeners.forEach((f) => f());
      }
      q.c = p.price;
      if (p.price > q.h) q.h = p.price;
      if (p.price < q.l) q.l = p.price;
      q.v += Math.random() * 3 * TICK / s.ms;
    }
  }
  emit('tick');
}

/** The pair's change over roughly the last two hours (120 one-minute candles), in percent. */
export const chgOf = (p: Pair): number => {
  if (p.source === 'ngx') { /* a stock trades once a day: its change is today's close against the day before */
    const d = p.get('1D').c;
    if (d.length >= 2) return (p.price / d[d.length - 2].c - 1) * 100;
  }
  const c = p.get('1m').c;
  return (p.price / c[Math.max(0, c.length - 120)].o - 1) * 100;
};

let started = false;
/** Start the market loop: `stepMarket()` every `TICK` ms. Safe to call more than once; only the first call counts. */
export function init(): void {
  if (started) return;
  started = true;
  if (SEAMS.market) return; /* our market feed moves the prices and rolls the candles (seams.ts): no random walk */
  every(TICK, () => stepMarket());
}
