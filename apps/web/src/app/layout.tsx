import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'EarnDuel', template: '%s · EarnDuel' },
  description: 'Live trading contests, hosted and broadcast.',
};
export const viewport: Viewport = {
  themeColor: '#0B0C0E',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

/* the two faces every screen draws first */
const PRELOAD = ['/fonts/Geist-Regular.ttf', '/fonts/Unbounded-Bold.ttf'];

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {PRELOAD.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/ttf" crossOrigin="anonymous" />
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
      </body>
    </html>
  );
}
