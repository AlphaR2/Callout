import type { Metadata } from 'next';
import { Leaderboard } from '@/components/leaderboard/leaderboard';

export const metadata: Metadata = {
  title: 'Leaderboard',
  description:
    'The best traders on EarnDuel: skill rating and this season’s points, from contests against other people.',
  robots: { index: false, follow: true },
};

export default function LeaderboardPage() {
  return <Leaderboard />;
}
