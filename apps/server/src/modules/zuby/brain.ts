// Zuby's replies, ported from the founder's `core/brain.ts` (a rule-based stand-in for a language model): it reads a
// question, works out which of his intents it is, and answers with what Zuby says, the visible steps on the way, and
// buttons to confirm. His intents, their order and his words are kept. Nothing here trades: a step or a button names a
// move (open a chart, prepare a ticket, ...) and the browser makes it with his own functions once you tap.
// Changes, each for production (logged in docs/CALLOUT.md):
// - the coins a question can name are our listed markets (decided for seam 1), not his six: a market is named by its full
//   name or his aliases in any case, or by its symbol in capitals (so "near" or "link" in a sentence is not a market);
// - signed out, the questions about your trades say to sign in, not that you have none;
// - with no volume in our record (the book's mid), the explanation leaves out his volume sentence instead of a NaN;
// - with no graded forecast yet, Zuby says so instead of "right 0 percent of the time".
import type { Candle, ChartTf, ZubyMove, ZubyReply } from '@earnduel/contract';
import { forecast } from './forecast';

/** his aliases for the coins he listed (lower case), by symbol */
const COINW: Record<string, string[]> = {
  BTC: ['btc', 'bitcoin'],
  ETH: ['eth', 'ethereum', 'ether'],
  SOL: ['sol', 'solana'],
  DOGE: ['doge', 'dogecoin'],
  PEPE: ['pepe'],
  TON: ['ton', 'toncoin'],
};
/** his timeframes, spelled out */
const TFNAME: Record<ChartTf, string> = {
  '1m': '1 minute',
  '5m': '5 minutes',
  '15m': '15 minutes',
  '30m': '30 minutes',
  '1H': '1 hour',
  '4H': '4 hours',
  '1D': '1 day',
};

export interface BrainMarket {
  sym: string;
  name: string;
  price: number;
}
export interface BrainTrade {
  id: string;
  sym: string;
  side: 'long' | 'short';
  /** the margin it holds, its quantity and entry */
  margin: number;
  qty: number;
  entry: number;
}
export interface BrainCall {
  id: string;
  side: 'long' | 'short';
  /** the analyst's name, and their record's percent right (null: nothing closed yet) */
  name: string;
  pct: number | null;
}
export interface BrainCtx {
  /** the listed markets with a price, in the list's order */
  markets: BrainMarket[];
  /** the market and timeframe on your chart */
  chart: { sym: string; tf: ChartTf };
  candles(sym: string, tf: ChartTf): Promise<Candle[]>;
  /** your open paper trades, newest first; null when signed out */
  trades: BrainTrade[] | null;
  /** Zuby's record (his `KR.record()`) */
  record: { n: number; pct: number };
  /** the open calls on a market */
  calls(sym: string): Promise<BrainCall[]>;
}

/* his number formats (core/format.ts) */
const dec = (p: number) => (p >= 10 ? 2 : p >= 1 ? 3 : p >= 0.01 ? 4 : p >= 0.0001 ? 6 : 8);
const fmt = (p: number) => p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) });
export const short = (p: number) => (p >= 1000 ? Math.round(p).toLocaleString('en-US') : fmt(p));
const money = (v: number) =>
  '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sgnPct = (v: number, d = 2) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + '%';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first listed market a question names (see the header), or null. `q` is the question as typed. */
export function findCoin(q: string, markets: BrainMarket[]): BrainMarket | null {
  const t = q.toLowerCase();
  for (const m of markets) {
    const words = [m.name.toLowerCase(), ...(COINW[m.sym] ?? [])];
    if (words.some((w) => w && new RegExp('\\b' + esc(w) + '\\b').test(t))) return m;
    if (new RegExp('\\b' + esc(m.sym) + '\\b').test(q)) return m;
  }
  return null;
}

/** his `pnl`: a trade's profit at the price now, in dollars and in percent of its margin */
const pnlOf = (p: BrainTrade, px: number) => {
  const v = p.qty * (px - p.entry) * (p.side === 'long' ? 1 : -1);
  return { v, pct: p.margin ? (v / p.margin) * 100 : 0 };
};
/** his `chgOf`: the change from the open two hours of minutes ago */
const chgOf = (price: number, cs: Candle[]) => {
  const c = cs[Math.max(0, cs.length - 120)];
  return c ? (price / c.o - 1) * 100 : 0;
};

const SIGN_IN = 'Sign in and I can check your trades.';

/**
 * Answer a question. His intents, tried in his order; the first that matches wins:
 * buy / sell, close, portfolio, forecast, who is calling, explain, a timeframe, your bouts, Live, a coin or its price,
 * and anything else (what Zuby can do).
 */
export async function brain(q: string, x: BrainCtx): Promise<ZubyReply> {
  const t = q.toLowerCase(),
    coin = findCoin(q, x.markets),
    P = coin ?? x.markets.find((m) => m.sym === x.chart.sym) ?? x.markets[0];
  const steps: ZubyReply['steps'] = [];
  const step = (label: string, move: ZubyMove | null = null) => void steps.push({ label, move });
  const reply = (say: string, actions: ZubyReply['actions'] = []): ZubyReply => ({ steps, say, actions });
  if (!P) return reply('No market is priced right now. Ask me again in a moment.');
  const tf = x.chart.tf;
  const chart: ZubyMove = { k: 'chart', sym: P.sym, tf };
  const am = t.match(/\$\s*([\d,.]+)\s*(k)?|([\d,.]+)\s*(k)?\s*(dollars|bucks|usd|usdt)\b/),
    amt = am ? parseFloat((am[1] || am[3]!).replace(/,/g, '')) * (am[2] || am[4] ? 1000 : 1) : null;
  const tfm = t.match(/(\d+)\s*(m|min|mins|minute|minutes|h|hr|hour|hours|d|day)\b/);
  if (/\b(buy|long|sell|short)\b/.test(t) && !/\bclose\b/.test(t) && !/calls?/.test(t)) {
    const side = /\b(sell|short)\b/.test(t) ? 'short' : 'long',
      usd = amt && amt > 0 ? amt : 100;
    step(`Reading ${P.sym} price`);
    return reply(`I've prepared a ${usd} dollar ${side} on ${P.name} at ${short(P.price)}. Review it and confirm.`, [
      { label: 'Review ticket', primary: true, move: { k: 'ticket', sym: P.sym, side, usd } },
    ]);
  }
  if (/\bclose\b/.test(t)) {
    if (!x.trades) return reply(SIGN_IN);
    const pos = x.trades.find((p) => !coin || p.sym === coin.sym);
    if (!pos) return reply(coin ? `You have no open ${coin.name} trade.` : 'You have no open trades.');
    const m = x.markets.find((k) => k.sym === pos.sym);
    const { v } = pnlOf(pos, m?.price ?? pos.entry);
    step('Finding your position');
    return reply(`Your ${m?.name ?? pos.sym} ${pos.side} is ${v >= 0 ? 'up' : 'down'} ${money(v)}. Tap to close it.`, [
      { label: `Close ${pos.sym} ${pos.side}`, primary: true, move: { k: 'close', trade: pos.id } },
    ]);
  }
  if (/(portfolio|my trades|positions|how am i|p&l|pnl)/.test(t)) {
    if (!x.trades) return reply(SIGN_IN);
    step('Checking your live trades');
    const rows = x.trades.map((p) => {
      const m = x.markets.find((k) => k.sym === p.sym);
      return { name: m?.name ?? p.sym, ...pnlOf(p, m?.price ?? p.entry) };
    });
    if (!rows.length) return reply('You have no live trades right now.');
    const up = rows.reduce((s, r) => s + r.v, 0),
      b = rows.slice().sort((r, s) => s.pct - r.pct),
      w = b[b.length - 1]!;
    return reply(
      `${rows.length} live, ${up >= 0 ? 'up' : 'down'} ${money(up)} overall. ${b[0]!.name} is the best at ${sgnPct(b[0]!.pct)}${rows.length > 1 ? `, ${w.name} is the weak one at ${sgnPct(w.pct)}` : ''}.`,
      [{ label: 'Open You', primary: false, move: { k: 'you' } }],
    );
  }
  if (/(forecast|predict|where.*(going|headed)|what do you see)/.test(t)) {
    step(`Opening ${P.sym}`, chart);
    step('Reading the last 64 candles');
    const cs = await x.candles(P.sym, tf),
      K = forecast(cs, cs.length - 1),
      r = x.record;
    if (!K) return reply('Not enough candles yet.');
    const graded = r.n
      ? `I've been right ${r.pct} percent of the time, so treat it as one opinion.`
      : `None of my forecasts has been graded yet, so treat it as one opinion.`;
    return reply(
      `I see ${P.name} ${K.chg >= 0 ? 'rising' : 'falling'} about ${Math.abs(K.chg).toFixed(2)} percent over the next 24 candles. ${graded}`,
    );
  }
  if (/(who.*call|calls on|analysts?|sentiment)/.test(t)) {
    step(`Scanning calls on ${P.sym}`);
    const cs = await x.calls(P.sym);
    if (!cs.length) return reply(`Nobody has an open call on ${P.name}.`);
    const L = cs.filter((c) => c.side === 'long').length,
      top = cs.slice().sort((a, b) => (b.pct || 0) - (a.pct || 0))[0]!;
    const best = top.pct != null ? ` ${top.name} has the best record at ${top.pct} percent.` : '';
    return reply(
      `${cs.length} open call${cs.length > 1 ? 's' : ''} on ${P.name}: ${L} long, ${cs.length - L} short.${best}`,
      [{ label: `Play ${top.name}`, primary: true, move: { k: 'play', call: top.id } }],
    );
  }
  if (/(explain|what happened|summar|last \d+)/.test(t)) {
    const nm = t.match(/last\s+(\d+)/),
      N = nm ? clamp(+nm[1]!, 5, 150) : 30;
    step(`Reading the last ${N} candles on ${P.sym}`);
    const cs = await x.candles(P.sym, tf),
      b = cs.length - 1;
    if (b < 1) return reply('Not enough candles yet.');
    return reply(explainTxt(P.name, cs, b - N + 1, b));
  }
  if (tfm && /(switch|change|timeframe|candles?|make it|go to)/.test(t)) {
    const n = +tfm[1]!,
      u = tfm[2]![0],
      key = (u === 'm' ? `${n}m` : u === 'h' ? `${n}H` : '1D') as ChartTf;
    if (!TFNAME[key]) return reply('I can do 1, 5, 15 and 30 minutes, 1 or 4 hours, or 1 day.');
    step(`Switching ${P.sym} to ${key}`, { k: 'chart', sym: P.sym, tf: key });
    return reply(`${P.name} is on ${TFNAME[key]} candles now.`);
  }
  if (/(my bout|start a bout|new bout|call out|challenge)/.test(t)) {
    step('Opening your bouts', { k: 'bouts' });
    return reply('Here are your bouts. Tap New bout to call out friends.');
  }
  if (/(battle|bout|live|room|show)/.test(t)) {
    step('Opening Live', { k: 'live' });
    return reply('Here are the live shows. Swipe for the next one.');
  }
  if (coin || /(price|how much|show)/.test(t)) {
    step(`Opening ${P.sym}`, chart);
    const ch = chgOf(P.price, await x.candles(P.sym, '1m'));
    return reply(`${P.name} is at ${short(P.price)}, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(2)} percent.`);
  }
  return reply(
    'I can open a chart, give my forecast, check your trades, tell you who is calling a coin, or set up a trade for you to confirm.',
  );
}

/**
 * His `explainTxt`: a stretch of candles in a sentence or two (the move, the range, how many closed green, volume
 * against the 80 candles before) and the forecast from its end. Our record has no volume, so that sentence is left out.
 */
export function explainTxt(name: string, cs: Candle[], a: number, b: number): string {
  a = Math.max(1, a);
  const N = b - a + 1,
    chg = (cs[b]!.c / cs[a]!.o - 1) * 100;
  let hi = -Infinity,
    lo = Infinity,
    ups = 0,
    vs = 0;
  for (let i = a; i <= b; i++) {
    hi = Math.max(hi, cs[i]!.h);
    lo = Math.min(lo, cs[i]!.l);
    vs += cs[i]!.v;
    if (cs[i]!.c >= cs[i]!.o) ups++;
  }
  let va = 0,
    vn = 0;
  for (let i = Math.max(0, a - 80); i < a; i++) {
    va += cs[i]!.v;
    vn++;
  }
  const K = forecast(cs, b);
  const vol =
    vs > 0 && va > 0 && vn
      ? (() => {
          const vr = vs / N / (va / vn);
          return ` and volume ran ${vr.toFixed(1)} times the recent average, so ${vr > 1.3 ? 'there was real participation' : vr < 0.8 ? 'participation was thin' : 'participation was normal'}`;
        })()
      : '';
  return `Over ${N} candles ${name} ${chg >= 0 ? 'rose' : 'fell'} ${Math.abs(chg).toFixed(2)}%, inside ${short(lo)} to ${short(hi)}. ${ups} of ${N} closed green${vol}.${K ? ` From the end of that range I see ${sgnPct(K.chg)} over the next 24 candles.` : ''}`;
}
