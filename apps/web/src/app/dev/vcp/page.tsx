import { notFound } from 'next/navigation';
import { VcpHarness } from '@/components/dev/vcp-harness';

/** Development only: EarnDuel's side of a venue iframe, against a stand-in widget that speaks VCP 1.0. 404 in production. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <VcpHarness />;
}
