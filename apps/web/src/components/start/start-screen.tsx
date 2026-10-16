'use client';
// The host's landing (V7 audit A6): no console chrome until a room exists. Start a contest, continue the one in
// progress, reopen a recent room, or open a pass or watch link someone sent.
import { ArrowRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { inputClass } from '@/components/ui/field';
import { Card, Mark, Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { fieldText, formatName, greeting, shortWhen } from '@/lib/format';
import { useHost, type HostRoom } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { useHostRooms } from '@/store/hooks';

/** How many remembered rooms the start screen shows at once. The rest sit on later pages. */
const PAGE_SIZE = 4;

const STATE: Record<Room['state'], { label: string; tone: Tone; open: boolean }> = {
  draft: { label: 'Setting up', tone: 'signal', open: true },
  doors: { label: 'Doors open', tone: 'amber', open: true },
  live: { label: 'Live', tone: 'short', open: true },
  break: { label: 'Break', tone: 'amber', open: true },
  ended: { label: 'Ended', tone: 'neutral', open: false },
  closed: { label: 'Closed', tone: 'neutral', open: false },
};

/** A pass or watch link (or a bare token / room id) → where it goes in this app. */
export function routeForLink(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  let path = v;
  try {
    path = new URL(v).pathname;
  } catch {
    /* not a full URL */
  }
  const pass = /\/pass\/([A-Za-z0-9_-]{22,64})/.exec(path);
  if (pass) return `/pass/${pass[1]}`;
  const watch = /\/w\/(rm_[0-9a-z]{10,32})/.exec(path);
  if (watch) return `/w/${watch[1]}`;
  if (/^rm_[0-9a-z]{10,32}$/.test(v)) return `/w/${v}`;
  if (/^[A-Za-z0-9_-]{22,64}$/.test(v)) return `/pass/${v}`;
  return null;
}

export function StartScreen() {
  const hydrated = useHydrated();
  const rooms = useHost((s) => s.rooms);
  // This browser's rooms (localStorage, newest first, at most 30). Not a database list.
  const remembered = hydrated ? rooms : [];
  const [pageIndex, setPageIndex] = useState(0);
  const pageCount = Math.max(1, Math.ceil(remembered.length / PAGE_SIZE));
  const page = Math.min(pageIndex, pageCount - 1);
  const states = useHostRooms(remembered.map((r) => ({ id: r.id, token: r.token })));
  const withState = remembered.map((r, i) => ({ r, room: states[i]?.room, loading: !!states[i]?.loading }));
  const current = withState.find((x) => x.room && STATE[x.room.state].open);
  const visible = withState.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-5 sm:px-8">
        <Mark size={32} />
        <span className="text-[17px] tracking-tight">
          <span className="font-display font-bold">EarnDuel</span> <span className="text-ink-300">Producer</span>
        </span>
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-10 px-5 pt-10 pb-16 sm:pt-16"
      >
        <section aria-labelledby="start-title" className="ed-rise flex flex-col items-center gap-5 text-center">
          <Mark size={72} />
          <Eyebrow>{hydrated ? greeting() : 'Welcome'} · EarnDuel Producer</Eyebrow>
          {/* one line from tablet up, sized to the screen; on a phone two balanced lines (never a stranded "a") */}
          <h1
            id="start-title"
            className="font-display text-[clamp(40px,8vw,84px)] leading-[1.02] font-bold tracking-[-0.03em] text-balance sm:whitespace-nowrap"
          >
            Start a contest
          </h1>
          <p className="max-w-md text-[17px] leading-relaxed text-ink-300">
            Create a room, invite your traders, and go live when everyone is in. Nothing goes on air until you say so.
          </p>
          <Button asChild variant="primary" size="lg">
            <Link href="/new">
              <Plus className="size-5" aria-hidden /> New contest
            </Link>
          </Button>
        </section>

        <div className="flex w-full max-w-2xl flex-col items-center gap-10">
          {!hydrated ? (
            <Skeleton className="h-28 w-full" />
          ) : current ? (
            <Continue r={current.r} room={current.room!} />
          ) : null}

          {remembered.length > 0 && (
            <section aria-labelledby="recent-title" className="flex w-full flex-col gap-3">
              <h2 id="recent-title" className="ed-label-mono text-ink-300">
                Your rooms on this device
              </h2>
              <ul className="divide-y divide-ink-700 rounded-card border border-ink-700 bg-ink-900/80">
                {visible.map(({ r, room, loading }) => (
                  <RecentRow key={r.id} r={r} room={room} loading={loading} />
                ))}
              </ul>
              {pageCount > 1 && (
                <nav aria-label="Room pages" className="flex items-center justify-between gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-10 border-volt focus-visible:ring-2 focus-visible:ring-signal focus-visible:outline-none enabled:border-volt enabled:hover:border-volt disabled:border-ink-700"
                    disabled={page === 0}
                    onClick={() => setPageIndex(page - 1)}
                  >
                    <ChevronLeft className="size-4" aria-hidden /> Previous
                  </Button>
                  <p className="ed-label-mono text-ink-300">
                    {page + 1} of {pageCount}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-10 border-volt focus-visible:ring-2 focus-visible:ring-signal focus-visible:outline-none enabled:border-volt enabled:hover:border-volt disabled:border-ink-700"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPageIndex(page + 1)}
                  >
                    Next <ChevronRight className="size-4" aria-hidden />
                  </Button>
                </nav>
              )}
            </section>
          )}

          <OpenLink />
        </div>
      </main>
    </div>
  );
}

function Continue({ r, room }: { r: HostRoom; room: Room }) {
  const passes = room.passes.filter((p) => p.status !== 'revoked').length;
  const st = STATE[room.state];
  return (
    <Card
      as="div"
      className="flex w-full flex-col gap-4 border-signal/40 p-5 sm:flex-row sm:items-center sm:justify-between"
      label="A room in progress"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-2">
          <Eyebrow>Continue</Eyebrow>
          <Pill tone={st.tone} dot>
            {st.label}
          </Pill>
        </span>
        <span className="truncate text-[20px] font-semibold">{room.name}</span>
        <span className="text-[14px] text-ink-300">
          {formatName(room.play)} · {fieldText(room.size)} ·{' '}
          {passes ? `${passes} pass${passes === 1 ? '' : 'es'} out` : 'no passes yet'}
        </span>
      </div>
      <Button asChild variant="primary">
        <Link href={`/host/${r.id}`}>
          Resume <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Button>
    </Card>
  );
}

function RecentRow({ r, room, loading }: { r: HostRoom; room: Room | undefined; loading: boolean }) {
  const st = room ? STATE[room.state] : null;
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold">{room?.name ?? r.name}</span>
        <span className="text-[13px] text-ink-500">
          {formatName(r.play)} · {fieldText(r.size)} · {shortWhen(r.createdAt)}
        </span>
      </div>
      {loading ? (
        <Skeleton className="h-6 w-20" />
      ) : st ? (
        st.open ? (
          <Button asChild size="sm">
            <Link href={`/host/${r.id}`}>Open</Link>
          </Button>
        ) : (
          <Link href={`/host/${r.id}`} className="rounded-pill">
            <Pill tone={st.tone}>{st.label}</Pill>
          </Link>
        )
      ) : (
        <Pill>Unavailable</Pill>
      )}
    </li>
  );
}

function OpenLink() {
  const router = useRouter();
  const [v, setV] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <details className="group w-full rounded-card border border-ink-700 bg-ink-900/60 open:bg-ink-900">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
        Have a pass or watch link?
        <ArrowRight className="size-4 text-ink-500 transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <form
        className="flex flex-col gap-2 px-5 pb-5 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          const to = routeForLink(v);
          if (!to) return setErr('That is not a pass or watch link. A pass link has “/pass/”; a watch link has “/w/”.');
          router.push(to);
        }}
      >
        <input
          aria-label="A pass or watch link"
          aria-invalid={err ? true : undefined}
          placeholder="Paste the link"
          className={inputClass}
          value={v}
          onChange={(e) => {
            setV(e.target.value);
            setErr(null);
          }}
        />
        <Button type="submit" size="lg">
          Open
        </Button>
      </form>
      {err && (
        <p role="alert" className="px-5 pb-5 text-[14px] text-short">
          {err}
        </p>
      )}
    </details>
  );
}
