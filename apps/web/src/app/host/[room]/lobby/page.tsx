import type { Metadata } from 'next';
import { PassesStep } from '@/components/host/passes-step';

/* the room loads in the browser with the host's token, so this page cannot be rendered ahead of a navigation: it is
   allowed to wait (its loading screen shows meanwhile) */
export const instant = false;
export const metadata: Metadata = { title: 'Lobby' };

export default function LobbyPage() {
  return <PassesStep view="lobby" />;
}
