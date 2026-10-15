'use client';
// /c/<slug>: one club. Its people, its boards (skill and season), joining and leaving; the owner makes teachers, and a
// teacher sees the roster: how much each member played this season, their tier and streak, when they last played. Joining
// tells people that teachers see their results.
import { KeyRound, Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { ClubView } from '@earnduel/contract';
import { AccountChip, Avatar } from '@/components/account/shell';
import { Row } from '@/components/leaderboard/leaderboard';
import { TierPill } from '@/components/leaderboard/tier';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextField } from '@/components/ui/field';
import { Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { relative } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest, useClubQuery, useClubRosterQuery, useLeaderboardQuery } from '@/store/api';

const KIND = { club: 'Club', university: 'University', class: 'Class' } as const;

export function ClubPage({ slug }: { slug: string }) {
  const q = useClubQuery(slug);
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <Mark size={28} />
          <span className="font-display text-[16px] font-bold tracking-tight">EarnDuel</span>
        </Link>
        <AccountChip />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 pt-4 pb-16 sm:px-8">
        {q.isLoading ? (
          <Skeleton className="h-48 rounded-card" />
        ) : q.isError || !q.data ? (
          <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-ink-700 p-6">
            <h1 className="font-display text-[28px] font-bold tracking-tight">
              {(q.error as { status?: number } | undefined)?.status === 404 ? 'No such club' : 'This club did not load'}
            </h1>
            <Button asChild size="sm">
              <Link href="/clubs">All clubs</Link>
            </Button>
          </div>
        ) : (
          <Club c={q.data} />
        )}
      </main>
    </div>
  );
}

function Club({ c }: { c: ClubView }) {
  const staff = c.viewer.staff;
  return (
    <>
      <section className="flex flex-col gap-4" aria-label="Club">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="signal">{KIND[c.kind]}</Pill>
          {c.invite && (
            <Pill>
              <Lock className="mr-1 inline size-3" aria-hidden />
              Invite only
            </Pill>
          )}
          <Eyebrow tone="muted">
            {c.members} member{c.members === 1 ? '' : 's'} · run by @{c.owner}
          </Eyebrow>
        </div>
        <h1 className="font-display text-[clamp(30px,6vw,44px)] leading-[1.05] font-bold tracking-[-0.02em] break-words">
          {c.name}
        </h1>
        {c.description && <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">{c.description}</p>}
        <JoinBar c={c} />
        {staff && c.joinCode && (
          <p className="flex items-center gap-2 rounded-card border border-ink-700 bg-ink-900/70 p-4 text-[14px]">
            <KeyRound className="size-4 text-signal" aria-hidden /> Join code:{' '}
            <b className="font-mono text-[16px]">{c.joinCode}</b>
            <span className="text-ink-500">share it with the people you want in</span>
          </p>
        )}
      </section>

      <Board slug={c.slug} />
      {staff && <Roster slug={c.slug} owner={c.role === 'owner'} />}
      <People c={c} />
    </>
  );
}

function JoinBar({ c }: { c: ClubView }) {
  const dispatch = useAppDispatch();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await fn();
      dispatch(rest.util.invalidateTags(['Clubs', 'Me']));
      if (ok) toast.ok(ok);
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  if (!c.viewer.signedIn)
    return (
      <div>
        <Button asChild variant="primary">
          <Link href={'/signin?next=' + encodeURIComponent('/c/' + c.slug)}>Sign in to join</Link>
        </Button>
      </div>
    );
  if (c.role)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Pill tone="long">You are in{c.role !== 'member' ? ` as ${c.role}` : ''}</Pill>
        {c.role !== 'owner' && (
          <Button
            size="sm"
            variant="ghost"
            loading={busy}
            onClick={() => void act(() => data(api.leaveClub({ params: { slug: c.slug }, body: {} }), 200), 'You left')}
          >
            Leave
          </Button>
        )}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      {c.invite && (
        <TextField
          label="Join code"
          aside="from a teacher"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          fieldClassName="max-w-xs"
        />
      )}
      <p className="max-w-xl text-[13px] text-ink-500">
        Joining tells this club’s teachers how you play: your results, rating tier, streak and when you last played,
        even if your profile is private.
      </p>
      <div>
        <Button
          variant="primary"
          loading={busy}
          disabled={c.invite && !code.trim()}
          onClick={() =>
            void act(
              () => data(api.joinClub({ params: { slug: c.slug }, body: c.invite ? { code: code.trim() } : {} }), 200),
              'You joined',
            )
          }
        >
          Join
        </Button>
      </div>
    </div>
  );
}

function Board({ slug }: { slug: string }) {
  const [by, setBy] = useState<'skill' | 'season'>('skill');
  const q = useLeaderboardQuery({ scope: 'club', club: slug, by, offset: 0 });
  return (
    <section aria-label="Board" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow as="h2" tone="muted">
          Board
        </Eyebrow>
        <Segmented
          label="Which board"
          size="sm"
          value={by}
          onChange={setBy}
          options={[
            { value: 'skill', label: 'Skill' },
            { value: 'season', label: 'This season' },
          ]}
        />
      </div>
      {q.isLoading ? (
        <Skeleton className="h-24 rounded-card" />
      ) : !q.data?.rows.length ? (
        <p className="rounded-card border border-dashed border-ink-700 p-5 text-[14px] text-ink-300">
          {by === 'skill' ? 'No member has played a rated contest yet.' : 'No member has points this season yet.'}
        </p>
      ) : (
        <ol className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
          {q.data.rows.map((r) => (
            <Row key={r.handle} r={r} scope={by === 'season' ? 'season' : 'global'} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Roster({ slug, owner }: { slug: string; owner: boolean }) {
  const q = useClubRosterQuery(slug);
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState<string | null>(null);
  if (q.isLoading) return <Skeleton className="h-32 rounded-card" />;
  if (q.isError || !q.data) return null;
  const set = async (handle: string, role: 'teacher' | 'member') => {
    setBusy(handle);
    try {
      await data(api.clubStaff({ params: { slug }, body: { handle, role } }), 200);
      dispatch(rest.util.invalidateTags(['Clubs']));
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-label="Teacher’s view" className="flex flex-col gap-3">
      <Eyebrow as="h2" tone="muted">
        Teacher’s view
      </Eyebrow>
      <div className="overflow-x-auto rounded-card border border-ink-700 bg-ink-900/70">
        <table className="w-full min-w-[640px] text-left text-[14px]">
          <thead className="ed-label-mono text-ink-500">
            <tr>
              {['Member', 'Tier', 'Season pts', 'Contests', 'Streak', 'Last played', ''].map((h) => (
                <th key={h} className="p-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800">
            {q.data.map((m) => (
              <tr key={m.handle}>
                <td className="p-3">
                  <Link href={`/u/${m.handle}`} className="font-semibold hover:underline">
                    {m.displayName ?? '@' + m.handle}
                  </Link>
                  <span className="block text-[12px] text-ink-500">
                    @{m.handle} · {m.role}
                  </span>
                </td>
                <td className="p-3">
                  {m.tier ? (
                    <TierPill tier={m.tier} />
                  ) : (
                    <span className="text-ink-500">{m.rated ? `${m.rated} rated` : '–'}</span>
                  )}
                </td>
                <td className="p-3 font-mono tabular-nums">{m.seasonPoints}</td>
                <td className="p-3 font-mono tabular-nums">{m.contests}</td>
                <td className="p-3 font-mono tabular-nums">{m.streak}</td>
                <td className="p-3 text-ink-300">{m.lastPlayedAt ? relative(m.lastPlayedAt) : 'never'}</td>
                <td className="p-3">
                  {owner && m.role !== 'owner' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === m.handle}
                      onClick={() => void set(m.handle, m.role === 'teacher' ? 'member' : 'teacher')}
                    >
                      {m.role === 'teacher' ? 'Remove teacher' : 'Make teacher'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function People({ c }: { c: ClubView }) {
  return (
    <section aria-label="People" className="flex flex-col gap-3">
      <Eyebrow as="h2" tone="muted">
        People
      </Eyebrow>
      <ul className="grid gap-2 sm:grid-cols-2">
        {c.people.map((p) => (
          <li key={p.handle}>
            <Link
              href={`/u/${p.handle}`}
              className="flex items-center gap-3 rounded-card border border-ink-700 bg-ink-900/70 px-4 py-3 hover:border-ink-500"
            >
              <Avatar name={p.displayName ?? p.handle} image={p.image} size={36} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{p.displayName ?? '@' + p.handle}</span>
                <span className="text-[12px] text-ink-500">
                  @{p.handle}
                  {p.role !== 'member' && ` · ${p.role}`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {c.members > c.people.length && (
        <p className="text-[13px] text-ink-500">and {c.members - c.people.length} more</p>
      )}
      <Notice tone="info">
        A board for this club ranks only its members. The season board counts points from this season’s contests.
      </Notice>
    </section>
  );
}
