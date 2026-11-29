/**
 * The Live show engine: a live show, not a recording. Traders trade the app's simulated markets; every cue fires from
 * their numbers or from the competition clock, as the run of show says. Nobody presses a button.
 * (Prototype: watch.js, everything that decides *what is happening*. What it looks like is in live/stage/StageRenderer.)
 *
 * There is no DOM in this file. A show is made with `makeShow(cfg)` and advances with `show.step()` on every market
 * tick, on screen or not; a mounted stage also calls `show.tick()` before each frame so the bell and the next round
 * start on time. Where the prototype painted from logic (`ctl()`, `pickHint()`, `buildCells()`), this emits `live`.
 */
import type { Side } from '../types/core';
import type { Timeframe } from '../types/market';
import type {
  RemoteSeat,
  SeatPosition,
  SeatSpec,
  Show,
  ShowConfig,
  ShowInfo,
  ShowState,
  Trader,
  WatchRegistry,
} from '../types/show';
import { BOUT, boutAcct, boutBell, boutEnd, boutOut, boutRound } from './bouts';
import { emit, on } from './bus';
import { initials } from './calls';
import { EB, edgeRoundTxt } from './edge';
import { forecast } from './forecast';
import { esc } from './format';
import { pairOf, tfVol } from './market';
import { chatEvent, mktBell, mktRound } from './predictions';
import { roomEnd } from './room';
import { ST } from './state';
import { note } from './thread';
import { openTicket } from './ticket';
import { every } from './timers';
import { SEAMS } from '../seams';
import { go, toast, UI } from './ui';

/** Drawdown guardrail, % of the round account (kit open question: 15 vs 25; Overlay Sequencing uses 15). */
export const GUARD = 15;
/** Seconds of trading per round on a public show (prototype length; the kit compresses a 5-minute round). */
export const ROUND = 120;
/** Rounds per bout unless the show says otherwise. */
export const ROUNDS0 = 3;
/** Shortest time a seat stays on screen before an unforced cut, seconds. */
export const MIN_AIR = 5;
/** A P&L jump of this many dollars within six seconds is a BIG MOVE. */
export const BIG = 350;
/** The account every seat starts each round with, dollars. */
export const CAP = 10000;
/** Round-relative second at which trading opens (after the 3 · 2 · 1 · TRADE count). */
export const T_LIVE = 5;
/** Round-relative second of the bell, for a 120 s round. */
export const T_BELL = T_LIVE + ROUND;
/** Round-relative second at which the aftermath starts, for a 120 s round. */
export const AFT = T_BELL + 9.4;
/** Round-relative second at which the round is over, for a 120 s round. */
export const AFT_END = AFT + 18.4;

// --- easing and envelopes (design-system curves, as in the kit) ---
/** A CSS cubic-bezier(x1, y1, x2, y2) timing function as a plain function of 0..1. */
export const bez = (x1: number, y1: number, x2: number, y2: number) => (x: number): number => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i++) {
    t = (lo + hi) / 2;
    const cx = 3 * t * (1 - t) * (1 - t) * x1 + 3 * t * t * (1 - t) * x2 + t * t * t;
    if (cx < x) lo = t; else hi = t;
  }
  return 3 * t * (1 - t) * (1 - t) * y1 + 3 * t * t * (1 - t) * y2 + t * t * t;
};
/** Ease in (things arriving). */
export const EIN = bez(.16, 1, .3, 1);
/** Ease out (things leaving). */
export const EOUT = bez(.7, 0, .84, 0);
/** Overshoot and settle (countdown digits, the OUT stamp). */
export const EPUNCH = bez(.34, 1.56, .64, 1);
/** Standard move (the wipe). */
export const ESTD = bez(.2, 0, 0, 1);
/** Clamp `v` between `a` and `b` (default 0..1). */
export const cl = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
/** Progress 0..1 of time `t` through a stretch that starts at `a` and lasts `d`. */
export const Pr = (t: number, a: number, d: number): number => cl((t - a) / d);
/** Linear blend from `a` to `b`. */
export const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;
/** On-screen envelope of a cue window `[a, b]`: eases in over `din`, holds at 1, eases out over `dout` after `b`. 0 when `a` is null. */
export const envl = (t: number, a: number | null | undefined, b: number | null | undefined, din = .42, dout = .24): number => {
  if (a == null || b == null || t < a || t > b + dout) return 0;
  if (t < a + din) return EIN(Pr(t, a, din));
  if (t <= b) return 1;
  return 1 - EOUT(Pr(t, b, dout));
};

// --- money ---
/** Whole dollars without a sign: 1234.5 → '$1,235'. */
export const W$ = (v: number): string => '$' + Math.round(Math.abs(v)).toLocaleString('en-US');
/** Signed whole dollars for notes: '+$120', '−$45', and '$0' under a dollar. */
export const N$ = (v: number): string => (Math.abs(v) < 1 ? '$0' : (v > 0 ? '+' : '−') + W$(v));
/** Signed whole dollars for the broadcast: '+$120', '−$45', and '—' under a dollar. */
export const sgn$ = (d: number): string => (Math.abs(d) < 1 ? '—' : (d > 0 ? '+' : '−') + W$(d));
/** A position size in short: '$142.5K', '$1.20M'. */
export const K$ = (v: number): string => (v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : '$' + (v / 1e3).toFixed(1) + 'K');
/** An Edge value as printed: '+42', '−7', '0', and '—' for none. */
export const EF = (v: number | null | undefined): string => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v));

/** The broadcast palette. */
export const COL = { volt: '#D7F04A', signal: '#F3F3EE', long: '#3DDC84', short: '#F0445A', amber: '#D7F04A', violet: '#8E7CF8', paper: '#F3F3EE', ink300: '#A2A6B0' } as const;
/** Identity colours for lines and rings, by seat; volt is reserved for you. */
export const SEATC = ['#F3F3EE', '#B9BCC4', '#8E929C', '#D8D9D3'];

const P = (id: string, pair: string, lev: number, x: Partial<SeatSpec> = {}): SeatSpec => ({ id, name: id.toUpperCase(), ini: id.slice(0, 2).toUpperCase(), pair, lev, ...x });
/** The four public shows. */
export const SHOWS: ShowConfig[] = [
  {
    key: 'bout', title: 'The Bout', host: { h: '@amdonatusprince', ini: 'AD' }, gp: 'BTC', watch: 1280, off: .2, first: ['zuby', 'alphar', 'ralandrew', 'chen'],
    pool: [P('zuby', 'BTC', 14, { cam: 'zubyCam', face: 'zubyFace' }), P('alphar', 'SOL', 10), P('ralandrew', 'ETH', 6), P('chen', 'PEPE', 24), P('bigdaddy', 'SOL', 15, { still: 'bigdaddy' }), P('kemi', 'DOGE', 16), P('gus', 'TON', 20), P('eli', 'ETH', 9)],
  },
  {
    key: 'meme', title: 'Meme Hour', host: { h: '@nkemtrades', ini: 'NK' }, gp: 'DOGE', watch: 860, off: 46, r0: 2,
    pool: [P('chen', 'PEPE', 24), P('kemi', 'DOGE', 16), P('ngozi', 'PEPE', 20), P('toby', 'DOGE', 25), P('yuki', 'SOL', 12), P('dex', 'PEPE', 30)],
  },
  {
    key: 'majors', title: 'Majors Only', host: { h: '@tayoreads', ini: 'TA' }, gp: 'BTC', watch: 2140, off: 83,
    pool: [P('ralandrew', 'ETH', 6), P('eli', 'ETH', 9), P('marta', 'BTC', 8), P('ola', 'ETH', 7), P('sami', 'BTC', 12), P('jun', 'BTC', 5)],
  },
  {
    key: 'rookie', title: 'Rookie Night', host: { h: '@amdonatusprince', ini: 'AD' }, gp: 'SOL', watch: 410, off: 113, r0: 3,
    pool: [P('ada', 'SOL', 8), P('femi', 'TON', 12), P('lena', 'DOGE', 10), P('rio', 'BTC', 6), P('kofi', 'ETH', 9), P('mei', 'TON', 15)],
  },
];

let clock: (() => number) | null = null;
/** The show clock, in seconds. Unix time unless `setShowClock` replaced it. */
export const now = (): number => (clock ? clock() : Date.now() / 1000);
/** Replace the show clock (tests drive rounds with it). Pass null to go back to real time. */
export function setShowClock(fn: (() => number) | null): void { clock = fn; }

/** Phone layout: the chart on top, the traders under it (lo2). Always true. */
export function liveLo(): boolean { return true; }

/** What core/bouts hands back for your seat (`boutAcct()`). */
interface BoutAccount { eq: number; open: number; pair: string; pos: SeatPosition | null }
/** The Edge module's result for your last bout round (`EB.last`). */
interface EdgeRoundResult { ok: boolean; edge: number }

/* True once the predictions module can be told about new rounds. In the prototype watch.js loaded before markets.js,
   so the four public shows were built without opening markets; markets.js then opened them itself. */
let marketsReady = false;

/**
 * Make a show and start its first bout. A show can set its own round length (solo sessions do); everything that
 * hangs off it is worked out again here.
 */
export function makeShow(cfg: ShowConfig): Show {
  const ROUND = cfg.roundLen || 120, T_BELL = T_LIVE + ROUND, AFT = T_BELL + 9.4, AFT_END = AFT + 18.4, FM = Math.min(60, ROUND * .4), SOLO = !!cfg.solo,
    RMIN = ROUND >= 60 ? `${Math.round(ROUND / 60)}-MIN` : `${ROUND}-SEC`;
  // --- show state --- (cues and ghost are set by the first newRound(), before makeShow returns)
  const S = {
    bout: 0,
    round: 0,
    t0: 0,
    lineup: [],
    queue: null,
    backed: null,
    picking: false,
    watch: cfg.watch,
    champ: null,
  } as unknown as ShowState;
  const POOL = cfg.pool,
    ROUNDS = cfg.rounds || ROUNDS0;
  /* a real room behind the show (seams.ts): its seats, clock and ranks are the server's; nothing below simulates them */
  const R = cfg.remote || null;
  const seatOf = (id: string): RemoteSeat | undefined => (R ? R.seats().find((x) => x.id === id) : undefined);
  let inView = false,
    FULL = false;
  /** you are seated here and your Trade screen is the broadcast */
  const mineNow = (): boolean => !!BOUT && !!BOUT.on && BOUT.show === api;
  const FP = ['SOL', 'ETH', 'DOGE', 'BTC', 'TON'];
  const frSpec = (x: NonNullable<SeatSpec['fr']>, i: number): SeatSpec => ({ id: 'f_' + x.f.h, name: x.f.n.toUpperCase(), ini: initials(x.f.n), pair: cfg.market || FP[i % FP.length], lev: 10, fr: x });
  const YOU = (): SeatSpec => ({ id: 'you', name: 'YOU', ini: 'YU', you: true, manual: true, pair: cfg.market || ST.pair.s, lev: 10 });
  /* a seat before its first round: initT() fills in the rest */
  function mkTrader(p: SeatSpec, seat: number): Trader {
    return {
      ...p,
      pair: pairOf(p.pair) ? p.pair : cfg.gp,
      /* preview on our markets (SEAMS.preview): a market we do not list, the show's own */ seat: 'C-0' + (seat + 1),
      col: p.you ? COL.volt : SEATC[seat % 4],
      boutScore: [],
      out: false,
    } as unknown as Trader;
  }
  function privMembers(): SeatSpec[] {
    return [YOU()].concat((cfg.room ? cfg.room.friends : []).slice(0, 3).map(frSpec));
  }
  function newBout(): void {
    S.bout++;
    S.round = 0;
    if (R) {
      S.lineup = R.seats().map((p, i) => {
        const t = mkTrader(
          {
            id: p.id,
            name: p.name.toUpperCase(),
            ini: p.ini,
            pair: p.top ? p.top.sym : cfg.gp,
            lev: p.top ? p.top.lev : 1,
            ...(p.face ? { face: p.face, cam: p.face } : {}),
            ...(p.you ? { you: true } : {}),
          },
          i,
        ); /* camera off: the profile photo (decided 26 Nov) */
        t.seat = p.id;
        return t;
      });
      S.backed = null;
      newRound();
      return;
    }
    if (cfg.priv) {
      S.lineup = privMembers().map((p, i) => mkTrader(p, i));
      S.backed = null;
      newRound();
      return;
    }
    const keep = S.champ ? S.lineup.find((t) => t.id === S.champ && !t.you) : undefined;
    let pick = POOL.filter((p) => !keep || p.id !== keep.id).sort(() => Math.random() - .5);
    if (S.bout === 1 && cfg.first) pick = cfg.first.map((id) => POOL.find((p) => p.id === id) as SeatSpec);
    const L: SeatSpec[] = [];
    if (keep) L.push({ ...(POOL.find((p) => p.id === keep.id) as SeatSpec) });
    if (S.queue) L.push(YOU());
    while (L.length < 4) L.push(pick.shift() as SeatSpec);
    S.lineup = L.map((p, i) => mkTrader(p, i)); S.queue = null; S.backed = null; newRound();
  }
  function newRound(): void {
    S.round++;
    S.t0 = R ? (R.liveAt() ?? now()) - T_LIVE : now();
    S.cues = {
      cuts: [[0, null]],
      alerts: [],
      race: null,
      spot: null,
      cta: null,
      fm: false,
      lead: null,
      rk: { prev: [], cur: [], at: -9 },
      lastCut: -9,
      stand: null,
      win: null,
      iv: [],
      next: null,
      bellDone: false,
      raceDone: false,
      copyDone: false,
      lastAlertEnd: 0,
    };
    const al = S.lineup.filter((t) => !t.out);
    const opens = al.map(() => T_LIVE + 1.5 + Math.random() * 20).sort((a, b) => a - b);
    al.forEach((t, i) => initT(t, R ? Infinity : opens[i] + i * 0.6)); /* a real seat trades for itself */
    S.lineup
      .filter((t) => t.out)
      .forEach((t) => {
        t.gone = true;
      });
    const ord = al.map((t) => t.id);
    S.cues.rk = { prev: ord, cur: ord, at: -9 };
    S.cues.cuts = [[0, al[0].id]];
    // the Zuby ghost: Zuby's own research call on the show's market at the bell, 10×, never trades again
    const bt = pairOf(cfg.gp),
      K = forecast(bt.get('1m').c, bt.get('1m').c.length - 1);
    S.ghost = {
      side: K && K.chg < 0 ? 'short' : 'long',
      pair: cfg.gp,
      entry: null,
      eq: CAP,
      peak: CAP,
      dd: 0,
      ...(R ? { off: true } : {}),
    }; /* a real room: hidden until the server's ghost arrives (seam 7) */
    heroSet(al[0].id, true);
    // you are seated: your Trade screen goes on air with a fresh round account
    if (al.some((t) => t.manual || (R && t.you))) boutRound(api); /* a real room: your seat */
    if (marketsReady) mktRound(api);
  }
  const alive = (): Trader[] => S.lineup.filter((t) => !t.gone);
  const waitTxt = (t: Trader): string => `<span class="to">CALLED OUT · ${t.fr ? t.fr.st.toUpperCase() : ''}</span>`;
  function initT(t: Trader, open: number, h0: number = T_LIVE): void {
    const waiting = !!t.fr && t.fr.st !== 'joined';
    Object.assign(t, { eq: CAP, peak: CAP, dd: 0, real: 0, pos: null, done: false, hist: [[h0, 0]], frozen: false, _open: 0, act: waiting ? waitTxt(t) : '<span class="to">READY · $10,000 ACCOUNT</span>', actT: -9, lastBig: -99, talk: [], leadSince: null, best: null });
    t.plan = { open: t.manual || waiting ? Infinity : t.you ? T_LIVE + .5 : open, close: !t.you && !t.fr && Math.random() < .5 ? T_LIVE + 55 + Math.random() * (ROUND - 65) : null };
  }
  const T = (id: string | null | undefined): Trader | undefined => S.lineup.find((t) => t.id === id);
  const RT = (): number => now() - S.t0;
  // --- money ---
  function openPnl(t: Trader): number {
    if (t.manual) return t.frozen ? 0 : (t._open || 0);
    if (!t.pos || t.pos.closed) return 0;
    const px = pairOf(t.pos.pair).price, d = t.pos.side === 'long' ? 1 : -1;
    return t.pos.notional * d * (px / t.pos.entry - 1);
  }
  /* Your numbers are not simulated: they are read from the bout account you trade on the Trade tab. */
  function mark(t: Trader): void {
    const x = R ? seatOf(t.id) : undefined;
    if (R) {
      if (x) {
        if (x.face && t.face !== x.face) {
          t.face = x.face;
          t.cam = x.face;
        } /* the photo arrives once it is known to exist */
        t.real = x.net;
        t.eq = CAP + x.net + x.open;
        if (x.top) {
          if (
            !t.pos ||
            t.pos.closed ||
            t.pos.pair !== x.top.sym ||
            t.pos.side !== x.top.side ||
            t.pos.entry !== x.top.entry
          )
            t.pos = {
              pair: x.top.sym,
              side: x.top.side,
              lev: x.top.lev,
              notional: x.top.notional,
              entry: x.top.entry,
              t: x.top.at / 1000 - S.t0,
            };
          t.pair = x.top.sym;
        } else if (t.pos && !t.pos.closed) {
          t.pos.closed = RT();
          t.pos.exit = pairOf(t.pos.pair).price;
        }
      }
      t.peak = Math.max(t.peak, t.eq);
      t.dd = Math.max(t.dd, ((t.peak - t.eq) / CAP) * 100);
      return;
    }
    if (t.manual) {
      if (!t.frozen) {
        const a = (mineNow() ? boutAcct() : null) as BoutAccount | null;
        if (a) { t.eq = a.eq; t._open = a.open; t.pair = a.pair; if (a.pos) t.pos = a.pos; else if (t.pos && !t.pos.closed) t.pos.closed = RT(); }
      }
    } else t.eq = CAP + t.real + openPnl(t);
    t.peak = Math.max(t.peak, t.eq); t.dd = Math.max(t.dd, (t.peak - t.eq) / CAP * 100);
  }
  /* a seat is ranked on Edge: 50 × profit ÷ (position size × the market's typical move for the time held), within ±100.
     A seat counts with a position of 10,000 or more held for 30% of the round. A loss always counts. */
  function seatEdge(t: Trader, rt: number): { e: number | null; ok: boolean } {
    if (R) {
      const x = seatOf(t.id);
      return x ? { e: x.edge, ok: x.edgeOk || t.out } : { e: null, ok: false };
    }
    const p = t.pos;
    if (!p || !p.notional) return { e: null, ok: false };
    const held = Math.max(5, ((p.closed || rt) - (p.t || T_LIVE))) * 1000, pl = t.eq - CAP,
      e = Math.round(cl(50 * pl / (p.notional * tfVol(pairOf(p.pair), held)), -100, 100)), ok = t.out || p.notional >= 10000 && (e < 0 || held >= .3 * ROUND * 1000);
    return { e, ok };
  }
  function finalEdge(t: Trader, rt: number): { e: number | null; ok: boolean } {
    if (R) return seatEdge(t, rt);
    const last = (EB ? EB.last : null) as EdgeRoundResult | null | undefined;
    if (t.manual && mineNow() && last) return last.ok ? { e: last.edge, ok: true } : { e: null, ok: false };
    return seatEdge(t, rt);
  }
  const seatKey = (t: Trader): number => (t.out ? -1e4 + (t.final && t.final.sc || 0) : t.final && t.final.ok ? (t.final.sc as number) : -500);
  const boutKey = (t: Trader): number => { const v = t.boutScore.filter((x): x is number => x != null); return t.out ? -1e4 : v.length ? v.reduce((s, x) => s + x, 0) / v.length : -500; };
  function rankNow(): string[] {
    if (R) {
      const ids = R.seats().map((x) => x.id),
        al = alive();
      return ids.filter((id) => al.some((t) => t.id === id && !t.out)).concat(al.filter((t) => t.out).map((t) => t.id));
    }
    const rt = RT(),
      k = (t: Trader): number => {
        const x = seatEdge(t, rt);
        return x.e == null ? -500 : x.e;
      };
    return alive()
      .filter((t) => !t.out)
      .sort((a, b) => k(b) - k(a))
      .map((t) => t.id)
      .concat(
        alive()
          .filter((t) => t.out)
          .map((t) => t.id),
      );
  }
  // --- cues ---
  function heroSet(id: string, force?: boolean): void { if (api.stage) api.stage.heroSet(id, force); }
  function cut(id: string, rt: number, force?: boolean): boolean {
    const c = S.cues;
    if (!force && rt - c.lastCut < MIN_AIR) return false;
    const cur = c.cuts[c.cuts.length - 1][1];
    if (cur === id) return false;
    c.cuts.push([rt, id]); c.lastCut = rt; heroSet(id); return true;
  }
  function alert(tag: string, col: string, x: string, rt: number): void {
    const c = S.cues, t = Math.max(rt, c.lastAlertEnd + .3);
    chatEvent(api, tag, x, col);
    if (t - rt > 4) return;
    c.alerts.push({ t, e: t + 2.2, tag, c: col, x }); c.lastAlertEnd = t + 2.2 + .24;
  }
  function say(t: Trader, rt: number, d = 2): void { t.talk.push([rt, rt + d]); }
  const owner = (rt: number): { o: string | null; ct: number } => { let o = S.cues.cuts[0][1], ct = 0; for (const c of S.cues.cuts) if (c[0] <= rt) { o = c[1]; ct = c[0]; } return { o, ct }; };
  const nm = (t: Trader): string => (t.you ? 'YOU' : '@' + t.name);
  function act(t: Trader, html: string, rt: number): void {
    t.act = html;
    t.actT = rt;
    say(t, rt, 2.2);
  }
  const noteS = (a: string, b: string, c?: string): void => {
    note(a, b + (cfg.key === 'bout' ? '' : ` · ${esc(cfg.title)}`), c);
  };
  function step(): void {
    /* a real room: the next round starts when the server rings it, and the room says how many are watching */
    if (R) {
      S.watch = R.watching();
      if (R.round() > S.round && R.liveAt() != null) {
        S.lineup.forEach((t) => {
          if (t.out) t.gone = true;
        });
        newRound();
      } else if (R.round() === S.round && R.liveAt() != null) {
        S.t0 = (R.liveAt() as number) - T_LIVE; /* the server's clock leads: a held round stops, a resumed one goes on */
      }
    }
    const rt = RT(),
      c = S.cues;
    if (rt < 0) return;
    if (R && rt >= AFT_END)
      return; /* between rounds: the server decides when the next starts, or that the bout is over */
    if (rt >= AFT_END) {
      const left = alive().filter((t) => !t.out), over = S.round >= ROUNDS || left.length < (SOLO ? 1 : 2);
      if (over && cfg.priv) { if (!S.doneSent) { S.doneSent = true; setTimeout(() => { if (cfg.onDone) cfg.onDone(); }, 0); } return; }
      if (over) newBout(); else { S.lineup.forEach((t) => { if (t.out) t.gone = true; }); newRound(); }
      return;
    }
    if (mineNow()) { const y = S.lineup.find((t) => t.manual && !t.frozen); if (y && !cfg.market) y.pair = ST.pair.s; }
    const live = rt >= T_LIVE && rt < T_BELL;
    if (live) {
      const g = S.ghost;
      /* a real room: the ghost is the server's (its side from the server's forecast, its entry the price it took) */
      if (R && g.off && SEAMS.zuby && R.ghost) {
        const sg = R.ghost();
        if (sg && pairOf(sg.sym))
          Object.assign(g, { side: sg.side, pair: sg.sym, entry: sg.entry, eq: CAP, peak: CAP, dd: 0, off: false });
      }
      if (g.entry == null) {
        g.entry = pairOf(g.pair).price;
      }
      S.lineup.forEach((t) => {
        if (t.gone || t.out) return;
        if (R) {
          /* a real seat: its trades are the server's; a new one is announced and cut to, a close says what it made */
          const was = t.pos && !t.pos.closed ? t.pos : null,
            real0 = t.real;
          mark(t);
          const now0 = t.pos && !t.pos.closed ? t.pos : null;
          if (now0 && now0 !== was) {
            act(
              t,
              `<b>${now0.side.toUpperCase()}</b> ${esc(now0.pair)} <b>${K$(now0.notional)}</b> <span class="to">· ${now0.lev}× · ${W$(now0.notional / now0.lev)} margin</span>`,
              rt,
            );
            cut(t.id, rt);
          } else if (was && !now0) {
            const pl = t.real - real0;
            act(
              t,
              `<b>CLOSES</b> ${esc(was.pair)} <span class="to">·</span> <b style="color:${pl >= 0 ? COL.long : COL.short}">${sgn$(pl)}</b>`,
              rt,
            );
          }
          const x = seatOf(t.id);
          if (x && x.out && !t.out) {
            t.out = true;
            t.outAt = rt;
            t.frozen = true;
            act(
              t,
              `<b style="color:${COL.short}">TAPPED OUT</b> <span class="to">·</span> ${sgn$(t.eq - CAP)} <span class="to">· drawdown guardrail</span>`,
              rt,
            );
            cut(t.id, rt, true);
            alert(
              'TAPPED OUT',
              COL.short,
              `${nm(t)} IS OUT${t.pos ? ` · THE ${t.pos.pair} ${t.pos.side.toUpperCase()} RAN` : ''}`,
              rt,
            );
          }
        }
        if (!R && !t.pos && !t.done && rt >= t.plan.open) {
          const p = pairOf(t.pair),
            cs = p.get('1m').c,
            n = cs.length,
            mom = cs[n - 1].c - cs[Math.max(0, n - 8)].o;
          const side: Side = t.you
            ? (t.side as Side)
            : t.fr && t.fr.side
              ? t.fr.side
              : Math.random() < 0.65
                ? mom >= 0
                  ? 'long'
                  : 'short'
                : mom >= 0
                  ? 'short'
                  : 'long';
          const lev = t.you ? 10 : Math.max(2, Math.round(t.lev * (0.85 + Math.random() * 0.3)));
          const notional = Math.round((CAP * lev * (t.you ? 1 : 0.7 + Math.random() * 0.25)) / 500) * 500;
          t.pos = { pair: t.pair, side, lev, notional, entry: p.price, t: rt };
          act(
            t,
            `<b>${side.toUpperCase()}</b> ${esc(t.pair)} <b>${K$(notional)}</b> <span class="to">· ${lev}× · ${W$(notional / lev)} margin</span>`,
            rt,
          );
          cut(t.id, rt);
        }
        if (!R && t.pos && !t.pos.closed && t.plan.close && rt >= t.plan.close) {
          const pl = openPnl(t);
          t.real += pl;
          t.pos.closed = rt;
          t.pos.exit = pairOf(t.pair).price;
          t.done = true;
          t.best = t.pos;
          act(
            t,
            `<b>CLOSES</b> ${esc(t.pair)} <span class="to">·</span> <b style="color:${pl >= 0 ? COL.long : COL.short}">${sgn$(pl)}</b>`,
            rt,
          );
        }
        if (!R) mark(t);
        if (!R && t.pos && !t.pos.closed && ((CAP - t.eq) / CAP) * 100 >= GUARD && !t.out) {
          if (t.manual) {
            t.out = true;
            t.outAt = rt;
            t.eq = boutOut(api);
            t.frozen = true;
            t.pos.closed = rt;
            mark(t);
          } else {
            const pl = openPnl(t);
            t.real += pl;
            t.pos.closed = rt;
            t.pos.exit = pairOf(t.pair).price;
            t.out = true;
            t.outAt = rt;
            mark(t);
          }
          act(
            t,
            `<b style="color:${COL.short}">TAPPED OUT</b> <span class="to">·</span> ${sgn$(t.eq - CAP)} <span class="to">· drawdown guardrail</span>`,
            rt,
          );
          cut(t.id, rt, true);
          alert('TAPPED OUT', COL.short, `${nm(t)} IS OUT · THE ${t.pair} ${t.pos.side.toUpperCase()} RAN`, rt);
          if (t.you)
            noteS(
              'You tapped out',
              `The guardrail closed your ${t.pair} ${t.pos.side} at ${sgn$(t.eq - CAP)}. You can join the next bout.`,
              'dn',
            );
        }
        const h = t.hist;
        if (rt - h[h.length - 1][0] >= .5) h.push([rt, t.eq - CAP]);
        // big move: P&L jump over six seconds
        const back = h.find((x) => x[0] >= rt - 6);
        if (back && Math.abs((t.eq - CAP) - back[1]) >= BIG && rt - t.lastBig > 14 && !t.out) {
          t.lastBig = rt; const up = (t.eq - CAP) > back[1];
          cut(t.id, rt, rt - c.lastCut > 2.5);
          alert('BIG MOVE', up ? COL.long : COL.short, `${nm(t)} ${sgn$((t.eq - CAP) - back[1])} ON THE ${t.pair} ${t.pos ? t.pos.side.toUpperCase() : ''}`, rt);
        }
        if (!R && Math.random() < 0.004)
          say(t, rt, 1.4 + Math.random() * 1.6); /* a real seat speaks when its microphone does */
      });
      // ghost
      if (!g.off) {
        const gp = pairOf(g.pair).price;
        g.eq = CAP + CAP * 10 * (g.side === 'long' ? 1 : -1) * (gp / (g.entry as number) - 1);
        g.peak = Math.max(g.peak, g.eq);
        g.dd = Math.max(g.dd, ((g.peak - g.eq) / CAP) * 100);
      }
      // lead change, where the equity lines cross
      const r = rankNow();
      if (r[0] !== c.rk.cur[0] && rt > T_LIVE + 4 && rt - c.rk.at > 1.5) {
        const a = T(r[0]) as Trader, b = T(c.rk.cur[0]);
        if (!b || b.out || (seatEdge(a, rt).e || 0) - (seatEdge(b, rt).e || 0) > 3) {
          c.rk = { prev: c.rk.cur, cur: r, at: rt };
          if (rt - (c.lastLead || -99) >= 12 && a.pos) { c.lastLead = rt; alert('LEAD CHANGE', COL.volt, `${nm(a)} TAKES #1${b ? ' FROM ' + nm(b) : ''}`, rt); }
          if (!c.raceDone && T_BELL - rt > 22) { c.raceDone = true; c.race = [rt + 2.8, rt + 7]; c.spot = [rt + 7.4, rt + 10]; }
        }
      } else if (r.join() !== c.rk.cur.join() && rt - c.rk.at > 1.5) c.rk = { prev: c.rk.cur, cur: r, at: rt };
      const lead = T(c.rk.cur[0]);
      if (lead) { if (lead.leadSince == null || lead !== c.lead) { c.lead = lead; lead.leadSince = rt; } }
      // copy moment: the leader holds #1 with an open position
      if (!c.copyDone && lead && lead.pos && !lead.pos.closed && !lead.you && rt - (lead.leadSince as number) >= 6 && T_BELL - rt > 14 && (!c.spot || rt > c.spot[1] + .5)) { c.copyDone = true; c.cta = [rt + .2, rt + 4.6]; c.ctaId = lead.id; cut(lead.id, rt, true); }
      if (!c.fm && T_BELL - rt <= FM) { c.fm = true; alert(FM >= 60 ? 'FINAL MINUTE' : 'FINAL STRETCH', COL.amber, `${Math.round(FM)} SECONDS · ${SOLO ? 'MAKE THEM COUNT' : 'EVERY CLOSE COUNTS'}`, rt); }
      // keep the hero moving: if nobody has earned a cut in 14 s, cut to the trader with the most open risk
      if (rt - c.lastCut > 14) { const m = alive().filter((t) => t.pos && !t.pos.closed && !t.out).sort((a, b) => Math.abs(openPnl(b)) - Math.abs(openPnl(a)))[0]; if (m) cut(m.id, rt); }
    }
    if (rt >= T_BELL && !c.bellDone) { c.bellDone = true; if (mineNow()) boutBell(api); bell(rt); }
  }
  function bell(rt: number): void {
    const c = S.cues,
      al = alive();
    al.forEach((t) => {
      mark(t);
      const x = finalEdge(t, rt);
      t.final = { sc: x.ok || t.out ? x.e : null, raw: x.e, ok: x.ok, pl: t.eq - CAP, dd: t.dd };
      t.boutScore.push(x.ok ? x.e : null);
      t.boutPl = (t.boutPl || 0) + t.final.pl;
    });
    const g = S.ghost;
    if (!g.off)
      g.final = {
        sc: Math.round(cl((50 * (g.eq - CAP)) / (CAP * 10 * tfVol(pairOf(g.pair), ROUND * 1000)), -100, 100)),
        raw: null,
        ok: true,
        pl: g.eq - CAP,
        dd: g.dd,
      };
    const gsc = g.final ? (g.final.sc as number) : NaN; /* no ghost on a real room until the server's arrives */
    const rows = al.slice().sort((a, b) => seatKey(b) - seatKey(a));
    c.rows = rows;
    const win = rows[0];
    c.winner = win.id;
    const ghostRank = rows.filter((t) => t.final && t.final.ok && !t.out && (t.final.sc as number) > gsc).length + 1;
    c.ghostRank = ghostRank;
    const final = S.round >= ROUNDS || al.filter((t) => !t.out).length <= (SOLO ? 0 : 2);
    c.final = final;
    if (final) {
      const tot = al.filter((t) => !t.out).sort((a, b) => boutKey(b) - boutKey(a));
      c.champ = (tot[0] || win).id;
      S.champ = c.champ;
    }
    c.stand = [T_BELL + 0.6, T_BELL + 4.6];
    c.win = [T_BELL + 4.8, AFT - 0.1];
    const outT = al.filter((t) => t.out).sort((a, b) => (a.outAt as number) - (b.outAt as number))[0];
    c.iv = [{ t0: AFT + 1.2, t1: AFT + 7.6, g: win.id, kind: 'win' }];
    if (outT) c.iv.push({ t0: AFT + 7.8, t1: AFT + 14, g: outT.id, kind: 'out' });
    c.next = [outT ? AFT + 14.2 : AFT + 8, AFT_END - 0.4];
    if (cfg.priv) {
      c.iv = [];
      c.next = [AFT + 1.4, AFT_END - 0.4];
    }
    // notes in the agent thread
    const you = al.find((t) => t.you);
    if (you && you.final && !you.out)
      noteS(
        SOLO ? `Round ${S.round} done` : win.you ? `You won round ${S.round}` : `Round ${S.round} over`,
        (SOLO
          ? `${N$(you.final.pl)} this round. ${g.off ? '' : `Zuby’s call: Edge ${EF(gsc)}.`}`
          : `You finished #${rows.indexOf(you) + 1} with ${N$(you.final.pl)}.`) + (mineNow() ? edgeRoundTxt() : ''),
        win.you && !SOLO ? 'up' : '',
      );
    const b = S.backed ? T(S.backed) : undefined;
    if (b && b.final) { const k = rows.indexOf(b) + 1; noteS(k === 1 ? `@${b.name.toLowerCase()} won round ${S.round} for you` : `Round ${S.round} over`, `You backed @${b.name.toLowerCase()}. ${k === 1 ? 'They took the belt' : 'They finished #' + k} with ${N$(b.final.pl)}.`, k === 1 ? 'up' : ''); }
    if (final && S.backed) S.backed = null;
    mktBell(api);
    // your bout is decided: hand the result to You and give you your paper account back
    if (you && !you.out && final && mineNow()) {
      you.frozen = true; const ord = al.slice().sort((x, y) => boutKey(y) - boutKey(x)), yv = you.boutScore.filter((x): x is number => x != null);
      boutEnd(api, { rank: ord.indexOf(you) + 1, n: al.length, pl: you.boutPl || 0, score: yv.length ? Math.round(yv.reduce((s, x) => s + x, 0) / yv.length) : null, belt: !SOLO && c.champ === 'you', rounds: S.round, solo: SOLO, len: ROUND });
    }
  }
  // --- hero chart: the trader on screen, their own market (the chart itself belongs to the stage renderer) ---
  const heroTf = (t: Trader): Timeframe => (t.manual && !t.frozen && mineNow() ? ST.tf : '1m');
  // --- your own bout: friends arrive as they accept; you trade on the Trade tab ---
  function youAct(html: string, cutTo?: boolean): void { const t = T('you'), rt = RT(); if (!t) return; act(t, html, rt); if (cutTo) cut(t.id, rt, true); }
  function youLeave(): void { const t = T('you'), rt = RT(); if (!t || t.out) return; t.out = true; t.outAt = rt; t.frozen = true; act(t, `<b style="color:${COL.short}">LEFT THE BOUT</b>`, rt); }
  function syncRoom(): void {
    const Rm = cfg.room,
      rt = RT();
    if (!Rm || R) return; /* a real room's seats are the room's */
    Rm.friends.forEach((x) => {
      let t = S.lineup.find((y) => y.fr === x);
      if (!t && S.lineup.length < 4) { t = mkTrader(frSpec(x, S.lineup.length - 1), S.lineup.length); S.lineup.push(t); initT(t, Infinity, Math.max(T_LIVE, Math.min(rt, T_BELL))); }
      if (!t) return;
      if (x.st === 'joined' && t.plan.open === Infinity && !t.joined) { t.joined = true; t.plan.open = Math.max(rt, T_LIVE) + .8; if (rt < T_BELL) alert('JOINED', COL.signal, `${nm(t)} IS IN`, Math.max(rt, 0)); }
      else if (!t.pos && x.st !== 'joined') t.act = waitTxt(t);
    });
    S.watch = 1 + Rm.friends.filter((x) => x.st === 'joined').length;
  }
  // --- interaction ---
  function copyLeader(): void {
    const ld = T(S.cues.ctaId);
    if (!ld || !ld.pos || ld.pos.closed) { toast('That position just closed'); return; }
    openTicket({ pair: pairOf(ld.pos.pair), side: ld.pos.side, usd: 100, tag: 'copy', from: `Copying @${ld.name.toLowerCase()}` });
  }
  function back(id: string): void {
    const t = T(id);
    if (t && S.picking && !t.you && !t.out) { S.backed = t.id; S.picking = false; toast(`You're backing @${t.name.toLowerCase()} this bout`); ctl(); }
  }
  function cancelPick(): void { S.picking = false; ctl(); }
  /* the prototype repainted the control row and the pick hint here; the components listen for `live` instead */
  function ctl(): void { emit('live'); }
  function layout(): void { if (api.stage) api.stage.layout(); }
  function vis(): void { if (api.stage) api.stage.vis(); }
  function showMe(): void { if (api.stage) api.stage.showMe(); }
  function setFull(f: boolean): void {
    FULL = f;
    if (api.stage) api.stage.fullChanged(f);
    if (f && UI.view !== 'live') go('live');
    layout(); vis();
    if (f) showMe();
    ctl();
  }
  // --- boot ---
  const api: Show = {
    cfg, S, stage: null, CAP, T_LIVE, T_BELL, AFT, AFT_END, ROUND, ROUNDS, FM, SOLO, RMIN, GUARD,
    get page(): HTMLElement | null { return api.stage ? api.stage.page : null; },
    setFull, showMe, step, alive, nm, T, RT, ctl, layout, vis, syncRoom, youAct, youLeave, copyLeader, back, cancelPick,
    mineNow, owner, heroTf, openPnl, mark, seatEdge, finalEdge, seatKey, boutKey, rankNow, bell, cut, alert,
    render(): void { if (api.stage) api.stage.render(); },
    tick(): void { const rt = RT(); if (rt >= T_BELL && !S.cues.bellDone) step(); if (RT() >= AFT_END) step(); },
    jump: (s: number): void => { S.t0 = now() - s; },
    setInView(v: boolean): void { inView = v; vis(); if (v) ctl(); },
    get inView(): boolean { return inView; },
    get full(): boolean { return FULL; },
    // what the Trade strip and the follow-me pill read
    info(): ShowInfo {
      const rt = RT(), c = S.cues, y = T('you'), ph: ShowInfo['ph'] = rt < T_LIVE ? 'count' : rt < T_BELL ? 'live' : rt < AFT ? 'bell' : 'break';
      return {
        ph, sec: ph === 'count' ? Math.ceil(T_LIVE - rt) : ph === 'live' ? Math.ceil(T_BELL - rt) : ph === 'bell' ? 0 : Math.max(0, Math.ceil(AFT_END - rt)), round: S.round, rounds: ROUNDS, final: !!c.final, rank: c.rk.cur.indexOf('you') + 1, n: alive().length,
        eq: y ? y.eq : CAP, out: !!(y && y.out), onAir: owner(rt).o === 'you' && rt < T_BELL, fm: ph === 'live' && T_BELL - rt <= FM, title: cfg.title, guard: GUARD,
      };
    },
    nextIn(): number { return Math.max(0, AFT_END - RT()) + (ROUNDS - S.round) * AFT_END; },
  };
  newBout();
  if (cfg.r0) S.round = Math.min(ROUNDS, cfg.r0);
  if (cfg.priv) syncRoom();
  if (!cfg.priv) S.t0 = now() - cfg.off;
  if (cfg.off > T_LIVE) S.lineup.forEach((t) => { t.hist = [[Math.min(cfg.off, T_BELL), 0]]; });
  ctl();
  return api;
}

// --- the feed: one show per screen, swipe up for the next show ---
const SH: Show[] = [];
/**
 * The running shows. `shows` is filled by `init()` with the four public shows; your own bout is put first while its
 * room is live. (The prototype also copied the first public show's members onto `WATCH`; nothing read them, so they
 * are not here: use `WATCH.shows[i]`.)
 */
export const WATCH: WatchRegistry = {
  shows: SH,
  cur: () => SH[WATCH.index],
  feed: null,
  priv: () => SH.find((s) => s.cfg.priv),
  queued: () => SH.find((s) => s.S.queue),
  index: 0,
  setCur(i: number): void { if (i === WATCH.index) return; WATCH.index = i; emit('show', SH[i]); },
  full: () => SH.some((s) => s.full),
};
/** Tell every mounted stage to re-check whether its chart should be drawing (the view changed). */
export function watchVis(): void { SH.forEach((s) => s.vis()); }
/** Tell every mounted stage to work its layout out again (orientation, layout mode or the upright-chart setting changed). */
export function watchLayout(): void { SH.forEach((s) => { s.layout(); s.vis(); }); }

/**
 * Keep the feed in step with your own bout: while `ST.room` is live there is a private show for it, first in the
 * feed; when the room ends or is replaced that show is taken out. Emits `live` when the list of shows changed.
 */
export function syncPriv(): void {
  /* with a server, your bout's show waits for its room (its bell has rung and the seat is connected) */
  const Rm = ST.room && ST.room.status === 'live' && (!SEAMS.bouts || ST.room.remote) ? ST.room : null;
  let Pv = SH.find((s) => s.cfg.priv);
  let changed = false;
  if (Pv && (!Rm || Pv.cfg.room !== Rm)) { Pv.setInView(false); SH.splice(SH.indexOf(Pv), 1); Pv.dead = true; Pv = undefined; WATCH.index = 0; changed = true; }
  if (Rm && !Pv) {
    Pv = makeShow({
      key: 'yours',
      priv: true,
      solo: !!Rm.solo,
      roundLen: Rm.len || 120,
      room: Rm,
      title: Rm.title || 'Your bout',
      rounds: Rm.rounds,
      market: Rm.market || null,
      host: { h: '@you', ini: 'YU' },
      gp: Rm.market || Rm.pair.s,
      watch: 1,
      off: 0,
      pool: [],
      ...(Rm.remote ? { remote: Rm.remote } : {}),
      onDone: () => {
        if (ST.room === Rm) roomEnd();
      },
    });
    SH.unshift(Pv);
    WATCH.index = 0;
    changed = true;
  }
  if (Pv) Pv.syncRoom();
  if (changed) emit('live');
}

let started = false;
/**
 * Start the four public shows and keep every show running: one `step()` per market tick whether it is on screen or
 * not (as the prototype did), the watcher counts drifting, your own bout joining and leaving the feed with its room,
 * and mounted stages told about view, mode and setting changes. Safe to call more than once; only the first call counts.
 */
export function init(): void {
  if (started) return;
  started = true;
  /* with a server, its real rooms instead; in preview his four as well (seams.ts). A show starts once its home market
     is listed: on our server the markets arrive after start-up (none at all while it is unreachable), and a round
     needs the home market's candles. His own build lists every market at once, so all four start here. */
  const waiting = !SEAMS.live || SEAMS.preview ? SHOWS.slice() : [];
  const startListed = (): void => {
    for (const cfg of waiting.slice())
      if (pairOf(cfg.gp)) {
        waiting.splice(waiting.indexOf(cfg), 1);
        SH.push(makeShow(cfg));
        emit('live');
      }
  };
  startListed();
  if (waiting.length) on('tick', () => { if (waiting.length) startListed(); });
  on('mode', () => {
    emit('live'); SH.forEach((s) => s.layout());
    /* the app's classes change with the next paint; measure again once they have */
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(() => watchLayout());
  });
  on('tick', () =>
    SH.forEach((s) => {
      s.step();
      if (!s.cfg.priv && !s.cfg.remote) s.S.watch = Math.max(150, s.S.watch + (Math.random() - 0.45) * 6);
    }),
  ); /* a real room's count is the room's */
  on('room', () => {
    syncPriv();
    emit('live');
  });
  on('bout', () => emit('live'));
  on('view', () => watchVis());
  on('set', () => watchLayout());
  every(4000, () => { if (UI.view === 'live' && SH.some((s) => s.inView && !s.S.joining)) emit('live'); });
  syncPriv();
  marketsReady = true;
}
