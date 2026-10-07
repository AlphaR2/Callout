import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { WatchPage } from '@/components/watch/watch-page';

export const metadata: Metadata = { title: 'Watch' };

export default function Watch({ params }: PageProps<'/w/[room]'>) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-8 aspect-video w-full max-w-5xl" />}>
      {params.then(({ room }) => (
        <WatchPage roomId={room} />
      ))}
    </Suspense>
  );
}
