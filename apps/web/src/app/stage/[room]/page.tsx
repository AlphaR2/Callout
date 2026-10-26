import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StagePage } from '@/components/stage/stage-page';

export const metadata: Metadata = { title: 'Program', robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** The broadcast page Egress records: /stage/<room>?st=<stage capability>&url=<LiveKit>&token=<recorder token>. */
export default function Stage({ params, searchParams }: PageProps<'/stage/[room]'>) {
  return (
    <Suspense fallback={<main className="fixed inset-0 bg-ink-950" />}>
      {Promise.all([params, searchParams]).then(([{ room }, q]) => (
        <StagePage
          roomId={room}
          live={one(q.st) ?? one(q.live)}
          lkUrl={one(q.url)}
          lkToken={one(q.token)}
          bench={one(q.bench) === '1'}
        />
      ))}
    </Suspense>
  );
}
