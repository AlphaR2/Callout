import type { Metadata } from 'next';
import { PassesStep } from '@/components/host/passes-step';

export const metadata: Metadata = { title: 'Passes' };

export default function PassesPage() {
  return <PassesStep />;
}
