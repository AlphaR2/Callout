import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignIn } from '@/components/account/sign-in';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Sign in or create an account: email code, or Google. `next`: where to go after (a path on this site). */
export default function SignInPage({ searchParams }: PageProps<'/signin'>) {
  return (
    <Suspense fallback={<main className="flex-1 bg-ink-950" />}>
      {searchParams.then((q) => (
        <SignIn next={one(q.next)} error={one(q.error)} />
      ))}
    </Suspense>
  );
}
