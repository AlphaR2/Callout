/**
 * Alerts. Say what to watch for. The words become a rule (`alertParse`). Rules are checked against the store on
 * every market tick and on store events (`alertCheck`). The first time a rule is true it writes an outcome from
 * what the store says at that moment (`alertOut`) and sends it as a notification. One alert fires once.
 * (Prototype: alerts.js.)
 *
 * The parser here is scripted: pattern rules, not a model. It is the seam for the Zuby agent later: hand it the
 * transcript, get back the same rule object (`{ k, pair, ... }`) and nothing else in this file changes.
 *
 * The second half is the alert sheet's session (`ALR`): the transcript, what it was understood as, and the
 * recorder. The sheet component (`trade/AlertSheet`) reads `ALR` and calls the actions; every action ends with
 * `emit('alerts')`.
 */
import type { Alert, AlertBadge, AlertListing, AlertOutcome, AlertParse, AlertRule, AlertSheetState } from '../types/alerts';
import type { ThreadAction } from '../types/core';
import type { Pair, Timeframe } from '../types/market';
import { Recorder } from './audio';
import { emit, on } from './bus';
import { AN, CALLS, dirOf } from './calls';
import { KSTEPS, forecast } from './forecast';
import { esc, fmt, money, sgnPct, sgnUsd, short } from './format';
import { pairOf } from './market';
import { pnl } from './positions';
import { ST } from './state';
import { note } from './thread';
import { liqOf, openTicket } from './ticket';
import { consensus, readCur, readList, readPlay, setTrade } from './trade';
import { SEAMS } from '../seams';
import { WIDE, closeSheets, go, openSheet, toast } from './ui';

/* ------------------------------------------------------------------ words → rule */

/** The words that name each coin, by symbol. The first coin (in this order) found in the text is the one the alert is about. */
export const ALCOIN: Record<string, RegExp> = {
  BTC: /\b(btc|bitcoin)\b/, ETH: /\b(eth|ether|ethereum)\b/, SOL: /\b(sol|solana)\b/, DOGE: /\b(doge|dogecoin)\b/, PEPE: /\bpepe\b/, TON: /\b(ton|toncoin)\b/,
};
/** Words of analysts' names that are too common to identify an analyst on their own ("chart", "watch", ...). */
export const ALSTOP: Set<string> = new Set(['chart', 'watch', 'macro', 'sol', 'you']);

/**
 * The first number in the text, with its unit: `99k` and `99 thousand` are 99,000, `1.2m` and `1.2 million` are
 * 1,200,000, thousands separators and a leading `$` are accepted. Null when the text has no number.
 */
export function alNum(s: string): number | null {
  const m = s.match(/\$?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(k\b|thousand|m\b|million)?/i);
  if (!m) return null;
  let v = parseFloat(m[1].replace(/,/g, ''));
  const u = (m[2] || '').toLowerCase();
  if (u[0] === 'k' || u === 'thousand') v *= 1e3;
  if (u[0] === 'm') v *= 1e6;
  return isFinite(v) ? v : null;
}

/**
 * The analyst named in the (lower-case) text: their key in `AN`, or undefined. The full name matches, and so does
 * any word of it that is longer than two letters and not in `ALSTOP` ("witch", "mira", "sensei", ...). Never `you`.
 */
export const alWho = (t: string): string | undefined => Object.keys(AN).find((k) => {
  if (k === 'you') return false;
  const nm = AN[k].name.toLowerCase();
  return t.includes(nm) || nm.split(' ').some((w) => w.length > 2 && !ALSTOP.has(w) && new RegExp('\\b' + w.replace(/[^a-z0-9]/g, '') + '\\b').test(t));
});

/** A price level as text: whole numbers from 1,000 up in short form ('99,000'), anything else in full ('184.50'). */
export const alPx = (v: number): string => (v >= 1000 && Math.abs(v - Math.round(v)) < 1e-9 ? short(v) : fmt(v));

/** Zuby's forecast for a pair on a timeframe (default 1m): the predicted move over the next 24 candles in percent, or null when there is no read. */
export const alZuby = (p: Pair, tf?: Timeframe): number | null => {
  try {
    const cs = p.get(tf || '1m').c, K = forecast(cs, cs.length - 1);
    return K ? K.chg : null;
  } catch (e) { return null; }
};

type DOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** What each branch of the parser fills in; the rest of the rule (`ok`, `pair`, `tf`, `px0`) is added for it. */
type RuleBody = DOmit<AlertRule, 'ok' | 'pair' | 'tf' | 'px0'> & { pair?: Pair; px0?: number };

/**
 * Words → rule. `raw` is what was said or typed; `pair0` is the pair to assume when the words name no coin
 * (default: the pair on the chart). Returns the rule (`ok: true`), or `{ ok: false, why }` with a sentence that
 * says why not, or null when the text is shorter than three characters.
 *
 * Checked in this order; the first that applies wins:
 * 1. Your position ("my position", "my long", "I'm down", "liquidation"): `liq` (default 5%) or `pnl`.
 * 2. A caller by name: `callClose` on their open call (on the named coin when they have one there).
 * 3. "this call" / "the call" / "that call": `callClose` on the call the read is on.
 * 4. Zuby's read ("zuby", "forecast", "the read"): `zuby`, waiting for the opposite of what it sees now unless a side is named.
 * 5. The callers' lean ("callers", "lean", "consensus", "crowd", ...): `lean`, same idea.
 * 6. A percentage: `move` (above 0, at most 80).
 * 7. A number: `price`. A level far from the price is tried in thousands ("99" near 98,000 is 99,000); it must be
 *    within a fifth and five times the price, and not already reached.
 */
export function alertParse(raw: unknown, pair0: Pair = ST.pair): AlertParse | null {
  const t = ' ' + String(raw || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim() + ' ';
  if (t.trim().length < 3) return null;
  let pair = pair0;
  for (const k in ALCOIN) if (ALCOIN[k].test(t)) { pair = pairOf(k); break; }
  const px = pair.price, who = alWho(t), num = alNum(t.replace(/\b(1m|5m|15m|1h|4h|1d)\b/g, ' ')), pctM = t.match(/(\d+(?:\.\d+)?)\s*(%|percent|per cent)/), pct = pctM ? parseFloat(pctM[1]) : null,
    up = /\b(up|above|over|break|breaks|breaking|broke|cross|crosses|past|reach|reaches|hit|hits|top|tops|higher|pump|pumps|rall|rise|rises|gain|gains|climb|moon|green|profit)/.test(t),
    dn = /\b(down|below|under|drop|drops|fall|falls|dump|dumps|lose|loses|loss|dip|dips|crash|lower|red|underwater|bleed)/.test(t),
    R = (o: RuleBody): AlertRule => Object.assign({ ok: true as const, pair, tf: ST.tf, px0: px }, o) as AlertRule;
  /* your position */
  if (/\bmy (position|trade|long|short|bag|pnl|p&l)\b|\bi'?m (up|down)\b|\bi am (up|down)\b|liquidat/.test(t)) {
    if (/liquidat/.test(t)) return R({ k: 'liq', pct: pct || 5 });
    const usd = !pct && num != null && /\$|dollar|usd|bucks/.test(t) ? num : null, dir = dn && !/\bup\b/.test(t) ? -1 : 1;
    return R({ k: 'pnl', dir, unit: usd != null ? '$' : '%', v: usd != null ? usd : (pct != null ? pct : 0) });
  }
  /* a caller */
  if (who) {
    if (/\b(post|posts|new call|another call|calls again|drops a)/.test(t)) return { ok: false, why: `Callers don’t post new calls in this prototype yet, so there is nothing to watch for there. I can tell you when ${AN[who].name}’s open call closes.` };
    const c = CALLS.find((x) => x.a === who && x.status === 'open' && (x.pair === pair || !Object.keys(ALCOIN).some((k) => ALCOIN[k].test(t)))) || CALLS.find((x) => x.a === who && x.status === 'open');
    if (!c) return { ok: false, why: `${AN[who].name} has no open call right now.` };
    return R({ k: 'callClose', pair: c.pair, call: c, px0: c.pair.price });
  }
  if (/\b(this|the|that) call\b/.test(t)) {
    const c = readCur(pair);
    if (!c || c.status !== 'open' || !CALLS.includes(c)) return { ok: false, why: `There is no open call playing on ${pair.s}.` };
    return R({ k: 'callClose', call: c });
  }
  /* Zuby's read */
  if (/\b(zuby|forecast|the read)\b/.test(t)) {
    const now = alZuby(pair, ST.tf);
    if (now == null) return { ok: false, why: 'Zuby has no read on that market yet.' };
    const want = /\b(bear|bearish|short|down|red)\b/.test(t) ? -1 : /\b(bull|bullish|long|up|green)\b/.test(t) ? 1 : (now >= 0 ? -1 : 1);
    if ((now >= 0 ? 1 : -1) === want) return { ok: false, why: `Zuby already sees ${pair.s} going ${want > 0 ? 'up' : 'down'}.` };
    return R({ k: 'zuby', want });
  }
  /* the callers' lean */
  if (/\b(callers?|lean|consensus|crowd|everyone|analysts?|majority)\b/.test(t)) {
    const C = consensus(pair);
    if (!C) return { ok: false, why: `There are no open calls on ${pair.s} to lean either way.` };
    const now = C.pL >= .5 ? 'long' : 'short', want = /\b(short|bear|bearish)\b/.test(t) ? 'short' : /\b(long|bull|bullish)\b/.test(t) ? 'long' : (now === 'long' ? 'short' : 'long');
    if (now === want) return { ok: false, why: `Callers already lean ${want} on ${pair.s}.` };
    return R({ k: 'lean', want });
  }
  /* a move in percent */
  if (pct != null) {
    if (pct <= 0 || pct > 80) return { ok: false, why: 'That move is out of range. Try something between 0.1% and 80%.' };
    return R({ k: 'move', pct, dir: up && !dn ? 1 : dn && !up ? -1 : 0 });
  }
  /* a price level */
  if (num != null) {
    let v = num;
    if (!(v > px * .2 && v < px * 5) && v * 1000 > px * .5 && v * 1000 < px * 2) v *= 1000;
    if (!(v > px * .2 && v < px * 5)) return { ok: false, why: `${fmt(v)} is a long way from ${pair.s} at ${fmt(px)}. Say a level nearer the price.` };
    const dir = up && !dn ? 1 : dn && !up ? -1 : (v >= px ? 1 : -1);
    if (dir > 0 ? px >= v : px <= v) return { ok: false, why: `${pair.s} is already ${dir > 0 ? 'above' : 'below'} ${alPx(v)}. It is at ${fmt(px)}.` };
    return R({ k: 'price', v, dir });
  }
  return { ok: false, why: 'I couldn’t turn that into something to watch. Try a price, a % move, your position, a caller’s call or Zuby’s read.' };
}

/* ------------------------------------------------------------------ what the rule says, and where things stand now */

/** The rule in a few words, e.g. `BTC above 99,000`, `Your SOL position down 2%`, `Chart Witch’s BTC long closes`. */
export function alertLabel(r: AlertRule): string {
  const s = r.pair.s;
  switch (r.k) {
    case 'price': return `${s} ${r.dir > 0 ? 'above' : 'below'} ${alPx(r.v)}`;
    case 'move': return `${s} ${r.dir > 0 ? 'up' : r.dir < 0 ? 'down' : 'moves'} ${r.pct}%`;
    case 'pnl': return `Your ${s} position ${r.dir > 0 ? 'up' : 'down'}${r.v ? ` ${r.unit === '$' ? money(r.v).replace(/\.00$/, '') : r.v + '%'}` : r.dir > 0 ? ' in profit' : ' in the red'}`;
    case 'liq': return `Your ${s} position within ${r.pct}% of liquidation`;
    case 'callClose': return `${r.call.A.name}’s ${s} ${r.call.side} closes`;
    case 'zuby': return `Zuby turns ${r.want > 0 ? 'bullish' : 'bearish'} on ${s}`;
    case 'lean': return `Callers lean ${r.want} on ${s}`;
  }
  return s;
}

/** Where things stand right now for a rule, as one line: the price and how far the level is, your profit, the lean, ... */
export function alertNow(r: AlertRule): string {
  const p = r.pair, px = p.price;
  switch (r.k) {
    case 'price': return `Now ${fmt(px)} · ${Math.abs(r.v / px - 1) * 100 < .01 ? '<0.01' : (Math.abs(r.v / px - 1) * 100).toFixed(2)}% away`;
    case 'move': return `From ${fmt(r.px0)} · now ${sgnPct((px / r.px0 - 1) * 100)}`;
    case 'pnl': case 'liq': {
      const ps = ST.positions.filter((x) => x.pair === p);
      if (!ps.length) return `No ${p.s} position yet. It starts watching when you open one.`;
      let v = 0, u = 0;
      ps.forEach((x) => { v += pnl(x).v; u += x.usd; });
      return `Now ${sgnUsd(v)} · ${sgnPct(v / u * 100)}`;
    }
    case 'callClose': { const c = r.call, d = dirOf(c.side); return `Take ${short(c.tp)} · stop ${short(c.sl)} · now ${sgnPct((px / c.entry - 1) * 100 * d)}`; }
    case 'zuby': { const z = alZuby(p, r.tf); return z == null ? 'Zuby is reading' : `Zuby sees ${z >= 0 ? '▲' : '▼'}${Math.abs(z).toFixed(2)}% now`; }
    case 'lean': { const C = consensus(p); return C ? `Now ${Math.round(C.pL * 100)}% long across ${C.n} call${C.n > 1 ? 's' : ''}` : 'No open calls now'; }
  }
  return '';
}

/* ------------------------------------------------------------------ the checker */

/**
 * Has it happened? Returns a short fact (`BTC is above 99,000`) when the alert's rule is true right now, otherwise null.
 * - `price`: the price is at or past the level, on the side the rule waits for.
 * - `move`: the move from `rule.px0` is at least `pct` (up only, down only, or either way).
 * - `pnl`: the combined profit of your positions on the pair, in dollars or percent of their margin, is at or past the amount (any profit / any loss when the amount is 0). Never true while you hold no position there.
 * - `liq`: your position nearest to liquidation is within `pct` percent of it.
 * - `callClose`: the call is no longer open.
 * - `zuby`: the forecast points the wanted way by more than 0.005%.
 * - `lean`: the callers lean the wanted side.
 */
export function alertHit(a: Alert): string | null {
  const r = a.rule, p = r.pair, px = p.price;
  switch (r.k) {
    case 'price': return (r.dir > 0 ? px >= r.v : px <= r.v) ? `${p.s} is ${r.dir > 0 ? 'above' : 'below'} ${alPx(r.v)}` : null;
    case 'move': { const m = (px / r.px0 - 1) * 100; return (r.dir > 0 ? m >= r.pct : r.dir < 0 ? m <= -r.pct : Math.abs(m) >= r.pct) ? `${p.s} moved ${sgnPct(m)}` : null; }
    case 'pnl': {
      const ps = ST.positions.filter((x) => x.pair === p);
      if (!ps.length) return null;
      let v = 0, u = 0;
      ps.forEach((x) => { v += pnl(x).v; u += x.usd; });
      const q = r.unit === '$' ? v : v / u * 100;
      return (r.dir > 0 ? q >= Math.max(r.v, 1e-9) : q <= -Math.max(r.v, 1e-9)) ? `Your ${p.s} position is ${sgnUsd(v)}` : null;
    }
    case 'liq': {
      const near = ST.positions.filter((x) => x.pair === p).map((x) => liqOf(x)).filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => x.pct - y.pct)[0];
      return near && near.pct <= r.pct ? `Your ${p.s} position is ${near.pct.toFixed(1)}% from liquidation` : null;
    }
    case 'callClose': return r.call.status !== 'open' ? `${r.call.A.name}’s ${p.s} ${r.call.side} ${r.call.status === 'target' ? 'hit its target' : r.call.status === 'stopped' ? 'was stopped out' : 'was closed early'}` : null;
    case 'zuby': { const z = alZuby(p, r.tf); return z != null && (z >= 0 ? 1 : -1) === r.want && Math.abs(z) > .005 ? `Zuby turned ${r.want > 0 ? 'bullish' : 'bearish'} on ${p.s}` : null; }
    case 'lean': { const C = consensus(p); return C && (C.pL >= .5 ? 'long' : 'short') === r.want ? `Callers now lean ${r.want} on ${p.s}` : null; }
  }
  return null;
}

/**
 * The outcome: written from the store at the moment it happened. Sentences, in order: the fact with how long after
 * you asked and where the price is; how many open calls are long (not for a `lean` alert); what Zuby sees (not for
 * a `zuby` alert); the call's result (a `callClose` alert); your position's profit (not for a `pnl` alert).
 */
export function alertOut(a: Alert, fact: string): AlertOutcome {
  const r = a.rule, p = r.pair, px = p.price, secs = (Date.now() - a.t0) / 1000, mins = Math.round(secs / 60),
    when = secs < 50 ? 'moments' : mins < 2 ? 'a minute' : mins < 90 ? mins + ' minutes' : Math.round(mins / 60) + ' hours', bits: string[] = [];
  bits.push(`${fact}, ${when} after you asked. ${p.s} is at ${fmt(px)}, ${sgnPct((px / a.px0 - 1) * 100)} since then.`);
  const C = consensus(p);
  if (C && r.k !== 'lean') bits.push(`${C.nL} of ${C.n} open call${C.n > 1 ? 's' : ''} ${C.nL === 1 && C.n === 1 ? 'is' : 'are'} long.`);
  const z = alZuby(p, r.tf);
  if (z != null && r.k !== 'zuby') bits.push(`Zuby sees ${z >= 0 ? '▲' : '▼'}${Math.abs(z).toFixed(2)}% over the next ${KSTEPS} candles.`);
  if (r.k === 'callClose' && r.call.result != null) bits.push(`The call closed ${sgnPct(r.call.result)}.`);
  const ps = ST.positions.filter((x) => x.pair === p);
  if (ps.length && r.k !== 'pnl') { let v = 0; ps.forEach((x) => { v += pnl(x).v; }); bits.push(`Your ${p.s} position is ${sgnUsd(v)}.`); }
  return { title: fact, html: `${bits.map(esc).join(' ')}<q>${esc(a.text)}</q>`, plain: bits.join(' ') };
}

/**
 * Fire an alert: mark it `fired`, write its outcome, post it to the thread as a notification (tone `live`) with a
 * "Trade <coin>" button and, when the pair has a call to hear, "Hear the top call", show a toast and try a short
 * vibration. Emits `alerts`.
 */
export function alertFire(a: Alert, fact: string): void {
  a.status = 'fired';
  a.firedAt = Date.now();
  const o = alertOut(a, fact), p = a.rule.pair;
  a.out = o;
  const acts: ThreadAction[] = [{ label: `Trade ${p.s}`, fn: () => { setTrade(p, ST.tf); go('trade'); if (!WIDE()) openTicket({ pair: p, side: 'long' }); } }];
  const top = (readList(p) || [])[0] || null;
  if (top) acts.push({ label: 'Hear the top call', fn: () => { setTrade(p, ST.tf); go('trade'); readPlay(top); } });
  note(o.title, o.html, 'live', acts);
  toast('Alert · ' + o.title);
  try { if (navigator.vibrate) navigator.vibrate([12, 60, 12]); } catch (e) { /* no vibration here */ }
  emit('alerts');
}

/** Check every alert that is still watching and fire the ones that have come true. Runs on `tick`, `callClosed` and `pos`. */
export function alertCheck(): void {
  if (SEAMS.alerts) return; /* the server checks them (seams.ts) */
  for (const a of ST.alerts) {
    if (a.status !== 'on') continue;
    let f: string | null = null;
    try { f = alertHit(a); } catch (e) { /* a rule that cannot be read yet is simply not true yet */ }
    if (f) alertFire(a, f);
  }
}

let ALID = 0;
/** Set an alert: `text` is what you said, `rule` what it was understood as. Puts it at the front of `ST.alerts` and emits `alerts`. */
export function alertAdd(text: string, rule: AlertRule): Alert {
  const a: Alert = { id: ++ALID, text: text.trim(), rule, t0: Date.now(), px0: rule.pair.price, status: 'on' };
  ST.alerts.unshift(a);
  /* the main app's server keeps and checks it (seams.ts); refused, it leaves the list again */
  if (SEAMS.alerts)
    void SEAMS.alerts.add(a, rule).then((ok) => {
      if (!ok) {
        ST.alerts = ST.alerts.filter((x) => x !== a);
        emit('alerts');
      }
    });
  emit('alerts');
  return a;
}

/** The alerts API in one object (the prototype's `window.ALERTS`): parse words, add a rule, list what is set, run the check. */
export const ALERTS: {
  /** Words → rule. Same as `alertParse`. */
  parse: typeof alertParse;
  /** Set an alert. Same as `alertAdd`. */
  add: typeof alertAdd;
  /** Every alert set in this session, newest first (`ST.alerts`). */
  list: () => Alert[];
  /** Check the alerts now. Same as `alertCheck`. */
  check: typeof alertCheck;
} = { parse: alertParse, add: alertAdd, list: () => ST.alerts, check: alertCheck };

/* ------------------------------------------------------------------ the sheet: speak, watch the words land, see what Zuby will watch */

/**
 * A round level just above the pair's price, for the examples: 0.2% up, rounded up to two significant digits.
 * Whole thousands are written with a k ('99k'), anything else in full ('190.00').
 */
export const alNice = (p: Pair): string => {
  const px = p.price, st = Math.pow(10, Math.floor(Math.log10(px)) - 1), v = Math.ceil(px * 1.002 / st) * st;
  return v >= 1000 && v % 1000 === 0 ? v / 1000 + 'k' : fmt(+v.toPrecision(6));
};

/** The alert sheet's session. See `AlertSheetState` for every field. Reset by `openAlert()`. */
export const ALR: AlertSheetState = {
  pair: null, text: '', rule: null, parsed: null, live: false, demo: false, final: '', interim: '', rev: 0,
  st: 'Tap and speak, or type above', ex: [], ph: '', lv: [], seen: 0,
};

/** The recorder of the current session, the id of that session, and the silence watch of the current recording. */
let rec: Recorder | null = null, session = 0, quietIv: ReturnType<typeof setInterval> | undefined;

/** Work out what the current text means: fills `ALR.parsed` and `ALR.rule`. */
function understood(): void {
  const t = ALR.text.trim(), r = t.length > 2 ? alertParse(t, ALR.pair || ST.pair) : null;
  ALR.rule = r && r.ok ? r : null;
  ALR.parsed = r;
}
/** Put words in the transcript box (settled text plus the part still being recognised) and read them. */
function show(f: string, i: string): void {
  ALR.final = f || '';
  ALR.interim = i || '';
  ALR.text = ((f || '') + ' ' + (i || '')).trim();
  ALR.rev++;
  understood();
}

/**
 * Open the alert sheet for the pair on the chart: starts a fresh session (empty transcript, new recorder, four
 * example phrases written for that pair) and marks every fired alert as seen, which clears the `!` on the buttons.
 */
export function openAlert(): void {
  const p = ST.pair, s = ++session;
  clearInterval(quietIv);
  if (rec && rec.on) void rec.stop();
  const ex = [
    `${p.s} above ${alNice(p)}`, `${p.s} moves 1%`,
    ST.positions.some((x) => x.pair === p) ? `My ${p.s} position is down 2%` : `Zuby flips on ${p.s}`,
    (() => { const c = CALLS.find((x) => x.pair === p && x.status === 'open' && x.a !== 'you'); return c ? `${c.A.name}’s call closes` : `Callers flip on ${p.s}`; })(),
  ];
  Object.assign(ALR, {
    pair: p, text: '', rule: null, parsed: null, live: false, demo: false, final: '', interim: '', rev: ALR.rev + 1,
    st: 'Tap and speak, or type above', ex, ph: `“Tell me when ${p.s} breaks ${alNice(p)}”`, lv: [],
  });
  rec = new Recorder(
    (f, i) => { if (s === session && ALR.live) { show(f, i); emit('alerts'); } },
    (v) => { if (s !== session) return; ALR.lv.push(v); emit('alertLevel', v); },
  );
  openSheet('shAlert');
  ALR.seen = ST.alerts.filter((a) => a.status === 'fired').length;
  emit('alerts');
}

/**
 * Start listening. The transcript is cleared and fills in as words are recognised; when there is no microphone the
 * recorder types a demo sentence instead. Listening stops by itself once the words have settled for two seconds
 * (seven checks 300 ms apart with the same text), or when the recorder stops for any other reason.
 */
export function alertStart(): void {
  if (ALR.live || !rec) return;
  const p = ALR.pair || ST.pair, r = rec, s = session;
  let quiet = 0, lastTxt = '';
  ALR.live = true;
  ALR.lv.length = 0;
  show('', '');
  ALR.st = 'Listening';
  void r.start(`Tell me when ${p.name} breaks above ${alNice(p)}`.split(' '));
  clearInterval(quietIv);
  /* stop by itself once the words have settled for two seconds */
  const iv = quietIv = setInterval(() => {
    if (s !== session || !ALR.live || !r.on) { clearInterval(iv); if (s === session && ALR.live) void alertStop(); return; }
    if (ALR.text && ALR.text === lastTxt) { if (++quiet >= 7) void alertStop(); } else { quiet = 0; lastTxt = ALR.text; }
  }, 300);
  emit('alerts');
}

/**
 * Stop listening and keep what was heard: the final transcript goes in the box, where it can be edited, and the
 * line under the button says what to do next. Does nothing when not listening.
 */
export async function alertStop(): Promise<void> {
  if (!ALR.live) return;
  ALR.live = false;
  const s = session, r = rec ? await rec.stop() : null;
  if (s !== session) return;
  if (r) { ALR.demo = r.demo; show(r.text, ''); }
  ALR.st = r && r.demo ? 'Demo transcript: the microphone is blocked in this viewer. Edit the words or type your own.' : ALR.text ? 'Tap the words to fix anything, then set it.' : 'I didn’t catch any words. Type it above.';
  understood();
  emit('alerts');
}

/** The speak button: start listening, or stop when it already is. */
export function alertToggle(): void {
  if (ALR.live) void alertStop(); else alertStart();
}

/** You typed in the transcript box. `t` is the box's text; runs of white space become one space. */
export function alertSetText(t: string): void {
  ALR.text = (t || '').replace(/\s+/g, ' ');
  understood();
  emit('alerts');
}

/** You tapped an example phrase: it becomes the transcript. */
export function alertExample(x: string): void {
  show(x, '');
  ALR.st = 'Tap the words to change them, then set it.';
  emit('alerts');
}

/** "Set alert": turn the understood rule into an alert, say so in a toast and close the sheet. Does nothing when there is no rule. */
export function alertSubmit(): void {
  if (!ALR.rule) return;
  const a = alertAdd(ALR.text, ALR.rule);
  toast('Alert set · ' + alertLabel(a.rule));
  closeSheets();
  emit('alerts');
}

/** Remove an alert by id (the x on a "Watching" row). Emits `alerts` and shows a toast. */
export function alertRemove(id: number | string): void {
  if (SEAMS.alerts) SEAMS.alerts.remove(Number(id));
  ST.alerts = ST.alerts.filter((a) => a.id != id); // loose on purpose: the id may arrive as text from a data attribute, as in the prototype
  emit('alerts');
  toast('Alert removed');
}

/** What the sheet lists: every alert still watching, and the four latest that happened. */
export function alertList(): AlertListing {
  return { on: ST.alerts.filter((a) => a.status === 'on'), done: ST.alerts.filter((a) => a.status === 'fired').slice(0, 4) };
}

/** What the badge on the alert buttons shows: the number watching, or `!` when an alert fired since the sheet was last opened. */
export function alertBadge(): AlertBadge {
  const all = ST.alerts || [], n = all.filter((a) => a.status === 'on').length, fired = all.filter((a) => a.status === 'fired').length, fresh = fired > ALR.seen;
  return { on: n, fired, fresh, hidden: !n && !fresh, text: fresh ? '!' : String(n) };
}

let started = false;
/**
 * Start alerts: an empty list in `ST.alerts`, the checker on `tick`, `callClosed` and `pos`, and the recorder
 * stopped whenever the sheets close. Safe to call more than once; only the first call counts.
 */
export function init(): void {
  if (started) return;
  started = true;
  ST.alerts = [];
  on('tick', alertCheck);
  on('callClosed', alertCheck);
  on('pos', alertCheck);
  on('sheetsWillClose', () => { if (ALR.live) void alertStop(); });
}
