import { permanentRedirect } from 'next/navigation';

/* A callout is calling people out to a bout (decided 28 Nov 2026): the bout setup is EarnDuel's, at /new as a bout. */
export default function NewCalloutPage() {
  permanentRedirect('/new?bout=1');
}
