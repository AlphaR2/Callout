import type { Metadata } from 'next';
import { ToConsole } from '@/components/host/to-console';

/* Go live is in the console now (the founder's V7: the doors and the bell live there); old links land there */
export const instant = false;
export const metadata: Metadata = { title: 'Go live' };

export default function GoLivePage() {
  return <ToConsole />;
}
