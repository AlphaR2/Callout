'use client';
// Something on a page broke while drawing: say so plainly and offer to try again (the show itself runs on the server, so
// nothing about it is lost).
import * as Sentry from '@sentry/browser';
import Link from 'next/link';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Mark } from '@/components/ui/misc';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  /* a screen that broke while drawing is reported (when error reporting is on): this boundary is where it lands */
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <Mark size={40} />
      <h1 className="font-display text-[28px] leading-tight font-bold">This screen hit a problem</h1>
      <p className="text-[15px] text-ink-300">
        Nothing in the show was lost: it runs on the server. Try the screen again, or go back to the start.
      </p>
      <div className="flex gap-3">
        <Button variant="primary" onClick={() => reset()}>
          Try again
        </Button>
        <Link href="/" className="inline-flex h-10 items-center rounded-xl border border-ink-700 px-4 font-semibold">
          Start screen
        </Link>
      </div>
    </main>
  );
}
