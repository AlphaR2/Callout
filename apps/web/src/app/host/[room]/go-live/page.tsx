import type { Metadata } from 'next';
import { GoLiveStep } from '@/components/host/golive-step';

export const metadata: Metadata = { title: 'Go live' };

export default function GoLivePage() {
  return <GoLiveStep />;
}
