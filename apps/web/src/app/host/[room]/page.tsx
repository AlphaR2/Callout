import type { Metadata } from 'next';
import { HostConsole } from '@/components/host/console';

/* the room loads in the browser with the host's token, so this page cannot be rendered ahead of a navigation: it is
   allowed to wait (its loading screen shows meanwhile) */
export const instant = false;
export const metadata: Metadata = { title: 'Console' };

export default function ConsolePage() {
  return <HostConsole />;
}
