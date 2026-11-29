import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewContest } from '@/components/host/new-contest';

export const metadata: Metadata = { title: 'New bout' };

export default function NewContestPage() {
  /* the setup reads ?bout= (a bout or a solo session from You) in the browser */
  return (
    <Suspense>
      <NewContest />
    </Suspense>
  );
}
