import type { Metadata } from 'next';
import { Notifications } from '@/components/notifications/notifications';

export const metadata: Metadata = { title: 'Notifications', robots: { index: false, follow: false } };

export default function NotificationsPage() {
  return <Notifications />;
}
