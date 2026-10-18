import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ShowPage } from '@/components/duels/show-page';
import { Skeleton } from '@/components/ui/misc';

export const metadata: Metadata = { title: 'Show' };

export default function Show({ params }: PageProps<'/s/[room]'>) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-8 h-64 w-full max-w-3xl" />}>
      {params.then(({ room }) => (
        <ShowPage roomId={room} />
      ))}
    </Suspense>
  );
}
