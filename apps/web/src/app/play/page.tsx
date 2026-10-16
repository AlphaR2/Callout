import type { Metadata } from 'next';
import { PlayPage } from '@/components/play/play-page';

export const metadata: Metadata = { title: 'Play', robots: { index: false, follow: false } };

export default function Play() {
  return <PlayPage />;
}
