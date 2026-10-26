import type { Metadata } from 'next';
import { AdminInvite } from '@/components/admin/invite';

/* where an invited admin sets their passcode: not for search engines, and not linked from anywhere */
export const metadata: Metadata = { title: 'Admin invite', robots: { index: false, follow: false } };

export default function AdminInvitePage() {
  return <AdminInvite />;
}
