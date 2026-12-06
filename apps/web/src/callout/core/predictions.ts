/**
 * Live: the chat and the predictions.
 * Every show has a chat. Inside it people open yes-or-no questions on the show ("Will @ada finish this round
 * green?"), stake coins, and watch the YES share move on its own little chart. Predictions close at the bell and
 * settle themselves from the show's numbers. Coins only: no money changes hands.
 * (Prototype: markets.js. `MK` is exported as `MARKETS`; the closure variables `OPEN` and `STK` are `CHAT.sh` /
 * `CHAT.dock` and `CHAT.stk`; `paintCards`, `appendMsg`, `tickerPaint` and `chSub` became `emit('chat')`.)
 */
import type {
  Bet, ChatMessage, ChatPost, ChatShow, ChatState, ChatTrader, Market, MarketIdea, MarketInput, MarketSide, Spark,
} from '../types/predictions';
import { BOUT } from './bouts';
import { emit, on } from './bus';
import { WAL } from './coins';
import { clamp, esc, short } from './format';
import { pairOf } from './market';
import { WATCH } from './show';
import { ST } from './state';
import { note } from './thread';
import { every } from './timers';
import { SEAMS } from '../seams';
import { UI, closeSheets, openSheet, toast } from './ui';

/* ------------------------------------------------------------------ what this module reads from other slices */

/** The shows on the Live tab (`WATCH.shows` in core/show), seen through this module's small `ChatShow` shape. */
const showsNow = (): ChatShow[] => ((WATCH as { shows?: unknown }).shows as ChatShow[] | undefined) || [];
/** The show that fills the Live screen right now (`WATCH.cur()`), or null before the shows exist. */
const curShow = (): ChatShow | null => {
  const w = WATCH as { cur?: () => unknown };
  return (w.cur ? (w.cur() as ChatShow | undefined) : undefined) || null;
};
/** True when you are seated in this show's bout (`BOUT.on && BOUT.show === sh`). */
const seatedIn = (sh: ChatShow): boolean => {
  const b = BOUT as { on?: boolean; show?: unknown };
  return !!b.on && b.show === sh;
};

/* ------------------------------------------------------------------ data */

/** One counter for chat lines and predictions, so ids give the order things happened in. */
let mSeq = 0;
/** Every prediction opened in this session, oldest first, on every show. (Prototype: `MK`, `window.MARKETS`.) */
export const MARKETS: Market[] = [];
/** Handles of the simulated viewers who chat and open predictions. */
export const CROWD = ['kemi', 'tunde_fx', 'leo', 'dami', 'zara.btc', 'yuki', 'ola', 'femi', 'marta', 'dex', 'ngozi', 'sami'];
/** The four greys viewers' handles are written in. */
export const CCOL = ['#C9CBD1', '#A2A6B0', '#E1E2DD', '#8F939D'];
/** The colour of a viewer's handle: always the same grey for the same handle. */
export const colOf = (h: string): string => CCOL[[...h].reduce((s, c) => s + c.charCodeAt(0), 0) % CCOL.length];
/** A random item of a list. */
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
/** A number of coins as text: rounded, with thousands separators (`10,000`). */
export const pf = (n: number): string => Math.round(n).toLocaleString('en-US');
/** What the crowd says when nothing in particular is happening. */
export const SAY = ['this is cinema', 'who else is watching from Lagos', 'that wick was nasty', 'hold hold hold', 'paper hands detected', 'the ghost is cooking again', 'sizing up here is wild',
  'tight stop, respect', 'that entry was clean', '10x on a meme coin, brave', 'someone tell him to take profit', 'guardrail is getting close', 'chart looks heavy', 'buyers stepping in',
  'I would have closed there', 'this round is close', 'zuby ghost about to embarrass everyone', 'calm trading, I like it', 'bell cannot come soon enough', 'lol the volatility'];
/** What the crowd answers to each of the show's alerts, by alert tag. */
export const REACT: Record<string, string[]> = {
  'LEAD CHANGE': ['new leader!', 'called it', 'what a flip', 'lead change again 😂'], 'BIG MOVE': ['WOW', 'that candle', 'huge', 'is that real'],
  'TAPPED OUT': ['rip', 'gg', 'the guardrail claims another', 'unlucky'], 'FINAL MINUTE': ['final minute let’s go', 'sweaty palms', 'close it close it'], 'JOINED': ['welcome', 'let’s go', 'good luck'],
};
/** What the crowd answers to a comment of yours. */
export const REPLY = ['facts', 'lol', 'nah', 'agreed', 'say less', '👀'];
/** The show opens up to two predictions a round; anyone can open more. */
export const MAXQ = 2;

/**
 * The open chat: which show it is for, whether it is the dock or the sheet, your stake per tap, and where the
 * pinned predictions are scrolled to. Every change is followed by `emit('chat')`.
 * (Prototype: the closure variables `OPEN` = `{ sh, dock }` and `STK`.)
 */
export const CHAT: ChatState = { sh: null, dock: false, stk: 100, idx: 0, to: null, focus: false, seq: 0 };
/** The three stakes offered in the chat header. */
export const STAKES = [50, 100, 250];
/** Choose how many coins one tap of YES or NO stakes. */
export function setStake(v: number): void {
  CHAT.stk = v;
  emit('chat');
}

/* ------------------------------------------------------------------ per-show chat */

/** This show's chat lines, oldest first (created empty the first time). */
export const chatOf = (sh: ChatShow): ChatMessage[] => sh._chat || (sh._chat = []);
/**
 * Add a line to a show's chat: stamps `id` and `t`, keeps the newest 120 lines, and tells the UI (`chat`).
 * Your own ASKED line also asks the pinned predictions to scroll to the new prediction, when that chat is open.
 */
export function chatPush(sh: ChatShow, m: ChatPost): ChatMessage {
  const C = chatOf(sh), msg = m as ChatMessage;
  msg.id = ++mSeq;
  msg.t = Date.now();
  C.push(msg);
  if (C.length > 120) C.shift();
  if (CHAT.sh === sh && msg.mkt && msg.h === 'you') CHAT.to = msg.mkt;
  emit('chat');
  return msg;
}
/**
 * The show raised an alert (`LEAD CHANGE`, `BIG MOVE`, `TAPPED OUT`, `FINAL MINUTE`, `JOINED`): it goes into the
 * chat as a system line, and four times out of five someone in the crowd reacts 0.7 to 2.2 seconds later.
 */
/** A real room's show (our server's; it carries `cfg.remote`): its chat and predictions open with seam 6 (parked), so no
 *  made-up crowd, line or bet there. His own shows, which run in preview (SEAMS.preview), keep theirs. */
export const realShow = (sh: ChatShow): boolean => SEAMS.live && !!(sh.cfg as { remote?: unknown }).remote;
/** Preview is for looking only (decided 28 Nov 2026): on his demo shows, chatting and predicting say so and do nothing,
 *  so nobody mistakes his made-up crowd for a working chat. True (and the toast shown) when the action must stop. */
export const demoOnly = (sh: ChatShow): boolean => {
  if (!SEAMS.preview || realShow(sh)) return false;
  toast('A preview show: chat and predictions work on real shows');
  return true;
};

export function chatEvent(sh: ChatShow, tag: string, x: string, col?: string): void {
  chatPush(sh, { sys: tag, col, txt: x });
  if (realShow(sh))
    return; /* real shows: the show's line stays (a real fact); no made-up crowd reacts (seam 6 parked) */
  const R = REACT[tag];
  if (R && Math.random() < .8) setTimeout(() => { const h = pick(CROWD); chatPush(sh, { h, txt: pick(R) }); }, 700 + Math.random() * 1500);
}
/**
 * The crowd talks (every 2.6 s): only in shows that are on screen or whose chat is open, less outside the live
 * phase, and sometimes about a trader by name.
 */
export function chatterTick(): void {
  showsNow().forEach((sh) => {
    if (realShow(sh)) return; /* real shows: no made-up crowd (seam 6 parked) */
    const busy = sh.inView || CHAT.sh === sh;
    if (!busy) return;
    const i = sh.info();
    if (i.ph !== 'live' && Math.random() < .6) return;
    if (Math.random() < .42) {
      const al = sh.alive().filter((t) => !t.manual), t = al.length ? pick(al) : null, h = pick(CROWD);
      chatPush(sh, {
        h,
        txt: t && Math.random() < .45
          ? pick([`${sh.nm(t).toLowerCase()} is cooking`, `come on ${sh.nm(t).toLowerCase()}`, `${sh.nm(t).toLowerCase()} needs to close`, `fading ${sh.nm(t).toLowerCase()} here`])
          : pick(SAY),
      });
    }
  });
}
/** You sent a comment: it goes into the chat, and three times out of five someone answers 1.2 to 3 seconds later. */
export function chatSend(sh: ChatShow, text: string): void {
  const v = text.trim();
  if (!v) return;
  /* real shows: the server takes the line and sends it back to everyone in the room (seams.ts ChatSeam); no crowd answers */
  if (realShow(sh)) { if (SEAMS.chat) SEAMS.chat.send(sh, v); return; }
  if (demoOnly(sh)) return;
  chatPush(sh, { h: 'you', txt: v });
  if (Math.random() < .6) setTimeout(() => chatPush(sh, { h: pick(CROWD), txt: pick(REPLY) }), 1200 + Math.random() * 1800);
}
/** The newest line of a show's chat, for the ticker under the stage. Undefined while the chat is empty. */
export const lastLine = (sh: ChatShow): ChatMessage | undefined => chatOf(sh).filter((m) => m.h || m.sys || m.mkt).slice(-1)[0];

/* ------------------------------------------------------------------ predictions */

/** The prediction with this id, or undefined. */
export const marketOf = (id: number): Market | undefined => MARKETS.find((x) => x.id === id);
/** How many predictions are open on a show (the number on the Panta button). */
export const openCount = (sh: ChatShow): number => MARKETS.filter((m) => m.sh === sh && m.status === 'open').length;
/**
 * Open a prediction on a show. The pools start with a house seed of 60 to 140 coins split by the opening share
 * `p0` (kept between 15% and 85%; 50% when not given). Announces it in the chat with an ASKED line.
 */
export function mkMarket(sh: ChatShow, o: MarketInput): Market {
  const m: Market = Object.assign({ id: ++mSeq, sh, round: sh.S.round, status: 'open' as const, yes: 0, no: 0, mine: null, hist: [] as [number, number][], t0: Date.now(), by: null }, o);
  const p0 = clamp(o.p0 == null ? .5 : o.p0, .15, .85), seed = 60 + Math.random() * 80;
  m.yes = seed * p0;
  m.no = seed * (1 - p0);
  m.hist.push([0, p0]);
  MARKETS.push(m);
  chatPush(sh, { mkt: m.id, h: m.by || null });
  return m;
}
/** The YES share of a prediction, 0 to 1: coins on YES divided by all coins in. */
export const prob = (m: Pick<Market, 'yes' | 'no'>): number => m.yes / (m.yes + m.no);
/**
 * The questions a show can ask right now, built from who is on the tape: one "finish green" per named trader, one
 * "beats" per neighbouring pair, one price level on the show's market, and "will anyone tap out". Nothing outside
 * the countdown and the live phase, and never a question that is already open on this show.
 */
export function ideas(sh: ChatShow): MarketIdea[] {
  const al = sh.alive().filter((t) => !t.out), out: MarketIdea[] = [], i = sh.info();
  if (i.ph !== 'live' && i.ph !== 'count') return out;
  const named = al.filter((t) => !t.fr || t.fr.st === 'joined');
  named.forEach((t) => out.push({ kind: 'green', a: t.id, q: `Will ${sh.nm(t)} finish round ${sh.S.round} green?` }));
  for (let k = 0; k + 1 < named.length; k++) out.push({ kind: 'beats', a: named[k].id, b: named[k + 1].id, q: `Will ${sh.nm(named[k])} beat ${sh.nm(named[k + 1])} this round?` });
  const sym = sh.cfg.market || sh.cfg.gp, px = pairOf(sym).price, step = px > 1000 ? 100 : px > 10 ? 1 : px > 1 ? .01 : px > .01 ? .0001 : 1e-7, k = Math.ceil(px / step) * step;
  out.push({ kind: 'price', sym, strike: k, q: `Will ${sym} be above ${short(k)} at the bell?` });
  out.push({ kind: 'tap', q: `Will anyone tap out this round?` });
  return out.filter((x) => !MARKETS.some((m) => m.sh === sh && m.status === 'open' && m.q === x.q));
}
/**
 * Where the crowd thinks a prediction is heading, from the live numbers: the YES chance, 0 to 1.
 * The closer the bell, the more the current numbers count (the curve is up to four times as steep at the bell).
 * Also used to price a question you ask yourself, so it takes an idea that is not a prediction yet.
 */
export function fair(m: MarketIdea & { sh: ChatShow | null }): number {
  const sh = m.sh;
  if (!sh) return .5;
  const i = sh.info(), left = i.ph === 'live' ? i.sec / 120 : 0, sharp = 1 + (1 - left) * 3;
  const sig = (z: number): number => 1 / (1 + Math.exp(-z * sharp));
  if (m.kind === 'green') { const t = sh.T(m.a); if (!t) return .5; if (t.out) return .02; return sig((t.eq - sh.CAP) / 90); }
  if (m.kind === 'beats') { const a = sh.T(m.a), b = sh.T(m.b); if (!a || !b) return .5; if (a.out) return .03; if (b.out) return .97; return sig((a.eq - b.eq) / 110); }
  if (m.kind === 'price') { const pr = pairOf(m.sym as string), p = pr.price; return sig((p / (m.strike as number) - 1) / (pr.vol * 6)); }
  if (m.kind === 'tap') {
    const al = sh.alive();
    if (al.some((t) => t.out)) return .99;
    const worst = Math.max(...al.map((t) => (sh.CAP - t.eq) / sh.CAP * 100));
    return clamp(.08 + worst / 15 * .7 + left * .15, .04, .95);
  }
  return .5;
}
/**
 * A round started on a show: the show itself opens up to two predictions, 1.5 and 6.5 seconds in. One is a
 * "finish green" on a random trader; the other is the price level or a "beats".
 */
export function mktRound(sh: ChatShow): void {
  if (realShow(sh)) return; /* real shows: no predictions until seam 6 (parked) */
  const ix = ideas(sh);
  if (!ix.length) return;
  const g = ix.filter((x) => x.kind === 'green'), pr = ix.find((x) => x.kind === 'price'), bt = ix.filter((x) => x.kind === 'beats');
  const chosen = [g.length ? pick(g) : null, Math.random() < .5 && pr ? pr : bt.length ? pick(bt) : pr].filter((x): x is MarketIdea => !!x).slice(0, MAXQ);
  chosen.forEach((x, k) => setTimeout(() => {
    if (sh.info().ph === 'live' || sh.info().ph === 'count') mkMarket(sh, Object.assign({ by: pick(CROWD) }, x, { p0: .5 }));
  }, 1500 + k * 5000));
}
/** The bell rang on a show: every open prediction on it settles from the show's final numbers. */
export function mktBell(sh: ChatShow): void {
  MARKETS.filter((m) => m.sh === sh && m.status === 'open').forEach((m) => {
    let yes: boolean;
    if (m.kind === 'green') { const t = sh.T(m.a); yes = !!(t && t.final && !t.out && t.final.pl > 0); }
    else if (m.kind === 'beats') { const a = sh.T(m.a), b = sh.T(m.b); yes = !!(a && b && a.final && b.final && !a.out && (b.out || a.final.pl > b.final.pl)); }
    else if (m.kind === 'price') yes = pairOf(m.sym as string).price > (m.strike as number);
    else yes = sh.alive().some((t: ChatTrader) => t.out);
    settle(m, yes);
  });
}
/**
 * Close a prediction with its result. The whole pool goes to the winning side pro rata: your payout is
 * `your stake / winning pool * (yes + no)`, rounded to a whole coin, and 0 when you backed the other side.
 * Posts a SETTLED line in the chat; when you had a stake it also pays you, logs it in the wallet, updates your row
 * in `ST.bets`, shows a toast and leaves a notification.
 */
export function settle(m: Market, yes: boolean): void {
  m.status = yes ? 'yes' : 'no';
  m.hist.push([(Date.now() - m.t0) / 1000, yes ? 1 : 0]);
  const pool = m.yes + m.no, win = yes ? m.yes : m.no;
  if (m.sh) chatPush(m.sh, { sys: 'SETTLED', col: yes ? '#3DDC84' : '#F0445A', txt: `${yes ? 'YES' : 'NO'} · ${m.q.replace(/\?$/, '')}` });
  if (m.mine) {
    const b = m.mine, got = b.side === m.status ? Math.round(b.amt / win * pool) : 0;
    b.paid = got;
    if (!SEAMS.points) ST.pts += got; /* with a server, it pays (seam 6) */
    if (got) WAL.log.unshift({ amt: got, label: `Prediction paid`, kind: 'pool', t: Date.now() });
    const bet = ST.bets.find((x) => x.m === m);
    if (bet) { bet.res = m.status; bet.paid = got; }
    toast(got ? `Your prediction paid ${pf(got)} coins` : `Your ${b.side.toUpperCase()} on “${m.q}” missed`);
    note(got ? `Prediction paid · +${pf(got - b.amt)} coins` : 'Prediction missed', `“${esc(m.q)}” settled <b>${m.status.toUpperCase()}</b>. You staked ${pf(b.amt)} on ${b.side.toUpperCase()}${got ? ` and got back ${pf(got)}` : ''}. Balance: ${pf(ST.pts)} coins.`, got ? 'up' : 'dn');
    emit('bout');
  }
  emit('chat');
}
/**
 * Stake `amt` coins on one side of a prediction. Refused (with a toast) when: you are seated in that show's bout
 * and the question is about the traders; the round is not live; you already backed the other side; or you do not
 * have the coins. Otherwise the coins leave your balance, join the pool, and a row is added to (or updated in)
 * `ST.bets`. Nothing happens on a prediction that has settled.
 */
export function stake(m: Market, side: MarketSide, amt: number): void {
  if (m.status !== 'open') return;
  /* our server's prediction: it prices, takes and settles the trade (lib/callout/predict.ts) */
  if (m.pm) { if (SEAMS.predict) SEAMS.predict.buy(m, side, amt); else toast('Predictions are not connected'); return; }
  if (!m.sh || demoOnly(m.sh)) return;
  if (SEAMS.points) return; /* coins move only on the server (seams.ts): predictions come with seam 6 */
  if (seatedIn(m.sh) && m.kind !== 'price') {
    toast('Nobody can stake on their own bout');
    return;
  }
  if (m.sh.info().ph !== 'live') {
    toast('Predictions close at the bell');
    return;
  }
  if (m.mine && m.mine.side !== side) {
    toast(`You already backed ${m.mine.side.toUpperCase()} here`);
    return;
  }
  if (amt > ST.pts) {
    toast('Not enough coins');
    return;
  }
  ST.pts -= amt;
  WAL.log.unshift({ amt: -amt, label: `Prediction · ${m.q}`, kind: 'pool', t: Date.now() });
  m[side] += amt;
  if (m.mine) m.mine.amt += amt;
  else { m.mine = { side, amt }; ST.bets.unshift({ m, q: m.q, side, show: m.sh.cfg.title, res: null, paid: 0, amt: 0 }); }
  const b = ST.bets.find((x) => x.m === m) as Bet;
  b.amt = m.mine.amt;
  chatPush(m.sh, { h: 'you', txt: `${side.toUpperCase()} · ${pf(amt)} coins on “${m.q}”` });
  emit('chat');
  emit('bout');
}
/**
 * The crowd keeps trading (every 0.7 s): on every open prediction of a live round, a little over half the time
 * someone adds 4 to 30 coins, leaning toward what the numbers say (`fair`), with noise. A point is added to the
 * chart history every 1.2 seconds or so.
 */
export function crowdTick(): void {
  let any = false;
  MARKETS.forEach((m) => {
    if (m.status !== 'open' || !m.sh || m.pm || realShow(m.sh)) return; /* real shows: no made-up bets */
    const ph = m.sh.info().ph;
    if (ph !== 'live') return;
    const f = fair(m), p = prob(m);
    if (Math.random() < .55) { const side: MarketSide = Math.random() < clamp(f + (f - p) * .8, .03, .97) ? 'yes' : 'no', amt = 4 + Math.random() * 26; m[side] += amt; }
    const t = (Date.now() - m.t0) / 1000, h = m.hist;
    if (t - h[h.length - 1][0] >= 1.2) h.push([t, prob(m)]);
    any = true;
  });
  if (any) emit('chat');
}

/* ------------------------------------------------------------------ the card's chart */

/**
 * The chart of the YES share since a prediction opened, as numbers for an SVG `w` by `h` units: time runs left to
 * right over at least 10 seconds, 100% is 4 units from the top and 0% is 4 units from the bottom.
 */
export function spark(m: Pick<Market, 'hist' | 'status'>, w = 300, h = 58): Spark {
  const H = m.hist, T = Math.max(10, H[H.length - 1][0]), x = (t: number): number => t / T * w, y = (p: number): number => 4 + (1 - p) * (h - 8),
    pts = H.map(([t, p]) => `${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' '), last = H[H.length - 1],
    col = m.status === 'open' ? '#F3F3EE' : m.status === 'yes' ? '#3DDC84' : '#F0445A';
  return { w, h, mid: y(.5), pts, area: `0,${h} ${pts} ${x(last[0])},${h}`, cx: x(last[0]), cy: y(last[1]), col };
}

/* ------------------------------------------------------------------ the open chat */

/**
 * The predictions pinned above a chat, in the order of the cards: open ones first (newest first), then the last
 * six that settled (newest first), so the live ones are always where you land. Defaults to the open chat's show.
 */
export function railList(sh: ChatShow | null = CHAT.sh): Market[] {
  if (!sh) return [];
  const all = MARKETS.filter((m) => m.sh === sh), op = all.filter((m) => m.status === 'open').reverse(), st = all.filter((m) => m.status !== 'open').reverse().slice(0, 6);
  return op.concat(st);
}
/** Ask the pinned predictions to scroll to one prediction's card (an ASKED line was tapped). */
export function railTo(id: number): void {
  CHAT.to = id;
  emit('chat');
}
/** Ask the pinned predictions to scroll back to the first card (the newest open prediction). */
export function toMarket(): void {
  CHAT.to = 0;
  emit('chat');
}
/** Point the one open chat at a show, as a fresh panel. (Prototype: the state half of `buildChat`.) */
function buildChat(sh: ChatShow, dock: boolean): void {
  CHAT.sh = sh;
  CHAT.dock = dock;
  CHAT.idx = 0;
  CHAT.to = null;
  CHAT.focus = false;
  CHAT.seq++;
  emit('chat');
}
/**
 * Open a show's chat; with `toMkt`, land on its predictions. One chat at a time: a sheet on the phone, the docked
 * column beside the show on the widest layout (there the dock already shows the current show's chat, so this only
 * scrolls to the predictions or puts the cursor in the comment box).
 */
export function openChat(sh: ChatShow, toMkt?: boolean): void {
  if (UI.dock === 'chat') {
    dockSync();
    if (toMkt) toMarket();
    else { CHAT.focus = true; emit('chat'); }
    return;
  }
  if (!sh) return;   // no show, no chat (typed callers always pass one; the prototype threw here)
  buildChat(sh, false);
  openSheet('shChat');
  if (toMkt) toMarket();
}
/**
 * Keep the docked chat on the show that fills the Live screen: opens it when the dock appears or the show
 * changes, drops it when the dock goes away. Runs on the `dock` and `show` events.
 */
export function dockSync(): void {
  if (UI.dock !== 'chat') {
    if (CHAT.sh && CHAT.dock) { CHAT.sh = null; CHAT.dock = false; emit('chat'); }
    return;
  }
  const sh = curShow();
  if (!sh) return;
  if (CHAT.sh === sh && CHAT.dock) return;
  closeSheets();
  buildChat(sh, true);
}

/* ------------------------------------------------------------------ start */

let started = false;
/**
 * Start-up: an empty list of your predictions (and a 10,000 coin balance if the coins slice has not set one), the
 * crowd's two loops, the dock following the current show, and a little history in every chat with the first
 * predictions on the way.
 */
export function init(): void {
  if (started) return;
  started = true;
  if (ST.pts == null) ST.pts = 10000;
  ST.bets = [];
  every(2600, chatterTick);
  every(700, crowdTick);
  on('dock', dockSync);
  on('show', dockSync);
  /* closing the sheets closes the chat sheet; the docked chat stays */
  on('sheetsWillClose', () => { if (CHAT.sh && !CHAT.dock) { CHAT.sh = null; emit('chat'); } });
  dockSync();
  showsNow()
    .filter((sh) => !realShow(sh))
    .forEach((sh) => {
      /* real shows: no made-up history in the chat */
      for (let k = 0; k < 5; k++) chatOf(sh).push({ id: ++mSeq, t: Date.now(), h: pick(CROWD), txt: pick(SAY) });
      mktRound(sh);
    });
  emit('chat');
}
