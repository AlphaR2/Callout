import type { Metadata } from 'next';
import { AdminApp } from '@/components/admin/admin-app';

/* the operator's page: not for search engines, and not linked from anywhere */
export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminApp />;
}
