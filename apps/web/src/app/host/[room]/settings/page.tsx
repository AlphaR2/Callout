import type { Metadata } from 'next';
import { SettingsStep } from '@/components/host/settings-step';

/* the room loads in the browser with the host's token, so this page cannot be rendered ahead of a navigation: it is
   allowed to wait (its loading screen shows meanwhile) */
export const instant = false;
export const metadata: Metadata = { title: 'Contest settings' };

export default function SettingsPage() {
  return <SettingsStep />;
}
