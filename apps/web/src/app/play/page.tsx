import { redirect } from 'next/navigation';

/** The old Play page is retired (29 Nov 2026): next.config sends /play to You › Bouts; this is its fallback.
 *  The old page is in `_retired/play`. */
export default function PlayPage() {
  redirect('/you/bouts');
}
