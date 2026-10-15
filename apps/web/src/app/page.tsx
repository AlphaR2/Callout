import type { Metadata } from 'next';
import { Landing } from '@/components/landing/landing';

export const metadata: Metadata = {
  title: { absolute: 'EarnDuel · Live trading contests, on air' },
  description:
    'Host a room, hand out boarding passes, ring the bell. Traders go head-to-head on live markets with paper money, broadcast live.',
  openGraph: {
    title: 'EarnDuel · Trade head-to-head. On air.',
    description: 'Live trading contests, hosted and broadcast. Paper money on live markets.',
    type: 'website',
    siteName: 'EarnDuel',
  },
  twitter: { card: 'summary_large_image' },
};

/** The landing page. Signed-in people are sent on to /home before it draws (proxy.ts). */
export default function Home() {
  return <Landing />;
}
