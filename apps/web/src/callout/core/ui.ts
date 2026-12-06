/**
 * The UI store: which view is showing, which sheet is open, the layout mode, the Zuby panel and the toast.
 * Framework-free. Logic modules call `go`, `openSheet`, `closeSheets` and `toast`; React reads `UI` through `useUI()`.
 * (Prototype: VIEWS / MODE / LAND / ZOPEN / go / openSheet / closeSheets / toast in ui1.js and core.js.)
 */
import { emit } from './bus';

/** A full-screen view. `analyst` and `calls` belong to the Trade tab, `bout` to the You tab. */
export type ViewId = 'calls' | 'analyst' | 'trade' | 'live' | 'you' | 'bout';
/** A bottom tab. */
export type TabId = 'trade' | 'live' | 'you';
/** Layout mode. s: phone, one view and a bottom bar. m: a side rail. l: side rail plus a right dock. */
export type Mode = 's' | 'm' | 'l';
/** Every sheet. The id is also the DOM id, which the stylesheet uses. */
export type SheetId =
  | 'shTicket' | 'shAssets' | 'shTf' | 'shShare' | 'shChat' | 'shSettings' | 'shNotes'
  | 'shAlert' | 'shEdge' | 'shBoards' | 'shPool' | 'shWallet' | 'shCom' | 'shDesk' | 'shPred';

export interface UIState {
  view: ViewId;
  mode: Mode;
  /** phone held sideways: only the chart and Live are allowed */
  land: boolean;
  /** the Zuby panel is open */
  zopen: boolean;
  sheet: SheetId | null;
  /** 'chat' when the right dock holds the Live chat (mode l, Live view) */
  dock: '' | 'chat';
  toast: string;
  toastOn: boolean;
  /** extra class names on the app root, switched by `setRootClass` (the reel uses `pmedia` and `watching`) */
  cls: Record<string, boolean>;
}
export const UI: UIState = { view: 'trade', mode: 's', land: false, zopen: false, sheet: null, dock: '', toast: '', toastOn: false, cls: {} };

/** True on the two wide layouts (side rail). */
export const WIDE = (): boolean => UI.mode !== 's';
/** Which bottom tab a view belongs to. */
export const tabOf = (v: ViewId): TabId => (v === 'analyst' || v === 'calls' ? 'trade' : v === 'bout' ? 'you' : v);

/** Is this view on screen? On wide layouts the calls reel sits beside the chart, so Trade is showing too. */
export function showing(v: ViewId | 'agent'): boolean {
  if (v === 'trade') return UI.view === 'trade' || (WIDE() && UI.view === 'calls');
  if (v === 'agent') return UI.zopen;
  return UI.view === v;
}
function sync(): void {
  UI.dock = UI.mode === 'l' && UI.view === 'live' ? 'chat' : '';
  emit('ui');
  emit('dock');
}
/** Change view. `go('agent')` opens the Zuby panel instead. */
export function go(v: ViewId | 'agent'): void {
  if (UI.land && v !== 'trade') return;
  if (v === 'agent') { zuby(true); return; }
  UI.view = v;
  sync();
  emit('view', v);
}
/** Open a sheet. Only one is open at a time. */
export function openSheet(id: SheetId): void {
  if (!WIDE() && UI.zopen) zuby(false);
  UI.sheet = id;
  emit('ui');
  emit('sheet', id);
}
/** Close whatever sheet is open. */
export function closeSheets(): void {
  emit('sheetsWillClose');
  if (UI.sheet == null) { emit('ui'); return; }
  UI.sheet = null;
  emit('ui');
  emit('sheet', null);
}
let toastT: ReturnType<typeof setTimeout> | undefined;
/** Show a short message at the bottom of the screen for 2.4 s. */
export function toast(t: string): void {
  UI.toast = t;
  UI.toastOn = true;
  emit('toast');
  clearTimeout(toastT);
  toastT = setTimeout(() => { UI.toastOn = false; emit('toast'); }, 2400);
}
/** Open, close or toggle the Zuby panel. */
export function zuby(open?: boolean): void {
  UI.zopen = open == null ? !UI.zopen : open;
  sync();
  emit('zuby', UI.zopen);
}
/**
 * Work out the layout mode from the size of the Callout root element.
 * s below 760 px wide, m from 760, l from 1180 (both need 541 px of height). A short landscape phone is `land`.
 */
export function applyMode(w: number, h: number): void {
  const m: Mode = w >= 1180 && h >= 541 ? 'l' : w >= 760 && h >= 541 ? 'm' : 's';
  const land = w > h && h <= 520;
  const changed = m !== UI.mode || land !== UI.land;
  UI.mode = m;
  UI.land = land;
  if (land && UI.view !== 'trade' && UI.view !== 'live') UI.view = 'trade';
  if (!changed) return;
  if (UI.sheet) closeSheets();
  sync();
  emit('mode', m);
  emit('view', UI.view);
}
/** Switch an extra class on the app root element (`#app`). */
export function setRootClass(name: string, onOff: boolean): void {
  if (!!UI.cls[name] === onOff) return;
  UI.cls[name] = onOff;
  emit('ui');
}
