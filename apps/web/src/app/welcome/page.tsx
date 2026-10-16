import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Welcome } from '@/components/account/welcome';

export const metadata: Metadata = { title: 'Welcome', robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** The first sign-in's step: a name, a handle, 18+ and the terms. */
export default function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
  return (
    <Suspense fallback={<main className="flex-1 bg-ink-950" />}>
      {searchParams.then((q) => (
        <Welcome next={one(q.next)} />
      ))}
    </Suspense>
  );
}
