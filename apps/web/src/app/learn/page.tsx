import type { Metadata } from 'next';
import { Lessons } from '@/components/ladder/learn';

export const metadata: Metadata = { title: 'Learn', robots: { index: false, follow: true } };

export default function LearnPage() {
  return <Lessons />;
}
