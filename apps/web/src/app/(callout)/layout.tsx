import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { CalloutHome } from './callout-home';

/* the app's own name, not the site's "… · Callout" template (which would read "Callout · Callout"); a page adds its own */
export const metadata: Metadata = {
  title: { default: 'Callout', template: '%s · Callout' },
  robots: { index: false, follow: false },
};

/** The founder's own viewport for his app (no pinch zoom, the full screen on phones with a notch). */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0B0C0E',
};

/**
 * Callout: the founder's Trade, Live and You, on our server (signed in: the front door sends anyone else to sign in).
 * His app is one screen that switches views in memory, so it lives here, in the layout every Callout route shares: it
 * mounts once and stays as you move between addresses. Each route's page is empty; lib/callout/routes.ts takes his app
 * to the address, and the address to wherever his app goes.
 */
export default function CalloutLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CalloutHome />
      {children}
    </>
  );
}
