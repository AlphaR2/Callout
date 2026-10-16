import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewCallout } from '@/components/callouts/new-callout';

export const metadata: Metadata = { title: 'Call someone out', robots: { index: false, follow: false } };

export default function NewCalloutPage() {
  /* the form reads ?to= in the browser */
  return (
    <Suspense>
      <NewCallout />
    </Suspense>
  );
}
