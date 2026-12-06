/**
 * Bouts. You set a bout up from You, you fight it on Trade, and people watch it in Live.
 * While you are seated in a bout, your Trade screen is the broadcast: the show reads your numbers from the bout
 * account kept here, and your paper account is parked until it ends.
 * (Prototype: bout.js. Its painters became components: `boutPaint` → trade/BoutStrip, trade/BoutPositions and
 * shared/BoutPill; `boutsHTML` + `boutsBind` → you/BoutsTab; `renderBoutPage` → you/BoutView.)
 *
 * Events: every change to the seat ends with `bout`; the lobby uses `room`; positions and cash use `pos`.
 */
import type {
  BoutAccount, BoutClockFace, BoutCreateOptions, BoutInvite, BoutRecord, BoutResult, BoutSetup, BoutShow, BoutShowInfo,
  BoutState, BoutTradeButton, BoutWatch,
} from '../types/bouts';
import type { ClosedTrade, Friend, ParkedAccount, Position, Room, Side } from '../types/core';
import type { ChartLevel, Pair } from '../types/market';
import { tick } from './audio';
import { emit, on } from './bus';
import { coinsBoutEnd, coinsBoutStart } from './coins';
import { edgeBoutDone, edgeBoutStart, edgeBoutTxt, edgeFmt, edgeRoundEnd } from './edge';
import { C, clamp, esc, pad2 } from './format';
import { ic } from './icons';
import { pairOf } from './market';
import { closePos, pnl } from './positions';
import { FRIENDS, roomEnd, roomInvite, roomTimers } from './room';
import { shareTo, shareUrl } from './share';
import { WATCH } from './show';
import { ST } from './state';
import { note } from './thread';
import { TK } from './ticket';
import { every } from './timers';
import { applyLevels, setTrade } from './trade';
import { UI, closeSheets, go, toast } from './ui';
import { SEAMS } from '../seams';
import { setYouTab } from './you';

/* ------------------------------------------------------------------ the seat */

/** The bout you are seated in. `on` is false and `show` is null when you are not in one. Every bout position uses `lev`; every round starts with `cap` dollars. */
export const BOUT: BoutState = { on: false, lev: 10, cap: 10000, show: null };

/** A round length in words: 60 → '1 minute', 120 → '2 minutes', 40 → '40 seconds'. */
export const lenTxt = (s: number): string => (s >= 60 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${s} seconds`);

/** A round length as a clock: 120 → '2:00', 40 → '0:40'. */
export const lenClock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** True when you cannot start or join another bout: you are seated in one, or you have a bout room (lobby or running). */
export const boutBusy = (): boolean => BOUT.on || !!ST.room;

/** Equity of the active account in dollars: cash plus margin and live profit of every open position. In a bout this is the bout account. */
export const boutEq = (): number => ST.cash + ST.positions.reduce((s, p) => s + p.usd + pnl(p).v, 0);

/** A position size in short, without sign: 20000 → '$20.0K', 850 → '$850'. */
export const bK = (v: number): string => '$' + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + 'K' : Math.round(Math.abs(v)));

/** A signed whole-dollar amount: '+$212', '−$1,040' (real minus sign). Anything under a dollar either way is '$0'. */
export const bSgn = (v: number): string => (Math.abs(v) < 1 ? '$0' : (v > 0 ? '+' : '−') + '$' + Math.round(Math.abs(v)).toLocaleString('en-US'));

/**
 * The Live shows registry, seen through the two members the bout needs. core/show owns the full type, so this is a
 * cast; the registry may also still be empty while the app is starting, which is why callers go through
 * `boutQueued()` / `boutPriv()`.
 */
const watch = (): Partial<BoutWatch> => WATCH as unknown as Partial<BoutWatch>;

/** The public show you are queued for, if any. */
export const boutQueued = (): BoutShow | undefined => { const W = watch(); return typeof W.queued === 'function' ? W.queued() : undefined; };

/** Your private show (the one made from your bout room), if it exists. */
export const boutPriv = (): BoutShow | undefined => { const W = watch(); return typeof W.priv === 'function' ? W.priv() : undefined; };

/* ------------------------------------------------------------------ what the show asks for */

/**
 * Your bout account, for the Live show: equity, open profit, the pair the broadcast shows for your seat (the
 * bout's market, or the pair on your Trade chart) and your newest position on that pair (failing that, your newest
 * position anywhere). The position is handed over as a snapshot (`position._w`) made once and then reused, so the
 * show can mark it closed. Returns null when you are not seated.
 */
export function boutAcct(): BoutAccount | null {
  if (!BOUT.on) return null;
  let open = 0, last: Position | null = null, scr: Position | null = null;
  const mk = BOUT.show ? BOUT.show.cfg.market : null, pair = mk || ST.pair.s;
  for (const p of ST.positions) {
    open += pnl(p).v;
    if (!last || p.t > last.t) last = p;
    if (p.pair.s === pair && (!scr || p.t > scr.t)) scr = p;
  }
  const p = scr || last;
  if (p && !p._w) p._w = { pair: p.pair.s, side: p.side, lev: p.lev, notional: p.usd * p.lev, entry: p.entry, t: p.rt || 0 };
  return { eq: boutEq(), open, pair, pos: p ? p._w || null : null };
}

/**
 * A round is starting on `sh` with you in a seat. The Live show calls this at the start of every round.
 * - The first round of a bout seats you: any other bout is left, your paper account is parked (`ST.parked`), the
 *   bout account starts at `BOUT.cap` with no positions, Edge and the coin stake start, the Trade chart switches to
 *   the bout's market, sheets close, the app goes to Trade, and a toast and a note tell you that you are on air.
 * - Every later round closes whatever is still open (reason `bell`) and resets the cash to `BOUT.cap`.
 * Emits `pos` and `bout`.
 */
export function boutRound(sh: BoutShow): void {
  const first = !(BOUT.on && BOUT.show === sh);
  if (first) {
    if (BOUT.on) boutLeave();
    BOUT.show = sh; BOUT.on = true;
    ST.parked = { cash: ST.cash, positions: ST.positions }; ST.positions = []; ST.cash = BOUT.cap;
    edgeBoutStart(); coinsBoutStart(sh);
    const m = sh.cfg.market;
    if (m && ST.pair.s !== m) setTrade(pairOf(m), ST.tf);
    closeSheets();
    if (!UI.land && UI.view !== 'trade') go('trade');
    tick();
    toast(`${sh.cfg.title}: bell in 5 seconds. Your screen is on air.`);
    note(
      `You're in · ${sh.cfg.title}`,
      `Your Trade screen is the broadcast now. Every round starts with a fresh <b>$10,000</b> bout account at ${BOUT.lev}×, and a ${sh.info().guard}% guardrail. Your paper account is parked until the bout ends.`,
      'live',
      [{ label: 'Go to your screen', fn: () => go('trade') }],
    );
  } else if (!SEAMS.bouts) {
    ST.positions.slice().forEach((p) => closePos(p, 'bell'));
    ST.cash = BOUT.cap;
  } /* with a server, the room closes the round and starts the next account fresh */
  emit('pos');
  emit('bout');
}

/**
 * The bell: the round is over. Closes every open bout position (reason `bell`), ends the Edge round, and closes
 * the order ticket if it was a bout ticket. The Live show calls this (it passes itself; the seat already knows its show).
 * Emits `bout`.
 */
export function boutBell(_sh?: BoutShow): void {
  if (!SEAMS.bouts)
    ST.positions.slice().forEach((p) => closePos(p, 'bell')); /* with a server, the room closes them flat */
  edgeRoundEnd(BOUT.show as BoutShow); // the show only rings the bell for the bout you are seated in
  if (TK && TK.bout) closeSheets();
  emit('bout');
}

/**
 * Write the bout into your results: a new row at the front of `ST.bouts`, made from the show (title, solo, round
 * length, private, market, the friends you called out), the result `res`, and the Edge of the bout
 * (`edgeBoutDone` adds `edge` and `edgeScored`). Then settles the coin stake (`coinsBoutEnd` may add `coins`).
 */
export function boutRecord(sh: BoutShow, res: BoutResult): void {
  const R = sh.cfg.room;
  ST.bouts.unshift(Object.assign({
    title: sh.cfg.solo ? 'Solo session' : sh.cfg.title, solo: !!sh.cfg.solo, len: sh.cfg.roundLen || 120, priv: !!sh.cfg.priv, t: Date.now(),
    market: sh.cfg.market || null, friends: R && !R.host ? R.friends.filter((x) => !x.stranger).map((x) => x.f) : null,
  }, res, edgeBoutDone(sh, res)) as BoutRecord);
  coinsBoutEnd(sh, ST.bouts[0]);
}

/**
 * Leave the seat: close what is open (reason `bell`), bring the parked paper account back, clear `BOUT`, and close
 * a bout ticket if one is open. Does nothing when you are not seated. Emits `pos` and `bout`.
 */
export function boutLeave(): void {
  if (!BOUT.on) return;
  if (!SEAMS.bouts) ST.positions.slice().forEach((p) => closePos(p, 'bell'));
  const pk = ST.parked as ParkedAccount;
  ST.cash = pk.cash; ST.positions = pk.positions; ST.parked = null; BOUT.on = false; BOUT.show = null;
  if (TK && TK.bout) closeSheets();
  emit('pos'); emit('bout');
}

/**
 * The guardrail tapped you out. Closes your bout positions (reason `guard`), records the bout as a tap-out in last
 * place with the loss of this round, leaves the seat and tells you. Returns the cash you went out with, which the
 * show freezes as your equity.
 */
export function boutOut(sh: BoutShow): number {
  ST.positions.slice().forEach((p) => closePos(p, 'guard'));
  const eq = ST.cash, i = sh.info();
  boutRecord(sh, { rank: i.n, n: i.n, pl: eq - BOUT.cap, score: 0, out: true, rounds: i.round });
  boutLeave();
  toast('Tapped out. The guardrail closed your trades.');
  return eq;
}

/**
 * The bout is over. Records the result, marks your bout room as finished, leaves the seat, and posts a note and a
 * toast: "Solo session saved" for a solo session, otherwise your place (or the belt).
 */
export function boutEnd(sh: BoutShow, res: BoutResult): void {
  boutRecord(sh, res);
  if (sh.cfg.room) sh.cfg.room.over = true;
  boutLeave();
  const rec = ST.bouts[0];
  if (res.solo) {
    note('Solo session saved', `${res.rounds} round${res.rounds > 1 ? 's' : ''} of ${lenTxt(rec.len)}: ${bSgn(res.pl)}.${edgeBoutTxt(rec)} Your paper account is back.`, '', [{ label: 'Share it', fn: () => openSoloShare(rec) }, { label: 'See your sessions', fn: () => openBouts() }]);
    toast('Solo session saved');
    return;
  }
  note(res.belt ? `You took the belt · ${sh.cfg.title}` : `Bout over · ${sh.cfg.title}`, `You finished <b>#${res.rank} of ${res.n}</b> with ${bSgn(res.pl)}, ranked on Edge.${edgeBoutTxt(rec)} Your paper account is back.`, res.belt ? 'up' : '', [{ label: 'See your bouts', fn: () => openBouts() }]);
  toast(res.belt ? 'You took the belt' : `Bout over. You finished #${res.rank} of ${res.n}.`);
}

/**
 * Leave the bout yourself ("Leave bout"). Closes your positions (reason `guard`), tells the show your seat left,
 * records the bout as left early in last place and leaves the seat. When it was your own bout (you host the room),
 * the room ends too; a bout you joined as a guest carries on without you.
 */
export function boutForfeit(): void {
  const sh = BOUT.show;
  if (!BOUT.on || !sh) return;
  const i = sh.info();
  ST.positions.slice().forEach((p) => closePos(p, 'guard'));
  const eq = ST.cash;
  sh.youLeave();
  boutRecord(sh, { rank: i.n, n: i.n, pl: eq - BOUT.cap, score: 0, out: true, left: true, rounds: i.round });
  const R = sh.cfg.room;
  boutLeave();
  if (R && ST.room === R && !R.host) roomEnd();
  toast('You left the bout');
}

/** Why you cannot trade `pair` right now, as a sentence for a toast, or '' when you can (also '' when you are not seated). */
export function boutBlock(pair: Pair): string {
  const sh = BOUT.show;
  if (!BOUT.on || !sh) return '';
  const i = sh.info();
  if (i.ph === 'count') return 'Wait for the bell';
  if (i.ph !== 'live') return i.final ? 'The bout is over' : 'The round is over. Trading opens again at the next bell.';
  if (pair.source === 'coingecko') return 'Bouts trade Perps only';
  const m = sh.cfg.market;
  return m && pair.s !== m ? `This bout is ${m} only` : '';
}

/** A bout position opened: stamp the round time on it and put the trade on the broadcast, cutting to your seat. */
function onBoutOpened(p: Position): void {
  const sh = BOUT.show;
  if (!BOUT.on || !sh) return;
  p.rt = sh.RT();
  sh.youAct(
    `<b>${p.side.toUpperCase()}</b> ${esc(p.pair.s)} <b>${bK(p.usd * p.lev)}</b> <span class="to">· ${p.lev}× · $${Math.round(p.usd).toLocaleString('en-US')} margin</span>`,
    true,
  );
}

/** A bout position closed by you, its take or its stop: put the result on the broadcast. The bell and the guardrail announce themselves. */
function onBoutClosed(h: ClosedTrade): void {
  const sh = BOUT.show;
  if (!BOUT.on || !sh || h.why === 'bell' || h.why === 'guard') return;
  sh.youAct(
    `<b>CLOSES</b> ${esc(h.pair.s)} <span class="to">·</span> <b style="color:${h.pnl >= 0 ? '#3DDC84' : '#F0445A'}">${bSgn(h.pnl)}</b>${h.why === 'tp' ? ' <span class="to">· target</span>' : h.why === 'sl' ? ' <span class="to">· stop</span>' : ''}`,
    false,
  );
}

/**
 * The lines to draw on the Trade chart for your open bout positions on the pair on screen: the entry
 * (`ENTRY · LONG 10×`, volt for a long and red for a short) and, when set, `TAKE` and `STOP`.
 * Null when you are not seated or hold nothing on that pair.
 */
export function boutLevels(): ChartLevel[] | null {
  if (!BOUT.on) return null;
  const L: ChartLevel[] = [];
  ST.positions.filter((p) => p.pair === ST.pair).forEach((p) => {
    L.push({ p: p.entry, t: `ENTRY · ${p.side.toUpperCase()} ${p.lev}×`, c: p.side === 'long' ? C.volt : C.dn, tc: p.side === 'long' ? C.ink : C.bone });
    if (p.tp) L.push({ p: p.tp, t: 'TAKE', c: C.up });
    if (p.sl) L.push({ p: p.sl, t: 'STOP', c: C.dn, tc: C.bone });
  });
  return L.length ? L : null;
}

/* ------------------------------------------------------------------ queue for a public show's next bout */

/**
 * Join the queue for the next bout of a public show, or leave it when you are already queued there.
 * Refused with a toast while you are in a bout or have one set up. Emits `bout`.
 */
export function boutQueue(sh: BoutShow): void {
  if (sh.S.queue) { sh.S.queue = null; toast('You left the queue'); emit('bout'); return; }
  if (boutBusy()) { toast(BOUT.on ? 'You are already in a bout' : ST.room ? 'You already have a bout set up' : 'You are already queued for another show'); return; }
  sh.S.queue = { t: Date.now() };
  toast(`You're in the next ${sh.cfg.title} bout. Your Trade screen goes on air at the bell.`);
  emit('bout');
}

/* ------------------------------------------------------------------ create, lobby, start */

/** The three strangers who take open seats, in the order they turn up. */
export const STRANGERS: Friend[] = [{ h: 'toby', n: 'Toby' }, { h: 'ngozi', n: 'Ngozi' }, { h: 'dex', n: 'Dex' }];

/**
 * Open a lobby: creates your bout room (`ST.room`, status `lobby`) and goes to the lobby page.
 * - Solo: nobody else is seated.
 * - With `host` (you accepted an invite): the first three of `friends` are seated at once, each on a random side.
 * - Otherwise the first three of `friends` are invited (`roomInvite`), each with their own invite journey.
 * With `open`, the three strangers turn up one by one (after 3.5 s, 7.7 s and 11.9 s, plus up to 2.5 s each) and
 * take a seat while fewer than three are filled. The bout starts by itself `delay` seconds from now.
 * Clears the setup draft (`BS`). Emits `room` and `bout`.
 */
export function boutCreate(o: BoutCreateOptions): void {
  if (SEAMS.bouts) { SEAMS.bouts.setup(!!o.solo); return; } /* our server: EarnDuel's setup (seams.ts, 28 Nov 2026) */
  const pair = o.market && o.market !== 'any' ? pairOf(o.market) : ST.pair,
    side = (): Side => (Math.random() < 0.5 ? 'long' : 'short');
  const friends = o.friends || [];
  /* cast: other slices may add their own fields to Room */
  const R = ST.room = {
    pair, friends: [], msg: o.msg || '', t0: Date.now(), status: 'lobby', solo: !!o.solo, len: o.len || 120, startAt: Date.now() + o.delay * 1000, rounds: o.rounds || 3,
    market: o.market && o.market !== 'any' ? o.market : null, open: !!o.open, host: o.host || null, title: o.solo ? 'Your solo session' : o.host ? `@${o.host.h}'s bout` : 'Your bout',
  } as Room;
  if (o.solo) emit('room');
  else if (o.host) { R.friends = friends.slice(0, 3).map((f) => ({ f, st: 'joined', side: side() })); emit('room'); }
  else roomInvite(pair, friends.slice(0, 3), o.msg);
  if (R.open) STRANGERS.forEach((f, k) => roomTimers.push(setTimeout(() => {
    if (ST.room !== R || R.friends.length >= 3) return;
    R.friends.push({ f, st: 'joined', stranger: true, side: side() });
    emit('room');
  }, 3500 + k * 4200 + Math.random() * 2500)));
  BS = null;
  go('bout');
  emit('bout');
}

/**
 * Start the bout now: the lobby goes `live` (the Live slice makes the show from the room, and the show seats you
 * through `boutRound`). Leaves the lobby page for Trade. Does nothing unless a lobby is open. Emits `room` and `bout`.
 */
export function boutStart(): void {
  const R = ST.room;
  if (!R || R.status !== 'lobby') return;
  if (SEAMS.bouts) { SEAMS.bouts.enter(); return; } /* our server: the host rings the bell in EarnDuel's console (28 Nov 2026) */
  R.status = 'live'; R.t0 = Date.now();
  emit('room');
  if (UI.view === 'bout') go('trade');
  emit('bout');
}

/** Whole seconds until the lobby closes and the bout starts by itself. 0 when there is no lobby or the time has come. */
export const boutLobbySec = (): number => {
  const R = ST.room;
  return R && R.startAt != null ? Math.max(0, Math.ceil((R.startAt - Date.now()) / 1000)) : 0;
};

/**
 * The bout page (`#vBout`) only has something to show while a lobby is open or a setup draft exists.
 * Otherwise the app goes back to You, Bouts (the prototype did this at the top of `renderBoutPage`).
 */
function boutPageCheck(): void {
  if (UI.view !== 'bout') return;
  const R = ST.room;
  if (R && R.status === 'lobby') return;
  if (!BS) openBouts();
}

/** The room changed: when your private bout's room is gone, leave the seat; keep the bout page honest. */
function onRoom(): void {
  if (!ST.room && BOUT.on && BOUT.show && BOUT.show.cfg.priv) boutLeave();
  if (UI.view === 'bout' && !(ST.room && ST.room.status === 'live')) boutPageCheck();
}

/** Start the bout once the lobby's start time has come. `init()` runs this four times a second. */
export function boutLobbyTick(): void {
  if (SEAMS.bouts) return; /* the server rings the bell at the start time */
  const R = ST.room;
  if (R && R.status === 'lobby' && Date.now() >= (R.startAt as number)) boutStart();
}

/* ------------------------------------------------------------------ what the Trade strip, the pill and the tabs show */

/**
 * The face of a bout LED clock for `sec` seconds left in phase `ph`: grey in a break, volt at the bell, in the
 * countdown and in the final stretch (`fm`), otherwise signal white. It blinks (every 250 ms) at the bell.
 * Render it with `<Led {...bClock(sec, ph, fm)} h={18} />`.
 */
export const bClock = (sec: number, ph: string, fm: boolean): BoutClockFace => ({
  value: pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60),
  col: ph === 'break' ? '#A2A6B0' : ph === 'bell' || ph === 'count' ? '#D7F04A' : fm ? '#D7F04A' : '#F3F3EE',
  off: ph === 'bell' && Math.floor(Date.now() / 250) % 2 === 1,
});

/** The round line on the Trade strip: 'Bell in 4', 'Round 2 of 3', 'Round 2 over', 'Round 3 next' or 'Bout over'. */
export const boutPhaseTxt = (i: BoutShowInfo): string =>
  (i.ph === 'count' ? `Bell in ${i.sec}` : i.ph === 'live' ? `Round ${i.round} of ${i.rounds}` : i.ph === 'bell' ? `Round ${i.round} over` : i.final ? 'Bout over' : `Round ${i.round + 1} next`);

/** How far your bout account is toward the guardrail, 0 (no loss) to 1 (tapped out). */
export const boutGuardLoss = (i: BoutShowInfo): number => clamp((BOUT.cap - i.eq) / BOUT.cap * 100 / i.guard, 0, 1);

/**
 * What the Trade button (`#tradeBtn`) shows while you are seated: 'Trade' during a live round, otherwise why
 * trading is closed, with the button disabled. Null when you are not in a bout (the button is a plain 'Trade').
 * (Prototype: the `tb` part of `boutPaint`.)
 */
export function boutTradeBtn(): BoutTradeButton | null {
  const sh = BOUT.on ? BOUT.show : null;
  if (!sh) return null;
  const i = sh.info();
  return {
    disabled: i.ph !== 'live',
    text: i.ph === 'count' ? `Bell in ${i.sec}` : i.ph === 'live' ? 'Trade' : i.final ? 'Bout over' : i.ph === 'bell' ? `Round ${i.round} over` : `Round ${i.round + 1} in ${Math.floor(i.sec / 60)}:${pad2(i.sec % 60)}`,
  };
}

/**
 * The account tag on the Trade chart (`#tAcct`): 'Bout · $10K' with class `tag you` while you are seated,
 * otherwise 'Paper' with class `tag q`. (Prototype: the `ac` part of `boutPaint`.)
 */
export const boutAcctTag = (): { text: string; className: string } =>
  BOUT.on && BOUT.show
    ? { text: 'Bout · $10K', className: 'tag you' }
    : {
        text: SEAMS.positions ? 'Your paper account' : 'Paper',
        className: 'tag q',
      }; /* with our server, plainly your own account, not a bout (docs/CALLOUT.md) */

/** True when a bout needs you: an invite is waiting, or your lobby is open. Drives the dot on the You tab. */
export const boutBadge = (): boolean => ST.invites.length > 0 || !!(ST.room && ST.room.status === 'lobby');

/* ------------------------------------------------------------------ You → Bouts */

/** The line under "Bouts" on the You screen: on air, lobby open, '2 played · 1 belt', or an invitation to start. */
export function boutsSub(): string {
  const R = ST.room, b = ST.bouts.filter((x) => x.belt).length;
  return BOUT.on ? 'You are on air now' : R && R.status === 'lobby' ? 'Lobby is open' : ST.bouts.length ? `${ST.bouts.length} played · ${b} belt${b === 1 ? '' : 's'}` : 'Call out your friends';
}

/** Go to You with the Bouts tab open. */
export function openBouts(): void {
  setYouTab('bouts');
  go('you');
}

/**
 * Share a finished solo session: opens the share sheet with the replay link and a caption (rounds, round length,
 * profit, Edge, and the tap-out when there was one), plus a "Download the video" button that explains that
 * nothing was recorded.
 */
export function openSoloShare(r: BoutRecord): void {
  /* with our server: the server makes the link to our own page (seams.ts), then the sheet opens with it */
  if (SEAMS.share) { SEAMS.share.make('bout', r, (link) => soloShareTo(r, link)); return; }
  soloShareTo(r, `callout.app/s/${Math.round(r.t / 1000).toString(36)}`);
}
function soloShareTo(r: BoutRecord, link: string): void {
  const cap = `Solo session on Callout: ${r.rounds} round${r.rounds > 1 ? 's' : ''} of ${lenTxt(r.len)}.\n${bSgn(r.pl)} · Edge ${r.edge != null ? edgeFmt(r.edge) : '—'}${r.out ? ' · tapped out at the guardrail' : ''}.\n\nPaper trading. Not advice.\n${shareUrl(link)}`;
  shareTo({
    title: 'Share your solo session', sub: 'The link opens the replay with its record', link, rows: 4, text: cap.replace(/\n\nPaper trading\. Not advice\.\nhttps?:\/\/\S+$/, ''),
    extra: `<button class="btn ghost" id="ssDl" style="width:100%;margin-top:10px">${ic('arrowDown', 16)}Download the video</button>`,
    /* the share sheet calls this with its element once the extra markup is in the page */
    after: (S: ParentNode) => {
      const b = S.querySelector<HTMLElement>('#ssDl');
      if (b) b.onclick = () => toast('This prototype does not record the session yet, so there is no video file to download.');
    },
  });
}

/* ------------------------------------------------------------------ the setup page and the lobby (one full screen, not a sheet) */

/**
 * The draft on the setup page, or null while the page is not open. Set by `openBoutSetup`, edited in place by
 * you/BoutView, cleared by `closeBoutSetup` and `boutCreate`. It is a live binding: import it and read it when
 * you need it, do not keep a copy.
 */
export let BS: BoutSetup | null = null;

/**
 * Open the setup page for a new bout. `pre` is `'solo'` for a solo session, or the friends to pre-select (a
 * rematch); `market` pre-selects the market. Refused with a toast while you are in a bout or already have one
 * set up: you are taken to the lobby if it is open, otherwise to You, Bouts.
 */
export function openBoutSetup(pre?: Friend[] | 'solo' | null, market?: string | null): void {
  /* our server: a bout or a solo session is set up on EarnDuel's own setup page (the drum) (seams.ts, 28 Nov 2026) */
  if (SEAMS.bouts) { SEAMS.bouts.setup(pre === 'solo'); return; }
  if (boutBusy()) {
    toast(BOUT.on ? 'You are already in a bout' : ST.room ? 'You already have a bout set up' : 'Leave the queue first');
    if (ST.room && ST.room.status === 'lobby') go('bout'); else openBouts();
    return;
  }
  BS = {
    pick: new Set(pre && pre !== 'solo' ? pre : []),
    open: false,
    market: market || 'any',
    rounds: 3,
    when: 'now',
    msg: '',
    solo: pre === 'solo',
    len: 120,
  };
  go('bout');
}

/** The back button of the setup page: drop the draft and go back to You, Bouts. */
export function closeBoutSetup(): void {
  BS = null;
  openBouts();
}

/**
 * The main button of the setup page: create the bout from the draft.
 * Solo: a lobby of 8 seconds for "Now" (300 s, 3600 s for the later choices), with the chosen round length.
 * With friends: the picked friends are called out, 20 seconds for "Now", with the trimmed message.
 * `globalThis.__soloLen` (seconds) overrides the solo round length; it is a hook for tests and demos.
 */
export function boutSetupGo(): void {
  const S = BS;
  if (!S) return;
  if (S.solo) {
    /* any: a test hook that is not part of any type */
    const hook = (globalThis as any).__soloLen as number | undefined;
    boutCreate({ solo: true, friends: [], market: S.market, rounds: S.rounds, len: hook || S.len, delay: { now: 8, '5m': 300, '1h': 3600 }[S.when] });
    tick();
    toast('Solo session set. Bell in a moment.');
    return;
  }
  const fs = [...S.pick];
  boutCreate({
    friends: fs,
    open: S.open,
    market: S.market,
    rounds: S.rounds,
    delay: { now: 20, '5m': 300, '1h': 3600 }[S.when],
    msg: S.msg.trim(),
  }); /* with a server, the round length chosen (seams.ts) */
  tick();
  toast(fs.length ? `Called out ${fs.length} friend${fs.length > 1 ? 's' : ''}` : 'Your bout is open');
}

/* ------------------------------------------------------------------ invites */

/** Decline a bout invite (by id): it is dropped from `ST.invites`. Emits `bout`. */
export function boutInviteDecline(id: number): void {
  if (SEAMS.bouts) {
    SEAMS.bouts.reply(id, false);
    return;
  }
  ST.invites = ST.invites.filter((v) => v.id !== id);
  toast('Invite declined');
  emit('bout');
}

/**
 * Accept a bout invite (by id): the invite is dropped and a lobby opens with the host and the other guests seated,
 * starting in 15 seconds. Refused with a toast while you are in a bout or have one set up.
 */
export function boutInviteAccept(id: number): void {
  const v = ST.invites.find((x) => x.id === id);
  if (!v) return;
  if (boutBusy()) {
    toast('Finish the bout you are in first');
    return;
  }
  if (SEAMS.bouts) {
    SEAMS.bouts.reply(id, true);
    return;
  } /* the server seats you (seams.ts) */
  ST.invites = ST.invites.filter((x) => x !== v);
  boutCreate({ host: v.f, friends: [v.f].concat(v.with || []), market: v.market || 'any', rounds: v.rounds, delay: 15, msg: v.msg });
}

/**
 * The second demo invite: Zara calls you out to one round on any market, with a note. Skipped while you are in a
 * bout or have one set up. `init()` schedules it 75 seconds after start-up. Emits `bout`.
 */
export function boutLateInvite(): void {
  if (boutBusy()) return;
  const v: BoutInvite = { id: 2, f: FRIENDS[6], with: [FRIENDS[0]], market: null, rounds: 1, msg: 'One round. Any market.', t: Date.now() };
  ST.invites.push(v);
  note(`@${v.f.h} called you out`, `One round, any market, $10,000 each. "${esc(v.msg)}"`, 'live', [
    { label: 'See the invite', primary: true, fn: () => openBouts() },
  ]);
  emit('bout');
}

/* ------------------------------------------------------------------ start */

let started = false;
let lateInvite: ReturnType<typeof setTimeout> | undefined;

/**
 * Start the bouts module. Safe to call more than once; only the first call counts.
 * - Subscribes to `boutOpened` / `boutClosed` (your trades go on the broadcast), `pos` (the bout's entry lines are
 *   redrawn on the Trade chart), `room` and `view` (see `onRoom`, `boutPageCheck`).
 * - Every 250 ms: starts the bout when the lobby's time has come.
 * - Seeds: one invite waiting (Mike, BTC, 3 rounds), two past results, and a second invite 75 seconds later.
 */
export function init(): void {
  if (started) return;
  started = true;
  on('boutOpened', (p) => onBoutOpened(p as Position));
  on('boutClosed', (h) => onBoutClosed(h as ClosedTrade));
  on('pos', () => { try { applyLevels(); } catch (e) { /* the Trade chart is not there yet */ } });
  on('room', onRoom);
  on('view', (v) => { if (v === 'bout') boutPageCheck(); });
  every(250, boutLobbyTick);
  if (SEAMS.bouts) return; /* the made-up invites and results, only without a server */
  ST.invites.push({
    id: 1,
    f: FRIENDS[1],
    with: [FRIENDS[4], FRIENDS[6]],
    market: 'BTC',
    rounds: 3,
    msg: 'Loser buys the suya.',
    t: Date.now() - 4 * 6e4,
  });
  ST.bouts.push(
    { title: "@ada.trades's bout", solo: false, len: 120, priv: true, market: null, rank: 2, n: 4, pl: 212, score: 24, edge: 24, edgeScored: true, rounds: 3, belt: false, t: Date.now() - 26 * 36e5, friends: null },
    { title: 'Rookie Night', solo: false, len: 120, priv: false, market: null, rank: 1, n: 4, pl: 640, score: 41, edge: 41, edgeScored: true, rounds: 3, belt: true, t: Date.now() - 3 * 864e5, friends: null },
  );
  lateInvite = setTimeout(boutLateInvite, 75000);
}

/** Cancel the second demo invite if it has not arrived yet. For tests and for hosts that tear the app down. */
export function cancelLateInvite(): void {
  clearTimeout(lateInvite);
  lateInvite = undefined;
}
