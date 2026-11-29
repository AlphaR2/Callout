/**
 * Settings and the app state: the two mutable objects every other module reads.
 * (Prototype: `SET`, `saveSet`, `ST` in core.js. `ST.view` moved to `UI.view` in core/ui.)
 */
import type { AppState, Settings } from '../types/core';
import { emit } from './bus';
import { PAIRS } from './market';
import { store } from './storage';
import { SEAMS } from '../seams';

/** The settings switches. Holds the defaults until `init()` loads what the browser saved. */
export const SET: Settings = { voice: true, tick: true, kronos: true, vchart: false };

/** Save the settings in the browser and tell the UI (`set` event). Call it after changing `SET`. */
export const saveSet = (): void => {
  store.set('set', SET);
  emit('set');
};

/**
 * The app state. Mutate it in place and `emit` the matching event (`pos`, `room`, `unread`, ...).
 * Starts as a fresh $10,000 paper account on the first pair; core/positions seeds the demo trades.
 * Only the fields core.js owned are set here. Fields that other slices add to `AppState` are set by their own `init()`.
 */
export const ST = {
  cash: 10000, positions: [], history: [], posId: 0,
  follows: new Set(['chart_witch']), coins: new Set(['BTC', 'SOL']),
  pair: PAIRS[0], tf: '1m', pinned: null, room: null, unread: 0, wantPlay: false, parked: null,
  invites: [], bouts: [], saved: [], posts: [],
} as unknown as AppState; // a cast, not an annotation: other slices add their own fields to AppState and set them in their init()

let started = false;
/** Replace the contents of a set without replacing the set itself (other modules may hold on to it). */
function refill(target: Set<string>, values: unknown): void {
  if (!Array.isArray(values)) return;
  target.clear();
  for (const v of values) target.add(String(v));
}

/**
 * Load what the browser saved: the settings (`set`), the analysts you follow (`follows`) and your favourite
 * coins (`coins`). Nothing touches localStorage before this runs.
 */
export function init(): void {
  if (started) return;
  started = true;
  if (!ST.pair) ST.pair = PAIRS[0];
  /* with a server, the scroll click starts off; you turn it on in Settings (Daniel, 27 Nov 2026; docs/CALLOUT.md) */
  Object.assign(SET, SEAMS.store ? { tick: false } : {}, store.get('set', {}) as Partial<Settings>);
  refill(
    ST.follows,
    store.get('follows', SEAMS.calls ? [] : ['chart_witch']),
  ); /* with a server: no made-up analyst (seams.ts) */
  refill(ST.coins, store.get('coins', ['BTC', 'SOL']));
}
