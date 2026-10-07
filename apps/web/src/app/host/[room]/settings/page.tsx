import type { Metadata } from 'next';
import { SettingsStep } from '@/components/host/settings-step';

export const metadata: Metadata = { title: 'Contest settings' };

export default function SettingsPage() {
  return <SettingsStep />;
}
