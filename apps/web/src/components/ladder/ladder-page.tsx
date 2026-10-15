'use client';
// /ladder: this week's league. A few ten-minute sessions on the live market a week; the league (about thirty people of the same
// tier) is ranked by the sum of your best three sessions' risk-adjusted scores (return over the deepest fall from the peak).
// The server decides every number here; this page draws it and starts a session.
import { Flame } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LADDER } from '@earnduel/contract';
import { AccountShell, Avatar, SignedIn } from '@/components/account/shell';
import { TierPill } from '@/components/leaderboard/tier';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Notice, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useHost } from '@/lib/host';
import { whenText } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest, useLadderStateQuery } from '@/store/api';

export function LadderPage() {
  return (
    <SignedIn next="/ladder" ready>
      {() => (
        <AccountShell
          wide
          kicker="Weekly ladder"
          title="This week’s league"
          lead="Ranked by how well you traded for the risk you took, over your best three sessions."
        >
          <Body />
        </AccountShell>
      )}
    </SignedIn>
  );
}

function Body() {
  const q = useLadderStateQuery(undefined, { pollingInterval: 20_000 });
  const router = useRouter();
  const dispatch = useAppDispatch();
  const remember = useHost((s) => s.remember);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Skeleton className="h-64 rounded-card" />;
  if (q.isError || !q.data)
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
        <p className="text-[15px]">The ladder did not load.</p>
        <Button size="sm" onClick={() => void q.refetch()}>
          Try again
        </Button>
      </div>
    );
  const s = q.data;
  const start = async () => {
    setBusy(true);
    try {
      const out = await data(api.startLadder({ body: {} }), 200);
      remember({
        id: out.room,
        name: 'Ladder session',
        token: out.hostToken,
        play: 'paper',
        size: 1,
        createdAt: Date.now(),
      });
      dispatch(rest.util.invalidateTags(['Ladder', 'Play']));
      router.push(out.console);
    } catch (e) {
      toast.error('Not started', messageOf(e));
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <section
        className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        aria-label="Your sessions"
      >
        <div className="flex flex-col gap-1">
          <p className="font-semibold">
            {s.sessions.used} of {s.sessions.cap} sessions this week
          </p>
          <p className="text-[14px] text-ink-300">
            {LADDER.sessionMin} minutes on the live market. The week ends {whenText(s.week.endsAt)}.
          </p>
        </div>
        {s.active ? (
          <Button variant="primary" size="lg" loading={busy} onClick={() => void start()}>
            Back to my session
          </Button>
        ) : s.sessions.left > 0 ? (
          <Button variant="primary" size="lg" loading={busy} onClick={() => void start()}>
            Start a ladder session
          </Button>
        ) : (
          <Notice tone="info">You have played this week’s {s.sessions.cap}. The next week starts Monday (UTC).</Notice>
        )}
      </section>

      {s.league ? (
        <section aria-label="League" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Eyebrow as="h2" tone="muted">
              League · {s.league.band === 'new' ? 'new players' : s.league.band} · {s.league.members}{' '}
              {s.league.members === 1 ? 'person' : 'people'}
            </Eyebrow>
          </div>
          <ol className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
            {s.league.rows.map((r) => (
              <li
                key={r.handle}
                className={cn(
                  'flex items-center gap-3 border-b border-ink-800 px-4 py-3 last:border-b-0 sm:px-5',
                  r.you && 'bg-signal/[0.07]',
                )}
                aria-current={r.you ? 'true' : undefined}
              >
                <span
                  className={cn(
                    'w-8 shrink-0 text-right font-mono tabular-nums',
                    r.rank <= 3 ? 'text-volt' : 'text-ink-500',
                  )}
                >
                  {r.rank}
                </span>
                <Avatar name={r.displayName ?? r.handle} image={r.image} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/u/${r.handle}`} className="truncate font-semibold hover:underline">
                    {r.displayName ?? '@' + r.handle}
                    {r.you && <span className="ed-label-mono ml-2 text-signal">You</span>}
                  </Link>
                  <span className="text-[13px] text-ink-500">
                    @{r.handle} · {r.sessions} session{r.sessions === 1 ? '' : 's'}
                  </span>
                </span>
                <TierPill tier={r.tier} />
                <span className="w-14 shrink-0 text-right font-mono font-semibold tabular-nums">{r.score}</span>
              </li>
            ))}
          </ol>
          <p className="text-[13px] text-ink-500">
            Score: for each session, return on the starting balance ÷ the deepest fall from its peak (at least 2%), and
            a session that hit the drawdown lock scores nothing. Your best three are added up.
          </p>
        </section>
      ) : (
        <p className="rounded-card border border-dashed border-ink-700 p-5 text-[14px] text-ink-300">
          You join a league when you start your first session of the week.
        </p>
      )}

      {s.past.length > 0 && (
        <section aria-label="Earlier weeks" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            Earlier weeks
          </Eyebrow>
          <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
            {s.past.map((p) => (
              <li
                key={p.week}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink-800 px-4 py-3 text-[14px] last:border-b-0 sm:px-5"
              >
                <span className="font-semibold">
                  Week of {new Date(p.startsAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </span>
                <span className="text-ink-300">{p.rank ? `${p.rank} of ${p.of}` : 'did not play'}</span>
                <span className="font-mono text-ink-300">score {p.score}</span>
                {p.winner && <span className="text-ink-500">won by @{p.winner}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="flex items-center gap-2 text-[13px] text-ink-500">
        <Flame className="size-4" aria-hidden /> A ladder session also keeps your streak alive and earns a few season
        points.
      </p>
    </div>
  );
}
