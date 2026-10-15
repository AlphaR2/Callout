'use client';
// /clubs: the directory of clubs, classes and university societies, the inter-club cup, the ones you are in, and starting
// your own. Open to read for anyone; starting and joining need an account.
import { Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CLUB, type ClubRow } from '@earnduel/contract';
import { AccountChip } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { api, data, messageOf } from '@/lib/api';
import { useClubsQuery, useCupQuery, useMeQuery, useMyClubsQuery } from '@/store/api';

const KIND = { club: 'Club', university: 'University', class: 'Class' } as const;

export function Clubs() {
  const me = useMeQuery();
  const [q, setQ] = useState('');
  const dir = useClubsQuery(q.trim());
  const mine = useMyClubsQuery(undefined, { skip: !me.data });
  const cup = useCupQuery();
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
        <div className="flex flex-col gap-3">
          <Eyebrow>Clubs</Eyebrow>
          <h1 className="font-display text-[clamp(30px,6vw,44px)] leading-[1.05] font-bold tracking-[-0.02em]">
            Clubs and classes
          </h1>
          <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">
            Trade with your university society, class or crew. A club has its own boards, and teachers see how their
            members are doing.
          </p>
        </div>

        {mine.data && mine.data.length > 0 && (
          <section aria-label="Your clubs" className="flex flex-col gap-3">
            <Eyebrow as="h2" tone="muted">
              Yours
            </Eyebrow>
            <List rows={mine.data} />
          </section>
        )}

        <section aria-label="The cup" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            Inter-club cup {cup.data ? `· ${cup.data.season}` : ''}
          </Eyebrow>
          {cup.isLoading ? (
            <Skeleton className="h-24 rounded-card" />
          ) : !cup.data?.clubs.length ? (
            <p className="rounded-card border border-dashed border-ink-700 p-5 text-[14px] text-ink-300">
              Clubs are ranked by the season points of their best five members. No club has points this season yet.
            </p>
          ) : (
            <ol className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
              {cup.data.clubs.map((c) => (
                <li
                  key={c.slug}
                  className="flex items-center gap-3 border-b border-ink-800 px-4 py-3 last:border-b-0 sm:px-5"
                >
                  <span className="w-8 text-right font-mono text-ink-500">{c.rank}</span>
                  <Link href={`/c/${c.slug}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">
                    {c.name}
                    {c.you && <span className="ed-label-mono ml-2 text-signal">Yours</span>}
                  </Link>
                  <span className="hidden text-[13px] text-ink-500 sm:inline">
                    {KIND[c.kind]} · {c.members} member{c.members === 1 ? '' : 's'}
                  </span>
                  <span className="w-16 text-right font-mono font-semibold tabular-nums">{c.score}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Find a club" className="flex flex-col gap-3">
          <Eyebrow as="h2" tone="muted">
            Find a club
          </Eyebrow>
          <TextField
            label="Search by name"
            placeholder="UNILAG, Class 4B…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {dir.isLoading ? (
            <Skeleton className="h-24 rounded-card" />
          ) : dir.data?.length ? (
            <List rows={dir.data} />
          ) : (
            <p className="text-[14px] text-ink-300">
              {q.trim() ? 'No club has that name.' : 'No clubs yet. Start the first.'}
            </p>
          )}
        </section>

        <Start signedIn={!!me.data} />
      </main>
    </div>
  );
}

function List({ rows }: { rows: ClubRow[] }) {
  return (
    <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
      {rows.map((c) => (
        <li key={c.slug} className="border-b border-ink-800 last:border-b-0">
          <Link
            href={`/c/${c.slug}`}
            className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-ink-800/60 sm:px-5"
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-ink-700 text-ink-300"
              aria-hidden
            >
              <Users className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{c.name}</span>
              <span className="text-[13px] text-ink-500">
                {KIND[c.kind]} · {c.members} member{c.members === 1 ? '' : 's'}
              </span>
            </span>
            {c.invite && <Pill>Invite only</Pill>}
            {c.role && <Pill tone="signal">{c.role}</Pill>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Start({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'club' | 'university' | 'class'>('club');
  const [description, setDescription] = useState('');
  const [invite, setInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!signedIn)
    return (
      <Notice
        tone="info"
        title="Start your own"
        action={
          <Button asChild size="sm" variant="primary">
            <Link href="/signin?next=/clubs">Sign in</Link>
          </Button>
        }
      >
        Sign in to start a club or join one.
      </Notice>
    );
  if (!open)
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Trophy className="size-4" aria-hidden /> Start a club
        </Button>
      </div>
    );
  return (
    <section
      aria-label="Start a club"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <Eyebrow as="h2">Start a club</Eyebrow>
      <TextField label="Name" maxLength={CLUB.nameMax} value={name} onChange={(e) => setName(e.target.value)} />
      <Segmented
        label="Kind"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'club', label: 'Club' },
          { value: 'university', label: 'University' },
          { value: 'class', label: 'Class' },
        ]}
      />
      <TextAreaField
        label="About"
        aside="optional"
        maxLength={CLUB.descMax}
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <label className="flex items-start gap-3 text-[14px] text-ink-300">
        <input type="checkbox" className="mt-1" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
        Invite only: people need a code you share. Good for a class.
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-3">
        <Button
          variant="primary"
          loading={busy}
          disabled={name.trim().length < 3}
          onClick={() => {
            setBusy(true);
            setError(null);
            void data(
              api.createClub({
                body: {
                  name: name.trim(),
                  kind,
                  invite,
                  ...(description.trim() ? { description: description.trim() } : {}),
                },
              }),
              200,
            )
              .then((c) => router.push(`/c/${c.slug}`))
              .catch((e) => {
                setError(messageOf(e));
                setBusy(false);
              });
          }}
        >
          Start it
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Back
        </Button>
      </div>
    </section>
  );
}
