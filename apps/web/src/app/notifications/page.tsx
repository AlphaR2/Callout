import { redirect } from 'next/navigation';

/** The old notifications page is retired (29 Nov 2026): his notes sheet in You has them (next.config sends /notifications
 *  there; this is its fallback). The old page is in `_retired/notifications`. */
export default function NotificationsPage() {
  redirect('/you?sheet=notes');
}
