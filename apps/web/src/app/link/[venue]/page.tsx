import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LinkCallback } from '@/components/guest/venue/link-callback';

export const metadata: Metadata = { title: 'Linking', robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Where a venue's /link page sends the player back (the redirect address registered with it): /link/<venue>?code&state. */
export default function Link({ params, searchParams }: PageProps<'/link/[venue]'>) {
  return (
    <Suspense fallback={<main className="fixed inset-0 bg-ink-950" />}>
      {Promise.all([params, searchParams]).then(([{ venue }, q]) => (
        <LinkCallback venue={venue} code={one(q.code)} state={one(q.state)} error={one(q.error)} />
      ))}
    </Suspense>
  );
}
