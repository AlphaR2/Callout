import type { Metadata } from 'next';
import { Clubs } from '@/components/community/clubs';

export const metadata: Metadata = { title: 'Clubs', robots: { index: false, follow: true } };

export default function ClubsPage() {
  return <Clubs />;
}
