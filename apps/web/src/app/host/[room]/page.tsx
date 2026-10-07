import type { Metadata } from 'next';
import { HostConsole } from '@/components/host/console';

export const metadata: Metadata = { title: 'Console' };

export default function ConsolePage() {
  return <HostConsole />;
}
