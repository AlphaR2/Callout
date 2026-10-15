import type { Metadata } from 'next';
import { Feed } from '@/components/community/feed';

export const metadata: Metadata = { title: 'Feed', robots: { index: false, follow: false } };

export default function FeedPage() {
  return <Feed />;
}
