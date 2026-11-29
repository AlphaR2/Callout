import type { ReactNode } from 'react';
import { act } from '@testing-library/react';
import { startCallout } from '@/callout/core/start';
import { stopTimers } from '@/callout/core/timers';

let booted = false;
/**
 * Start the Callout engine once for this test file: seeds the market, the calls and the demo account,
 * then stops every loop so nothing moves unless the test moves it.
 */
export function boot(): void {
  if (!booted) { startCallout(); booted = true; }
  stopTimers();
}
/** Wrap a component the way the app does: inside the `.callout .app` root, with the engine started. */
export function TestProvider({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  boot();
  return <div className="callout"><div className={'app' + (wide ? ' wide l' : '')} id="app">{children}</div></div>;
}
/** Let pending effects and bus-driven re-renders settle. */
export async function flush(ms = 0): Promise<void> {
  await act(async () => { await new Promise((r) => setTimeout(r, ms)); });
}
