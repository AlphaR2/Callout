import type { Metadata } from 'next';
import { ClubPage } from '@/components/community/club-page';

export const metadata: Metadata = { title: 'Club', robots: { index: false, follow: true } };

export default function ClubRoute({ params }: PageProps<'/c/[slug]'>) {
  return params.then(({ slug }) => <ClubPage slug={slug} />);
}
