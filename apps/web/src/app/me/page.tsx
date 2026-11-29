import { redirect } from 'next/navigation';

/** /me was the account's first page: it opens You in the Callout app now (27 Nov 2026). /console was retired (29 Nov 2026): You is the dashboard. */
export default function MePage() {
  redirect('/you');
}
