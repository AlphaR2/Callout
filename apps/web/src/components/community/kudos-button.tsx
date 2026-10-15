'use client';
// "Well played" on a finished result: a count and, for someone else's result, a button to give or take back one. The server
// decides who may (never your own, never a private profile's, never an open position); a refusal shows as a toast.
import { ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAppDispatch } from '@/store';
import { rest, useMeQuery } from '@/store/api';
import { useRouter } from 'next/navigation';

export function KudosButton({
  room,
  handle,
  count,
  gave,
  can,
}: {
  room: string;
  handle: string;
  count: number;
  gave: boolean;
  /** someone else's finished result: a button; otherwise only the count */
  can: boolean;
}) {
  const me = useMeQuery();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const label = count === 1 ? '1 well played' : `${count} well played`;
  if (!can)
    return count > 0 ? (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-500">{label}</span>
    ) : null;
  async function toggle() {
    if (!me.data) return router.push('/signin?next=' + encodeURIComponent(window.location.pathname));
    setBusy(true);
    try {
      const params = { room: room as never, handle };
      if (gave) await data(api.removeKudos({ params, body: {} }), 200);
      else await data(api.giveKudos({ params, body: {} }), 200);
      dispatch(rest.util.invalidateTags(['Profile']));
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={gave}
      aria-label={gave ? `Take back well played (${label})` : `Say well played (${label})`}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-[13px] font-semibold transition-colors disabled:opacity-60',
        gave
          ? 'border-signal bg-signal/10 text-signal'
          : 'border-ink-700 text-ink-300 hover:border-ink-500 hover:text-paper',
      )}
    >
      <ThumbsUp className="size-3.5" aria-hidden /> {count > 0 ? count : 'Well played'}
    </button>
  );
}
