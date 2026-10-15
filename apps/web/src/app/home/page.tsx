import type { Metadata } from 'next';
import { Dashboard } from '@/components/account/dashboard';

export const metadata: Metadata = { title: 'Producer', robots: { index: false, follow: false } };

/** The signed-in producer's dashboard: start a contest, continue one, every room on the account. */
export default function HomePage() {
  return <Dashboard />;
}
