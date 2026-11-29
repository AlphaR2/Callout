import { permanentRedirect } from 'next/navigation';

/** The producer's dashboard is retired (29 Nov 2026): You is the dashboard, and a contest is made from You › New bout.
 *  The address stays so old links and bookmarks land there. The old page is in `_retired/console`. */
export default function ConsolePage() {
  permanentRedirect('/you');
}
