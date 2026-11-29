import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { StageBadge } from '@/components/site/stage-badge';

export const metadata: Metadata = {
  title: { default: 'Callout', template: '%s · Callout' },
  description: 'Call it. Prove it.',
};
export const viewport: Viewport = {
  themeColor: '#0B0C0E',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

/* the two faces every screen draws first */
const PRELOAD = ['/fonts/kit/geist-400.woff2', '/fonts/kit/unbounded-700.woff2'];

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {PRELOAD.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[var(--ed-z-critical)] focus:rounded-lg focus:bg-volt focus:px-4 focus:py-2 focus:text-ink-950"
        >
          Skip to the content
        </a>
        <Providers>{children}</Providers>
        <StageBadge />
      </body>
    </html>
  );
}
