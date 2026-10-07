import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GuestPass } from '@/components/guest/guest-pass';
import { Skeleton } from '@/components/ui/misc';

export const metadata: Metadata = { title: 'Your boarding pass', robots: { index: false, follow: false } };

/** An invitee's pass: the token in the address is their capability, so the page is never indexed. */
export default function PassPage({ params }: PageProps<'/pass/[token]'>) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="aspect-[1650/600] w-full" />
        </div>
      }
    >
      {params.then(({ token }) => (
        <GuestPass token={token} />
      ))}
    </Suspense>
  );
}
