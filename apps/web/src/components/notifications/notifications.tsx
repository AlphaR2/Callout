'use client';
// /notifications: what happened to this person (a callout, an answer, a reminder, a result), newest first. Each leads to its
// page; opening one marks it read, and "Mark all read" clears the count in the header's bell.
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AccountShell, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { relative } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest, useNotificationsQuery } from '@/store/api';

export function Notifications() {
  return (
    <SignedIn next="/notifications">
      {() => (
        <AccountShell wide kicker="Notifications" title="What happened">
          <List />
        </AccountShell>
      )}
    </SignedIn>
  );
}

const PAGE = 20;

function List() {
  const q = useNotificationsQuery(undefined, { pollingInterval: 30_000 });
  const [shown, setShown] = useState(PAGE);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const read = (ids?: number[]) =>
    data(api.readNotifications({ body: ids ? { ids } : {} }), 200).then(() =>
      dispatch(rest.util.invalidateTags(['Notifications'])),
    );
  if (q.isLoading) return <Skeleton className="h-40 rounded-card" />;
  if (q.isError || !q.data)
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
        <p className="text-[15px]">Notifications did not load.</p>
        <Button size="sm" onClick={() => void q.refetch()}>
          Try again
        </Button>
      </div>
    );
  const { items, unread } = q.data;
  if (!items.length)
    return (
      <div className="flex flex-col gap-3 rounded-card border border-dashed border-ink-700 p-6">
        <span className="grid size-10 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
          <Bell className="size-5" />
        </span>
        <p className="font-semibold">Nothing yet</p>
        <p className="text-[14px] text-ink-300">
          When someone calls you out, or a duel of yours starts or ends, it shows here.
        </p>
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] text-ink-300">{unread ? `${unread} unread` : 'All read'}</p>
        {unread > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void read().catch((e) => toast.error('Not done', messageOf(e)))}
          >
            Mark all read
          </Button>
        )}
      </div>
      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
        {items.slice(0, shown).map((n) => (
          <li key={n.id} className="border-b border-ink-800 last:border-b-0">
            <Link
              href={n.href}
              onClick={(e) => {
                e.preventDefault();
                void (n.read ? Promise.resolve() : read([n.id])).finally(() => router.push(n.href));
              }}
              className={cn(
                'flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-ink-800/60 sm:px-5',
                !n.read && 'bg-ink-800/50',
              )}
            >
              <span
                className={cn('mt-2 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-paper')}
                aria-label={n.read ? undefined : 'Unread'}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-semibold">{n.title}</span>
                {n.body && <span className="text-[14px] text-ink-300">{n.body}</span>}
                <span className="text-[12px] text-ink-500">{relative(n.at)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > shown && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-ink-500">
            {shown} of {items.length}
          </span>
          <Button size="sm" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
