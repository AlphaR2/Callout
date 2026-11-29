/**
 * The You screen, the notifications sheet and the settings sheet: which list is showing, which position rows are
 * open, what you have and have not seen, and what each button does.
 * (Prototype: "settings", "You" and "notifications" in ui2.js: `openSettings`, `youTab`, `OPENP`, `renderYou`'s
 * click handlers, `NSEEN`, `ISEEN`, `notesAll`, `unseen`, `paintBell`, `openNotes`.)
 *
 * Nothing here paints. The components (`you/YouView` and friends, `shared/NotesSheet`, `shared/SettingsSheet`)
 * read these objects during render and repaint on the `you` event.
 */
import type { BoutInvite } from '../types/bouts';
import type { ClosedTrade, Position, Settings, ThreadMessage } from '../types/core';
import type {} from '../types/edge'; // the `eg` field that core/edge adds to a closed trade
import { GREET } from './assets';
import { AC, Voice, hush, tick } from './audio';
import { BOUT, boutBusy, boutCreate, boutInviteAccept, boutInviteDecline } from './bouts';
import { emit, on } from './bus';
import { CALLS } from './calls';
import { edgeFmt } from './edge';
import { sgnUsd } from './format';
import { voice } from './player';
import { closeOnServer, closePos, pnl } from './positions';
import { SEAMS } from '../seams';
import { openShare } from './share';
import { watchLayout } from './show';
import { SET, ST, saveSet } from './state';
import { THREAD } from './thread';
import { openTicket } from './ticket';
import { every } from './timers';
import { applyOrient, scanOnce, setTrade, tradeChart } from './trade';
import { closeSheets, go, openSheet, toast } from './ui';

/* ------------------------------------------------------------------ the You screen */

/**
 * A list on the You screen. `pos`: open positions. `calls`: calls you posted. `hist`: closed trades.
 * `lib`: saved Zuby answers and what you follow. `bouts`: your bouts (reached from the Bouts button, not from a tab).
 */
export type YouTab = 'pos' | 'calls' | 'hist' | 'lib' | 'bouts' | 'coins';

/** UI state of the You screen and of the notifications sheet. */
export interface YouState {
  /** The list showing on the phone (the prototype's `youTab`). Wide layouts show every list at once and ignore it. */
  tab: YouTab;
  /** Ids (`Position.id`) of the position rows that are expanded (the prototype's `OPENP`). */
  open: Set<number>;
  /** The notifications listed in the sheet: the newest 20, newest first, as they were when the sheet was opened. */
  notes: ThreadMessage[];
  /** The bout invites listed in the sheet, as they were when the sheet was opened. */
  invites: BoutInvite[];
}

/** The You screen's UI state. Change it through the functions below; each emits `you`. */
export const YOU: YouState = { tab: 'pos', open: new Set(), notes: [], invites: [] };

/** The four tabs on the phone, in order: key and label. */
export const YOU_TABS: [YouTab, string][] = [['pos', 'Positions'], ['calls', 'Calls'], ['hist', 'History'], ['lib', 'Library']];

/** Show a list on the You screen. Emits `you`. */
export function setYouTab(tab: YouTab): void {
  YOU.tab = tab;
  emit('you');
}

/** How many times your calls have been listened to, over every call you posted. */
export const youListens = (): number => CALLS.filter((c) => c.a === 'you').reduce((s, c) => s + c.listens, 0);

/**
 * Your account at a glance, as the header shows it: `eq` is equity in dollars (cash plus the margin and the live
 * profit of every open position), `up` the live profit or loss of the open positions together, `n` how many are open.
 */
export function youEquity(): { eq: number; up: number; n: number } {
  let up = 0, inv = 0;
  ST.positions.forEach((p) => { up += pnl(p).v; inv += p.usd; });
  return { eq: ST.cash + inv + up, up, n: ST.positions.length };
}

/* ------------------------------------------------------------------ position rows */

/** Expand or collapse a position row. Emits `you`. */
export function posToggle(p: Position): void {
  if (YOU.open.has(p.id)) YOU.open.delete(p.id); else YOU.open.add(p.id);
  emit('you');
}
/** Share: open the share sheet for this position (only your own trades can be shared). */
export function posShare(p: Position): void { openShare(p); }
/** Edit (or "Add stop"): open the ticket on its edit step, to move the stop and the take. */
export function posEdit(p: Position): void { openTicket({ pair: p.pair, edit: p }); }
/** Chart: show this position's market on Trade, on the candle length you were last using. */
export function posChart(p: Position): void { setTrade(p.pair, ST.tf); go('trade'); }
/**
 * Close: close the position at the market and say what it made, e.g. `Closed BTC +$12.40 · Edge +8`
 * (the Edge part only when the trade was scored). Returns the closed trade, or null when it was already closed.
 */
export function posClose(p: Position): ClosedTrade | null {
  /* the main app's server (core/seams): the row reads "Closing…" until it has filled, then the same toast */
  if (SEAMS.positions) {
    void closeOnServer(p, 'manual').then((h) => {
      if (h)
        toast(`Closed ${p.pair.s} ${sgnUsd(h.pnl)}${h.eg && h.eg.edge != null ? ' · Edge ' + edgeFmt(h.eg.edge) : ''}`);
    });
    return null;
  }
  const h = closePos(p, 'manual');
  if (!h) return null;
  toast(`Closed ${p.pair.s} ${sgnUsd(h.pnl)}${h.eg && h.eg.edge != null ? ' · Edge ' + edgeFmt(h.eg.edge) : ''}`);
  return h;
}

/** Remove a saved Zuby answer from your Library by its index in `ST.saved`. Emits `you` (and `agent`, so its Save button resets). */
export function unsave(k: number): void {
  ST.saved.splice(k, 1);
  emit('you');
  emit('agent');
}

/* ------------------------------------------------------------------ notifications */

/** How many notifications you had seen the last time you opened the sheet. */
export let NSEEN = 0;
/** Ids of the bout invites you have seen in the sheet. */
export const ISEEN = new Set<number>();

/** Every notification the app posted (the thread's `note` messages), newest first. */
export const notesAll = (): ThreadMessage[] => THREAD.filter((m) => m.who === 'note').slice().reverse();

/** The number on the bell: bout invites you have not seen plus notifications posted since you last opened the sheet. */
export const unseen = (): number => ST.invites.filter((v) => !ISEEN.has(v.id)).length + Math.max(0, notesAll().length - NSEEN);

/** Mark everything seen and take the snapshot the sheet lists. */
function seeNotes(): void {
  const N = notesAll();
  NSEEN = N.length;
  ST.invites.forEach((v) => ISEEN.add(v.id));
  YOU.notes = N.slice(0, 20);
  YOU.invites = ST.invites.slice();
}

/** Open the notifications sheet. Everything in it counts as seen from now on, so the bell clears. Emits `you`. */
export function openNotes(): void {
  seeNotes();
  openSheet('shNotes');
  emit('you');
}

/** Press a button on a notification: the sheet closes, then the button's action runs (a button without one just closes). */
export function noteAct(m: ThreadMessage, i: number): void {
  const x = m.actions && m.actions[i];
  if (!x) return;
  closeSheets();
  if (x.fn) x.fn();
}

/** Decline a bout invite: it leaves `ST.invites` and the sheet lists what is left. Emits `you` and `bout`. */
export function inviteDecline(v: BoutInvite): void {
  /* our server: the answer is the server's, by the invite's id (its list is fetched afresh, so the sheet's copy is never the
     same object: the check below made the button do nothing). 28 Nov 2026 */
  if (SEAMS.bouts) { boutInviteDecline(v.id); return; }
  if (!ST.invites.includes(v)) return;
  ST.invites = ST.invites.filter((x) => x !== v);
  toast('Invite declined');
  openNotes();
  emit('bout');
}

/**
 * Accept a bout invite: the sheet closes and a lobby opens with the host and their other guests, starting in
 * 15 seconds. Refused with a toast while you are already in a bout or a lobby.
 */
export function inviteAccept(v: BoutInvite): void {
  /* our server seats you, by the invite's id (see inviteDecline). 28 Nov 2026 */
  if (SEAMS.bouts) { if (boutBusy()) { toast('Finish the bout you are in first'); return; } closeSheets(); boutInviteAccept(v.id); return; }
  if (!ST.invites.includes(v)) return;
  if (boutBusy()) { toast('Finish the bout you are in first'); return; }
  ST.invites = ST.invites.filter((x) => x !== v);
  closeSheets();
  boutCreate({ host: v.f, friends: [v.f].concat(v.with || []), market: v.market || 'any', rounds: v.rounds, delay: 15, msg: v.msg });
}

/* ------------------------------------------------------------------ settings */

/** The four switches on the settings sheet, in order: key in `SET`, title, and the line under it. */
export const SET_ROWS: [keyof Settings, string, string][] = [
  ['voice', 'Voices', 'Analysts and Zuby speak out loud'],
  ['tick', 'Scroll click', 'A click as each candle passes'],
  ['kronos', 'Zuby on charts', 'Show the forecast when a chart opens'],
  ['vchart', 'Top-down chart', 'Time runs down the screen instead of left to right'],
];

/** Open the settings sheet. */
export function openSettings(): void { openSheet('shSettings'); }

/**
 * Flip one settings switch, save it (`saveSet` emits `set`) and do what that switch does right away:
 * - `voice` off: stop the call that is playing aloud and whatever Zuby is saying.
 * - `kronos`: show or hide the forecast on the Trade chart; when switched on, scan the chart once.
 * - `vchart`: turn the Trade chart (a phone held sideways always gets the left-to-right chart) and lay Live out again.
 * - `tick` on: play one click, so you hear what you switched on.
 */
export function setToggle(k: keyof Settings): void {
  SET[k] = !SET[k];
  saveSet();
  if (k === 'voice' && !SET.voice) { voice.stop(); hush(); }
  if (k === 'kronos') { if (tradeChart) tradeChart.krOn = SET.kronos; if (SET.kronos) scanOnce(); }
  if (k === 'vchart') { applyOrient(); watchLayout(); }
  if (k === 'tick' && SET.tick) tick();
}

/**
 * Sound check: play Zuby's greeting clip for 2.5 seconds and say in a toast which audio engine it went through,
 * or that the browser blocked it.
 */
export async function soundCheck(): Promise<void> {
  const v = new Voice();
  v.load(GREET.src);
  try {
    await v.play(0);
    setTimeout(() => v.stop(), 2500);
    toast(`Playing through ${AC ? 'Web Audio (' + AC.state + ')' : 'the audio element'}. If it's silent, check the ringer switch and volume.`);
  } catch (e) {
    const er = e as { name?: string; message?: string };
    toast('This viewer blocked audio: ' + (er.name || er.message));
  }
}

/**
 * Reset the paper account: no positions, no history, $10,000 in cash. Refused with a toast while you are seated
 * in a bout. Emits `pos` and closes the sheet.
 */
export function resetAccount(): void {
  if (BOUT.on) {
    toast('Finish your bout first');
    return;
  }
  const seam = SEAMS.positions;
  if (seam) {
    void seam.reset().then((ok) => {
      if (ok) {
        closeSheets();
        toast('Paper account reset');
      }
    });
    return;
  }
  ST.positions = [];
  ST.history = [];
  ST.cash = 10000;
  emit('pos');
  closeSheets();
  toast('Paper account reset');
}

/* ------------------------------------------------------------------ start */

/**
 * One turn of the demo audience: each open call you posted gets 0 to 2 more listens and, 15% of the time, one
 * more copy. `init()` runs it every 6 seconds.
 */
export function audienceTick(): void {
  if (SEAMS.calls) return; /* with a server: real listens and copies only (seams.ts) */
  CALLS.forEach((c) => {
    if (c.mine && c.status === 'open') { c.listens += Math.floor(Math.random() * 3); if (Math.random() < .15) c.copies++; }
  });
}

let started = false;
/**
 * Start the You slice: the 6-second audience loop for your own calls, and marking notifications seen whenever the
 * notifications sheet opens (also when something opens it with `openSheet('shNotes')` instead of `openNotes()`).
 */
export function init(): void {
  if (started) return;
  started = true;
  every(6000, audienceTick);
  on('sheet', (id) => { if (id === 'shNotes') { seeNotes(); emit('you'); } });
}
