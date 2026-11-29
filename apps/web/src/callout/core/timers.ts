/**
 * Module-level loops. Logic modules register their loops here instead of calling setInterval at import time,
 * so the engine can be started once on the client (`startCallout`) and stopped in tests (`stopTimers`).
 */
const ids: ReturnType<typeof setInterval>[] = [];
/** Run `fn` every `ms` milliseconds until `stopTimers()`. */
export function every(ms: number, fn: () => void): void { ids.push(setInterval(fn, ms)); }
/** Stop every loop registered with `every`. */
export function stopTimers(): void { ids.splice(0).forEach(clearInterval); }
