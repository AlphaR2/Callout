import { redirect } from 'next/navigation';

/** /me was the account's first page; the dashboard (/home) is it now. */
export default function MePage() {
  redirect('/home');
}
