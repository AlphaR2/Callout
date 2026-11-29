/**
 * The agent's brain: a rule-based stand-in for a language model. It reads a question, works out which of a dozen
 * intents it is, does the visible steps (open a chart, switch timeframe, ...) and returns what Zuby says plus
 * any buttons to confirm. Nothing here trades by itself: orders are always prepared for you to confirm.
 * (Prototype: `COINW`, `findCoin`, `brain`, `explainTxt` in core.js.)
 */
import type { BrainReply, BrainStep, Side } from '../types/core';
import type { Candle, Pair, Timeframe } from '../types/market';
import { openBouts } from './bouts';
import { CALLS, recOf } from './calls';
import { KR, forecast } from './forecast';
import { clamp, money, sgnPct, short } from './format';
import { TF, TFNAME, chgOf, pairOf } from './market';
import { closePos, pnl } from './positions';
import { ST } from './state';
import { openTicket } from './ticket';
import { playCall, setTrade } from './trade';
import { go, toast } from './ui';

/** The words that name each coin in a question, lower case, by symbol. */
export const COINW: Record<string, string[]> = { BTC: ['btc', 'bitcoin'], ETH: ['eth', 'ethereum', 'ether'], SOL: ['sol', 'solana'], DOGE: ['doge', 'dogecoin'], PEPE: ['pepe'], TON: ['ton', 'toncoin'] };

/** The first coin named in `t` (which must already be lower case), matched on whole words. Null when none is named. */
export function findCoin(t: string): Pair | null {
  for (const [s, ws] of Object.entries(COINW)) if (ws.some((w) => new RegExp('\\b' + w + '\\b').test(t))) return pairOf(s) as Pair;
  return null;
}

/**
 * Answer a question. Intents are tried in this order; the first that matches wins:
 * 1. buy / long / sell / short (not with "close" or "call(s)"): prepare a ticket ($100 unless an amount is named) for you to review.
 * 2. close: find your open trade (on the named coin, or the newest) and offer to close it.
 * 3. portfolio / positions / p&l / "how am i": sum up your live trades.
 * 4. forecast / predict / "where is it going": open the chart and give the 24-candle forecast.
 * 5. "who is calling" / calls on / analysts / sentiment: count open calls on the coin and offer the best analyst's call.
 * 6. explain / summarise / "last N": describe the last N candles (5 to 150, default 30).
 * 7. a timeframe ("15 min", "4h", "1 day") with switch / change / candles / "make it" / "go to": switch the chart.
 * 8. "my bout" / "start a bout" / "call out" / challenge: open your bouts.
 * 9. battle / bout / live / room / show: open Live.
 * 10. a coin was named, or price / "how much" / show: open the chart and give price and change.
 * 11. anything else: say what Zuby can do.
 * A coin named in the question is used; otherwise the pair on the chart (`ST.pair`).
 * `step(label, fn?)` is awaited for each visible step; `fn` is the step's side effect.
 */
export async function brain(q: string, step: BrainStep): Promise<BrainReply> {
  const t = q.toLowerCase(), coin = findCoin(t), P = coin || ST.pair;
  const am = t.match(/\$\s*([\d,.]+)\s*(k)?|([\d,.]+)\s*(k)?\s*(dollars|bucks|usd|usdt)\b/), amt = am ? parseFloat((am[1] || am[3]).replace(/,/g, '')) * ((am[2] || am[4]) ? 1000 : 1) : null;
  const tfm = t.match(/(\d+)\s*(m|min|mins|minute|minutes|h|hr|hour|hours|d|day)\b/);
  if (/\b(buy|long|sell|short)\b/.test(t) && !/\bclose\b/.test(t) && !/calls?/.test(t)) {
    const side: Side = /\b(sell|short)\b/.test(t) ? 'short' : 'long', usd = amt || 100; await step(`Reading ${P.s} price`);
    return { say: `I've prepared a ${usd} dollar ${side} on ${P.name} at ${short(P.price)}. Review it and confirm.`, actions: [{ label: 'Review ticket', primary: true, fn: () => { setTrade(P, ST.tf); go('trade'); openTicket({ pair: P, side, usd }); } }] };
  }
  if (/\bclose\b/.test(t)) {
    const pos = ST.positions.find((p) => !coin || p.pair === coin); if (!pos) return { say: coin ? `You have no open ${coin.name} trade.` : 'You have no open trades.' };
    const { v } = pnl(pos); await step('Finding your position');
    return { say: `Your ${pos.pair.name} ${pos.side} is ${v >= 0 ? 'up' : 'down'} ${money(v)}. Tap to close it.`, actions: [{ label: `Close ${pos.pair.s} ${pos.side}`, primary: true, fn: () => { closePos(pos, 'manual'); toast('Closed'); } }] };
  }
  if (/(portfolio|my trades|positions|how am i|p&l|pnl)/.test(t)) {
    await step('Checking your live trades'); const rows = ST.positions.map((p) => ({ p, ...pnl(p) })); if (!rows.length) return { say: 'You have no live trades right now.' };
    const up = rows.reduce((s, x) => s + x.v, 0), b = rows.slice().sort((x, y) => y.pct - x.pct), w = b[b.length - 1];
    return { say: `${rows.length} live, ${up >= 0 ? 'up' : 'down'} ${money(up)} overall. ${b[0].p.pair.name} is the best at ${sgnPct(b[0].pct)}${rows.length > 1 ? `, ${w.p.pair.name} is the weak one at ${sgnPct(w.pct)}` : ''}.`, actions: [{ label: 'Open You', fn: () => go('you') }] };
  }
  if (/(forecast|predict|where.*(going|headed)|what do you see)/.test(t)) {
    await step(`Opening ${P.s}`, () => { setTrade(P, ST.tf); go('trade'); }); await step('Reading the last 64 candles'); const cs = P.get(ST.tf).c, K = forecast(cs, cs.length - 1), r = KR.record();
    return { say: K ? `I see ${P.name} ${K.chg >= 0 ? 'rising' : 'falling'} about ${Math.abs(K.chg).toFixed(2)} percent over the next 24 candles. I've been right ${r.pct} percent of the time, so treat it as one opinion.` : 'Not enough candles yet.' };
  }
  if (/(who.*call|calls on|analysts?|sentiment)/.test(t)) {
    await step(`Scanning calls on ${P.s}`); const cs = CALLS.filter((c) => c.pair === P && c.status === 'open'); if (!cs.length) return { say: `Nobody has an open call on ${P.name}.` };
    const L = cs.filter((c) => c.side === 'long').length, top = cs.slice().sort((x, y) => (recOf(y.a).pct || 0) - (recOf(x.a).pct || 0))[0];
    return { say: `${cs.length} open call${cs.length > 1 ? 's' : ''} on ${P.name}: ${L} long, ${cs.length - L} short. ${top.A.name} has the best record at ${recOf(top.a).pct} percent.`, actions: [{ label: `Play ${top.A.name}`, primary: true, fn: () => playCall(top) }] };
  }
  if (/(explain|what happened|summar|last \d+)/.test(t)) {
    const nm = t.match(/last\s+(\d+)/), N = nm ? clamp(+nm[1], 5, 150) : 30; await step(`Reading the last ${N} candles on ${P.s}`); const cs = P.get(ST.tf).c, b = cs.length - 1; return { say: explainTxt(P, cs, b - N + 1, b) };
  }
  if (tfm && /(switch|change|timeframe|candles?|make it|go to)/.test(t)) {
    const n = +tfm[1], u = tfm[2][0], key = (u === 'm' ? `${n}m` : u === 'h' ? `${n}H` : '1D') as Timeframe; if (!TF[key]) return { say: 'I can do 1, 5, 15 and 30 minutes, 1 or 4 hours, or 1 day.' };
    await step(`Switching ${P.s} to ${key}`, () => { setTrade(P, key); go('trade'); }); return { say: `${P.name} is on ${TFNAME[key]} candles now.` };
  }
  if (/(my bout|start a bout|new bout|call out|challenge)/.test(t)) { await step('Opening your bouts', () => openBouts()); return { say: 'Here are your bouts. Tap New bout to call out friends.' }; }
  if (/(battle|bout|live|room|show)/.test(t)) { await step('Opening Live', () => go('live')); return { say: 'Here are the live shows. Swipe for the next one.' }; }
  if (coin || /(price|how much|show)/.test(t)) { await step(`Opening ${P.s}`, () => { setTrade(P, ST.tf); go('trade'); }); const ch = chgOf(P); return { say: `${P.name} is at ${short(P.price)}, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(2)} percent.` }; }
  return { say: 'I can open a chart, give my forecast, check your trades, tell you who is calling a coin, or set up a trade for you to confirm.' };
}

/**
 * Describe a stretch of candles in a sentence or two: the move from the open of candle `a` to the close of candle
 * `b` (indexes into `cs`, `a` is raised to at least 1), the range, how many closed green, volume against the 80
 * candles before, and Zuby's forecast from the end of the stretch when there is enough history for one.
 */
export function explainTxt(p: Pair, cs: Candle[], a: number, b: number): string {
  a = Math.max(1, a);
  const N = b - a + 1, chg = (cs[b].c / cs[a].o - 1) * 100;
  let hi = -Infinity, lo = Infinity, ups = 0, vs = 0;
  for (let i = a; i <= b; i++) { hi = Math.max(hi, cs[i].h); lo = Math.min(lo, cs[i].l); vs += cs[i].v; if (cs[i].c >= cs[i].o) ups++; }
  let va = 0, vn = 0;
  for (let i = Math.max(0, a - 80); i < a; i++) { va += cs[i].v; vn++; }
  const vr = vn ? (vs / N) / (va / vn) : 1, K = forecast(cs, b);
  return `Over ${N} candles ${p.name} ${chg >= 0 ? 'rose' : 'fell'} ${Math.abs(chg).toFixed(2)}%, inside ${short(lo)} to ${short(hi)}. ${ups} of ${N} closed green and volume ran ${vr.toFixed(1)} times the recent average, so ${vr > 1.3 ? 'there was real participation' : vr < .8 ? 'participation was thin' : 'participation was normal'}.${K ? ` From the end of that range I see ${sgnPct(K.chg)} over the next 24 candles.` : ''}`;
}

/** Nothing to start: the brain is stateless. Present so core/start can treat every module alike. */
export function init(): void {}
