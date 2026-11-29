import type { Metadata } from 'next';
import { Landing } from '@/components/landing/landing';

export const metadata: Metadata = {
  title: { absolute: 'Callout · Call it. Prove it.' },
  description:
    'Trade live markets with paper money, make your calls in public, and let the score prove who’s right. Follow graded analysts, ask Zuby, and call out your friends to a bout.',
  openGraph: {
    title: 'Callout · Call it. Prove it.',
    description: 'Make your calls in public and let the score prove who’s right. Paper money on live markets.',
    type: 'website',
    siteName: 'Callout',
  },
  twitter: { card: 'summary_large_image' },
};

/** The landing page. Signed-in people are sent on to Callout (/trade) before it draws (proxy.ts). */
export default function Home() {
  return <Landing />;
}
