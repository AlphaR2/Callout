import type { Metadata } from 'next';
import { NewContest } from '@/components/host/new-contest';

export const metadata: Metadata = { title: 'New contest' };

export default function NewContestPage() {
  return <NewContest />;
}
