import type { Metadata, Viewport } from 'next';
import { ParityHarness } from './harness';

/* Test build only: this file is a page only when the app is built with CALLOUT_PARITY=1 (see next.config.ts). */

export const metadata: Metadata = { title: 'Callout parity', robots: { index: false, follow: false } };

/** The founder's own viewport for the library's demo page (callout-lib/src/app/layout.tsx), so layouts match. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0B0C0E',
};

/** The Callout library on its simulation, driven by the parity check (`pnpm --filter @earnduel/web parity`). */
export default function CalloutParityPage() {
  return <ParityHarness />;
}
