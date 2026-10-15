import type { Metadata } from 'next';
import { SeriesPage } from '@/components/community/series';

export const metadata: Metadata = { title: 'Series', robots: { index: false, follow: true } };

export default function SeriesRoute({ params }: PageProps<'/s/[slug]'>) {
  return params.then(({ slug }) => <SeriesPage slug={slug} />);
}
