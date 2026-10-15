import type { Metadata } from 'next';
import { LadderPage } from '@/components/ladder/ladder-page';

export const metadata: Metadata = { title: 'Ladder', robots: { index: false, follow: false } };

export default function Ladder() {
  return <LadderPage />;
}
