'use client';
// /s/<room>: the public page of a show its host listed. Anyone may open it: it says when the show starts, the format, who
// hosts it and who is in (account holders by handle; guests with no account are only counted), and leads to the watch page.
// A callout's room has its own page (/x/<callout>), so this one sends the visitor there. Every fact is the room's.
import { Tv } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BackToDashboard } from '@/components/account/back-to-dashboard';
import { AppHeader, Avatar } from '@/components/account/shell';
import { PLAY_LABEL } from '@/components/duels/upcoming-duels';
import { ShowMarkets } from '@/components/markets/show-markets';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { relative, whenText } from '@/lib/when';
import { useShowViewQuery } from '@/store/api';

const STATE = {
  upcoming: { label: 'Upcoming', tone: 'signal' },
  live: { label: 'On air', tone: 'short' },
  ended: { label: 'Finished', tone: 'neutral' },
} as const;

export function ShowPage({ roomId }: { roomId: string }) {
  const q = useShowViewQuery(roomId, { pollingInterval: 15_000 });
  const router = useRouter();
  const callout = q.data?.callout;
  useEffect(() => {
    if (callout) router.replace(`/x/${callout}`);
  }, [callout, router]);
  const v = q.data;
  /* who trades: everyone in, minus the host when they only host */
  const traders = v ? v.players.filter((p) => p.handle !== v.host?.handle || v.hostPlays) : [];
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader />
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-4 pb-16 sm:px-8">
        <div>
          <BackToDashboard />
        </div>
        {q.isLoading || callout ? (
          <div className="flex flex-col gap-4" aria-busy aria-label="Loading the show">
            <Skeleton className="h-10 w-72" />
            <Skeleton className="h-40 rounded-card" />
          </div>
        ) : q.isError || !v ? (
          <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-ink-700 p-6">
            <h1 className="font-display text-[28px] font-bold tracking-tight">
              {(q.error as { status?: number } | undefined)?.status === 404 ? 'No such show' : 'This show did not load'}
            </h1>
            <p className="text-[14px] text-ink-300">
              A show has a public page only when its host lists it. Check the link, or ask the host for the watch link.
            </p>
            <Button asChild variant="secondary">
              <Link href="/">Back to EarnDuel</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <Eyebrow>Listed show</Eyebrow>
              <h1 className="font-display text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.025em]">
                {v.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={STATE[v.state].tone} dot={v.state === 'live'}>
                  {STATE[v.state].label}
                </Pill>
                <span className="ed-label-mono text-ink-500">
                  {v.roundMin} min · {PLAY_LABEL[v.play]} · {v.mode === 'hard' ? 'Hard' : 'Easy'} · {v.size}{' '}
                  {v.size === 1 ? 'seat' : 'seats'}
                </span>
              </div>
              {v.startAt && (
                <p className="text-[15px] text-ink-300">
                  {whenText(v.startAt)} · {relative(v.startAt)}
                </p>
              )}
            </div>

            <section
              aria-label="Who is in"
              className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5"
            >
              {v.host && (
                <p className="text-[14px] text-ink-300">
                  Hosted by{' '}
                  <Link href={`/u/${v.host.handle}`} className="font-semibold text-paper hover:underline">
                    @{v.host.handle}
                  </Link>
                  {v.hostPlays ? ', who trades in it too' : ''}
                </p>
              )}
              <div className="flex flex-col gap-2">
                <span className="ed-label-mono text-ink-500">
                  Traders · {traders.length + v.guests} of {v.size}
                </span>
                {traders.length === 0 && v.guests === 0 ? (
                  <p className="text-[14px] text-ink-300">Nobody has a seat yet.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {traders.map((p) => (
                      <li key={p.handle}>
                        <Link href={`/u/${p.handle}`} className="flex items-center gap-3 hover:underline">
                          <Avatar name={p.displayName ?? p.handle} image={p.image} size={32} />
                          <span className="font-semibold">@{p.handle}</span>
                          {p.handle === v.host?.handle && <Pill tone="neutral">Host</Pill>}
                        </Link>
                      </li>
                    ))}
                    {v.guests > 0 && (
                      <li className="text-[14px] text-ink-300">
                        {v.guests} guest{v.guests === 1 ? '' : 's'} without an EarnDuel account
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </section>

            {v.sponsor && (
              <p className="text-[14px] text-ink-300">
                Presented by{' '}
                {v.sponsor.url ? (
                  <a href={v.sponsor.url} target="_blank" rel="noreferrer noopener" className="font-semibold underline">
                    {v.sponsor.name}
                  </a>
                ) : (
                  <b>{v.sponsor.name}</b>
                )}
              </p>
            )}

            {v.involved && <Notice tone="info">You are in this show. Your contests are on your dashboard.</Notice>}

            <ShowMarkets roomId={v.room} />

            <div className="flex flex-row-reverse flex-wrap items-center gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href={v.watch}>
                  <Tv className="size-4" aria-hidden /> {v.state === 'ended' ? 'See the show' : 'Open the watch page'}
                </Link>
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
