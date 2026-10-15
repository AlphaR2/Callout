import type { Metadata } from 'next';
import { MySeries } from '@/components/community/series';

export const metadata: Metadata = { title: 'Series', robots: { index: false, follow: false } };

export default function SeriesPage() {
  return <MySeries />;
}
