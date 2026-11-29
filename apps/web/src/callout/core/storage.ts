/**
 * Small persistent settings in the browser's localStorage, stored as JSON under the key prefix `v2_`.
 * (Prototype: `store` in engine.js.) Safe everywhere: on the server, in private mode or when storage is full
 * or blocked, `get` returns the fallback and `set` does nothing. Neither ever throws.
 */
import { SEAMS } from '../seams';

export interface Store {
  /**
   * Read the value saved under `k`. Returns `d` when nothing is saved, when the saved text is not valid JSON
   * or when localStorage is not available.
   */
  get<T>(k: string, d: T): T;
  get<T = unknown>(k: string): T | undefined;
  /** Save `v` (anything JSON can hold) under `k`. Fails silently. */
  set(k: string, v: unknown): void;
}

/** The one store. Keys in use: `set` (settings), `follows`, `coins`, `seen`. */
export const store: Store = {
  get<T>(k: string, d?: T): T | undefined {
    /* the main app's server: the person's profile (seams.ts) */
    if (SEAMS.store) {
      const v = SEAMS.store.get(k);
      return v === undefined ? d : (v as T);
    }
    try {
      const v = localStorage.getItem('v2_' + k);
      return v == null ? d : (JSON.parse(v) as T);
    } catch (e) {
      return d;
    }
  },
  set(k: string, v: unknown): void {
    if (SEAMS.store) {
      SEAMS.store.set(k, v);
      return;
    }
    try {
      localStorage.setItem('v2_' + k, JSON.stringify(v));
    } catch (e) { /* storage missing, blocked or full: carry on without it */ }
  },
};
