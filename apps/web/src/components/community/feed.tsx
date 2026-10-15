'use client';
// /feed: what the people you follow did lately: results, callouts, badges, new episodes of series you follow. Public
// profiles only (the server leaves private ones out). A result can be given a "well played".
import { Medal, Radio, Swords, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { FeedItem } from '@earnduel/contract';
import { AccountShell, Avatar, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { relative } from '@/lib/when';
import { useFeedQuery, useLazyFeedQuery } from '@/store/api';
import { KudosButton } from './kudos-button';

export function Feed() {
  return (
    <SignedIn next="/feed">
      {() => (
        <AccountShell wide kicker="Feed" title="From people you follow">
          <List />
        </AccountShell>
      )}
    </SignedIn>
  );
}

const ICON = { result: Medal, callout: Swords, badge: Trophy, episode: Radio } as const;

function List() {
  const first = useFeedQuery(undefined);
  /* older pages are kept as they came, for as long as the first page is the one they were loaded after */
  const key = first.data?.items[0]?.id ?? '';
  const [extra, setExtra] = useState<{ key: string; items: FeedItem[]; next: number | null } | null>(null);
  const [load, loading] = useLazyFeedQuery();
  const more = extra && extra.key === key ? extra : null;
  if (first.isLoading) return <Skeleton className="h-48 rounded-card" />;
  if (first.isError || !first.data)
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
        <p className="text-[15px]">The feed did not load.</p>
        <Button size="sm" onClick={() => void first.refetch()}>
          Try again
        </Button>
      </div>
    );
  const items = [...first.data.items, ...(more?.items ?? [])];
  const cursor = more ? more.next : first.data.next;
  if (!items.length)
    return (
      <div className="flex flex-col gap-3 rounded-card border border-dashed border-ink-700 p-6">
        <span className="grid size-10 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
          <Users className="size-5" />
        </span>
        <p className="font-semibold">Nothing here yet</p>
        <p className="text-[14px] text-ink-300">
          Follow people from their profiles, or from the leaderboard, and what they do shows up here.
        </p>
        <div>
          <Button asChild size="sm" variant="primary">
            <Link href="/leaderboard">Open the leaderboard</Link>
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
        {items.map((i) => {
          const Icon = ICON[i.kind];
          return (
            <li key={i.id} className="flex items-start gap-3 border-b border-ink-800 px-4 py-4 last:border-b-0 sm:px-5">
              <Link href={`/u/${i.who.handle}`} aria-label={`@${i.who.handle}`}>
                <Avatar name={i.who.displayName ?? i.who.handle} image={i.who.image} size={40} />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-[15px]">
                  <Link href={`/u/${i.who.handle}`} className="font-semibold hover:underline">
                    {i.who.displayName ?? '@' + i.who.handle}
                  </Link>{' '}
                  <Link href={i.href} className="hover:underline">
                    {i.title}
                  </Link>
                </p>
                <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-500">
                  <Icon className="size-3.5" aria-hidden /> {i.body} · {relative(i.at)}
                </p>
                {i.kudos && (
                  <div className="pt-1">
                    <KudosButton {...i.kudos} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {cursor != null && (
        <div>
          <Button
            variant="secondary"
            loading={loading.isFetching}
            onClick={() =>
              void load(cursor).then((r) => {
                if (r.data)
                  setExtra({
                    key,
                    items: [...(more?.items ?? []), ...r.data.items.filter((x) => !items.some((y) => y.id === x.id))],
                    next: r.data.next,
                  });
              })
            }
          >
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
