'use client';
// /notifications: what happened to this person (a callout, an answer, a reminder, a result), newest first. Each leads to its
// page; opening one marks it read. One can be deleted, or the whole list cleared. The header's bell follows the unread count.
import { Bell, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Notification } from '@earnduel/contract';
import { AccountShell, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { Modal } from '@/components/ui/sheet';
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

function List() {
  const q = useNotificationsQuery(undefined, { pollingInterval: 30_000 });
  const dispatch = useAppDispatch();
  const fresh = () => dispatch(rest.util.invalidateTags(['Notifications']));
  const read = (ids?: number[]) => data(api.readNotifications({ body: ids ? { ids } : {} }), 200).then(fresh);
  const remove = (id: number) => data(api.deleteNotification({ params: { id }, body: {} }), 200).then(fresh);
  const clear = () => data(api.clearNotifications({ body: {} }), 200).then(fresh);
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
  return <Loaded items={items} unread={unread} read={read} remove={remove} clear={clear} />;
}

function Loaded({
  items,
  unread,
  read,
  remove,
  clear,
}: {
  items: Notification[];
  unread: number;
  read: (ids?: number[]) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
  clear: () => Promise<unknown>;
}) {
  const page = usePage(items);
  const router = useRouter();
  const [busy, setBusy] = useState<number | 'all' | null>(null);
  const [clearing, setClearing] = useState(false);
  const drop = (id: number) => {
    setBusy(id);
    void remove(id)
      .catch((e) => toast.error('Not deleted', messageOf(e)))
      .finally(() => setBusy(null));
  };
  const clearAll = () => {
    setBusy('all');
    void clear()
      .catch((e) => toast.error('Not cleared', messageOf(e)))
      .finally(() => {
        setBusy(null);
        setClearing(false);
      });
  };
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-ink-300">{unread ? `${unread} unread` : 'All read'}</p>
        <div className="flex items-center gap-2">
          {unread > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void read().catch((e) => toast.error('Not done', messageOf(e)))}
            >
              Mark all read
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setClearing(true)}>
            Clear all
          </Button>
        </div>
      </div>
      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
        {page.items.map((n) => (
          <li key={n.id} className={cn('flex border-b border-ink-800 last:border-b-0', !n.read && 'bg-ink-800/50')}>
            <Link
              href={n.href}
              onClick={(e) => {
                e.preventDefault();
                void (n.read ? Promise.resolve() : read([n.id])).finally(() => router.push(n.href));
              }}
              className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3.5 transition-colors hover:bg-ink-800/60 sm:px-5"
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
            <button
              type="button"
              aria-label={`Delete “${n.title}”`}
              disabled={busy === n.id}
              onClick={() => drop(n.id)}
              className="grid w-11 shrink-0 place-items-center text-ink-500 hover:bg-ink-800 hover:text-short focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt disabled:opacity-40"
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Pager {...page.pager} label="Notifications" />
      <Modal
        open={clearing}
        onOpenChange={setClearing}
        title="Clear all notifications?"
        description="They leave this list. This cannot be undone."
        actions={
          <>
            <Button variant="ghost" onClick={() => setClearing(false)}>
              Keep them
            </Button>
            <Button variant="danger" loading={busy === 'all'} onClick={clearAll}>
              Clear all
            </Button>
          </>
        }
      />
    </div>
  );
}
