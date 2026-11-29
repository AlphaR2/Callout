/**
 * The event bus. Every module talks through it, and React re-renders from it (see react/hooks.ts).
 * Same contract as the prototype's `on` / `emit`, typed.
 */
export interface BusEvents {
  /** the market moved (every 250 ms) */
  tick: void;
  /** the call player advanced (every 80 ms while playing) */
  ptick: void;
  /** the call player loaded, played, paused or ended */
  player: void;
  /** positions or cash changed */
  pos: void;
  /** a paper trade closed (payload: the closed trade) */
  closed: unknown;
  /** a call settled: target, stop, expiry or closed early (payload: the call) */
  callClosed: unknown;
  /** a position opened / closed inside a bout (payload: the position / closed trade) */
  boutOpened: unknown;
  boutClosed: unknown;
  /** bout state changed: seated, round, bell, left */
  bout: void;
  /** a message was added to the Zuby thread (payload: the message) */
  post: unknown;
  /** unread count changed */
  unread: void;
  /** alert list changed */
  alerts: void;
  /** the view changed (payload: the new view id) */
  view: string;
  /** layout mode changed: 's' phone, 'm' rail, 'l' rail + dock */
  mode: string;
  /** your own bout room changed */
  room: void;
  /** the right dock changed */
  dock: void;
  /** Zuby graded one of its forecasts */
  krGraded: unknown;
  /** coin balance moved */
  coins: void;
  /** UI store changed: view, sheet, mode, Zuby panel */
  ui: void;
  /** a sheet opened (payload: its id) or all sheets closed (null) */
  sheet: string | null;
  /** all sheets are about to close: stop recorders, drop drafts */
  sheetsWillClose: void;
  /** the toast text changed */
  toast: void;
  /** the Zuby panel opened or closed (payload: open) */
  zuby: boolean;
  /** settings changed */
  set: void;
  /** the Trade screen should repaint: market, candle length, selection, pinned call */
  trade: void;
  /** the Trade side panel (the read, callers' lean, order panel) should repaint */
  side: void;
  /** the rail's items changed */
  tape: void;
  /** the order ticket changed (any field or step) */
  ticket: void;
  /** a call was posted (the reel and the read pick it up) */
  calls: void;
  /** the You screen should repaint (tab, open row) */
  you: void;
  /** the boards sheet changed tab */
  boards: void;
  /** the back / fade sheet changed (amount, call, a bet placed) */
  pool: void;
  /** the reel changed: slide, filter, comments */
  reel: void;
  /** the Live chat changed: a message, a prediction, the stake */
  chat: void;
  /** the Live stage controls should repaint (seat, show list, layout) */
  live: void;
  /** the Live show in view changed (payload: the show) */
  show: unknown;
  /** the Zuby panel should repaint: input, microphone, header */
  agent: void;
  /** the Zuby thread changed (a message added, a step shown, an answer saved) */
  thread: void;
}
type Handler<T> = (data: T) => void;
const BUS: Record<string, Handler<any>[]> = {};

/** Subscribe. Returns a function that unsubscribes. */
export function on<K extends keyof BusEvents>(name: K, fn: Handler<BusEvents[K]>): () => void;
export function on(name: string, fn: Handler<any>): () => void;
export function on(name: string, fn: Handler<any>): () => void {
  (BUS[name] = BUS[name] || []).push(fn);
  return () => off(name, fn);
}
export function off(name: string, fn: Handler<any>): void {
  const l = BUS[name];
  if (!l) return;
  const i = l.indexOf(fn);
  if (i >= 0) l.splice(i, 1);
}
export function emit<K extends keyof BusEvents>(name: K, ...data: BusEvents[K] extends void ? [] : [BusEvents[K]]): void;
export function emit(name: string, data?: unknown): void;
export function emit(name: string, data?: unknown): void {
  const l = BUS[name];
  if (!l) return;
  for (const f of l.slice()) f(data);
}
