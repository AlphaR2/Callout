'use client';
// Series: a creator's recurring show. /series is the creator's page (yours, the ones you follow, start one); /s/<slug> is
// the public page of one, with its episodes, a Follow button, and (for the creator) a way to attach a room they host.
import { Radio } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SERIES, type SeriesRow, type SeriesView } from '@earnduel/contract';
import { AccountChip, AccountShell, SignedIn } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField, TextField } from '@/components/ui/field';
import { Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { relative } from '@/lib/when';
import { useAppDispatch } from '@/store';
import { rest, useMyRoomsQuery, useMySeriesQuery, useSeriesQuery } from '@/store/api';

/* ---------------- /series ---------------- */
export function MySeries() {
  return (
    <SignedIn next="/series" ready>
      {() => (
        <AccountShell
          wide
          kicker="Series"
          title="Your series"
          lead="A recurring show: followers hear about each new episode."
        >
          <Mine />
        </AccountShell>
      )}
    </SignedIn>
  );
}

function Mine() {
  const q = useMySeriesQuery();
  if (q.isLoading) return <Skeleton className="h-32 rounded-card" />;
  const s = q.data;
  return (
    <div className="flex flex-col gap-8">
      <Section title="Yours" rows={s?.owned ?? []} empty="You have not started a series." />
      <Create />
      <Section title="Following" rows={s?.following ?? []} empty="You follow no series." />
    </div>
  );
}

function Section({ title, rows, empty }: { title: string; rows: SeriesRow[]; empty: string }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <Eyebrow as="h2" tone="muted">
        {title}
      </Eyebrow>
      {rows.length ? (
        <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
          {rows.map((r) => (
            <li key={r.slug} className="border-b border-ink-800 last:border-b-0">
              <Link href={`/s/${r.slug}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-800/60 sm:px-5">
                <Radio className="size-4 text-signal" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{r.name}</span>
                  <span className="text-[13px] text-ink-500">
                    by @{r.owner} · {r.episodes} episode{r.episodes === 1 ? '' : 's'} · {r.followers} follower
                    {r.followers === 1 ? '' : 's'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-ink-300">{empty}</p>
      )}
    </section>
  );
}

function Create() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section
      aria-label="Start a series"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <Eyebrow as="h2">Start a series</Eyebrow>
      <TextField
        label="Name"
        maxLength={SERIES.nameMax}
        placeholder="Friday Night Duel"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <TextAreaField
        label="About"
        aside="optional"
        maxLength={SERIES.descMax}
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div>
        <Button
          variant="primary"
          loading={busy}
          disabled={name.trim().length < 3}
          onClick={() => {
            setBusy(true);
            setError(null);
            void data(
              api.createSeries({
                body: { name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}) },
              }),
              200,
            )
              .then((s) => router.push(`/s/${s.slug}`))
              .catch((e) => {
                setError(messageOf(e));
                setBusy(false);
              });
          }}
        >
          Start the series
        </Button>
      </div>
    </section>
  );
}

/* ---------------- /s/<slug> ---------------- */
export function SeriesPage({ slug }: { slug: string }) {
  const q = useSeriesQuery(slug);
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
              {(q.error as { status?: number } | undefined)?.status === 404
                ? 'No such series'
                : 'This series did not load'}
            </h1>
          </div>
        ) : (
          <One s={q.data} />
        )}
      </main>
    </div>
  );
}

function One({ s }: { s: SeriesView }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const refresh = () => dispatch(rest.util.invalidateTags(['Series', 'Profile']));
  const toggle = async () => {
    if (!s.viewer.signedIn) return router.push('/signin?next=' + encodeURIComponent('/s/' + s.slug));
    setBusy(true);
    try {
      const params = { slug: s.slug };
      if (s.viewer.follows) await data(api.unfollowSeries({ params, body: {} }), 200);
      else await data(api.followSeries({ params, body: {} }), 200);
      refresh();
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className="flex flex-col gap-4" aria-label="Series">
        <Eyebrow tone="muted">
          by{' '}
          <Link href={`/u/${s.ownerPerson.handle}`} className="text-signal hover:underline">
            @{s.ownerPerson.handle}
          </Link>{' '}
          · {s.followers} follower{s.followers === 1 ? '' : 's'}
        </Eyebrow>
        <h1 className="font-display text-[clamp(30px,6vw,44px)] leading-[1.05] font-bold tracking-[-0.02em] break-words">
          {s.name}
        </h1>
        {s.description && <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">{s.description}</p>}
        {!s.viewer.owner && (
          <div>
            <Button
              variant={s.viewer.follows ? 'secondary' : 'primary'}
              loading={busy}
              aria-pressed={s.viewer.follows}
              onClick={() => void toggle()}
            >
              {s.viewer.follows ? 'Following' : 'Follow'}
            </Button>
          </div>
        )}
      </section>

      {s.viewer.owner && <Add slug={s.slug} onDone={refresh} />}

      <section aria-label="Episodes" className="flex flex-col gap-3">
        <Eyebrow as="h2" tone="muted">
          Episodes
        </Eyebrow>
        {s.episodeList.length ? (
          <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
            {s.episodeList.map((e) => (
              <li key={e.room} className="border-b border-ink-800 last:border-b-0">
                <Link href={e.watch} className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-800/60 sm:px-5">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{e.name}</span>
                    <span className="text-[13px] text-ink-500">
                      {relative(e.at)} · {e.players} player{e.players === 1 ? '' : 's'}
                      {e.champion && ` · won by @${e.champion}`}
                    </span>
                  </span>
                  <Pill
                    tone={e.state === 'live' ? 'short' : e.state === 'ended' ? 'neutral' : 'signal'}
                    dot={e.state === 'live'}
                  >
                    {e.state === 'ended'
                      ? 'Finished'
                      : e.state === 'live'
                        ? 'On air'
                        : e.state === 'closed'
                          ? 'Closed'
                          : 'Coming up'}
                  </Pill>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-ink-300">No episodes yet.</p>
        )}
      </section>
    </>
  );
}

/** the creator picks one of the rooms they host that is not over, and it becomes an episode */
function Add({ slug, onDone }: { slug: string; onDone: () => void }) {
  const rooms = useMyRoomsQuery();
  const open = (rooms.data ?? []).filter(
    (r) => r.role === 'host' && ['draft', 'doors', 'live', 'break'].includes(r.state),
  );
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <section
      aria-label="Add an episode"
      className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <Eyebrow as="h2">Add an episode</Eyebrow>
      {open.length ? (
        <>
          <p className="text-[14px] text-ink-300">Pick a room you host. Your followers are told about it.</p>
          <ul className="flex flex-col gap-2">
            {open.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3">
                <span className="truncate font-semibold">{r.name}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === r.id}
                  onClick={() => {
                    setBusy(r.id);
                    void data(api.addEpisode({ params: { slug }, body: { room: r.id as never } }), 200)
                      .then(() => {
                        onDone();
                        toast.ok('Episode added');
                      })
                      .catch((e) => toast.error('Not added', messageOf(e)))
                      .finally(() => setBusy(null));
                  }}
                >
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-[14px] text-ink-300">
          You host no room that is not over.{' '}
          <Link href="/new" className="text-signal hover:underline">
            Start a contest
          </Link>
          , then add it here.
        </p>
      )}
    </section>
  );
}
