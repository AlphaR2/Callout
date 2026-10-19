'use client';
// At the end of a show, a guest keeps their result on an account: signed in, one press links the pass to them; signed
// out, they sign in (or make an account) and come back to this pass to press it. A pass is kept by one account.
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { z } from 'zod';
import type { inviteView } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { refreshAccount } from '@/lib/account';
import { api, data, messageOf } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { useMeQuery } from '@/store/api';

export function KeepResult({ v, token }: { v: z.infer<typeof inviteView>; token: string }) {
  const me = useMeQuery();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  if (!v.pass.seat) return null;
  if (v.pass.mine)
    return (
      <Card as="div" className="flex flex-wrap items-center justify-between gap-3 border-long/40 p-4">
        <span className="flex items-center gap-2 text-[15px]">
          <Check className="size-4 text-long" aria-hidden /> This result is kept on your account.
        </span>
        <Button asChild size="sm">
          <Link href="/home">Your rooms</Link>
        </Button>
      </Card>
    );
  /* kept by someone else: nothing to offer here */
  if (v.pass.kept) return null;

  const keep = async () => {
    setBusy(true);
    try {
      await data(api.keepResult({ params: { token }, body: {} }), 200);
      refreshAccount(dispatch);
      toast.ok('Result kept', 'It is on your account now.');
    } catch (e) {
      toast.error('Could not keep the result', messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="div" className="flex flex-col gap-3 border-ink-500 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold">Keep this result</span>
        <span className="text-[14px] text-ink-300">
          {me.data
            ? `Add it to your account (${me.data.profile.handle ? '@' + me.data.profile.handle : me.data.profile.displayName}).`
            : 'Sign in or create an account to keep it, and every result after it.'}
        </span>
      </div>
      <div className="flex justify-end">
        {me.data ? (
          <Button variant="primary" onClick={() => void keep()} loading={busy}>
            Keep it
          </Button>
        ) : (
          <Button asChild variant="primary">
            <Link href={'/signin?next=' + encodeURIComponent('/pass/' + token)}>Sign in to keep it</Link>
          </Button>
        )}
      </div>
    </Card>
  );
}
