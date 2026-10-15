import type { Metadata } from 'next';
import { Settings } from '@/components/account/settings';

export const metadata: Metadata = { title: 'Settings', robots: { index: false, follow: false } };

export default function SettingsPage() {
  return <Settings />;
}
