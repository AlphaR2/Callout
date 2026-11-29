'use client';
import { useEffect } from 'react';
import '@/callout/styles/fonts.css';
import '@/callout/styles/callout.css';
import { CalloutApp } from '@/callout/shared/CalloutApp';
import { installDebug } from '@/callout/debug';

/**
 * The founder's demo page (callout-lib/src/app/page.tsx + Debug.tsx), mounted inside our app so the parity check sees
 * our global styles, fonts and providers around his library. `installDebug()` puts the engine on `window.CO`, which the
 * parity recipes drive; it exists only on this test-build page.
 * The box is fixed to the viewport (his demo body is 100dvh with no scroll) so our root layout cannot change its size.
 */
export function ParityHarness() {
  useEffect(() => {
    installDebug();
  }, []);
  return (
    <main style={{ position: 'fixed', inset: 0, width: '100vw', height: '100dvh', background: '#0B0C0E' }}>
      <CalloutApp />
    </main>
  );
}
