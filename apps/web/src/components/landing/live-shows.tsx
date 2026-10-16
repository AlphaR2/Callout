'use client';
// Live and upcoming shows, from callouts people have accepted (they are public pages). Nothing is shown when there are none:
// no placeholder numbers, no invented fixtures.
import { Radio } from 'lucide-react';
import Link from 'next/link';
import { Pill } from '@/components/ui/misc';
import { relative, whenText } from '@/lib/when';
import { useShowsQuery } from '@/store/api';

export function LiveShows() {
  const q = useShowsQuery();
  const shows = q.data ?? [];
  if (!shows.length) return null;
  return (
    <section aria-labelledby="live-title" className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <h2 id="live-title" className="ed-label-mono mb-4 text-ink-300">
        Live and upcoming
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shows.map((s) => (
          <li key={s.callout}>
            <Link
              href={`/x/${s.callout}`}
              className="flex h-full flex-col gap-2 rounded-card border border-ink-700 bg-ink-900/70 p-5 transition-colors hover:border-ink-500"
            >
              <span className="flex items-center gap-2">
                <Pill tone={s.state === 'live' ? 'short' : 'signal'} dot={s.state === 'live'}>
                  {s.state === 'live' ? 'On air' : 'Upcoming'}
                </Pill>
                <span className="ed-label-mono text-ink-500">{s.roundMin} min · Paper money</span>
              </span>
              <span className="flex items-center gap-2 font-semibold">
                <Radio className="size-4 text-ink-300" aria-hidden />
                {s.players.map((p) => '@' + p.handle).join(' vs ')}
              </span>
              {s.startAt && (
                <span className="text-[13px] text-ink-300">
                  {whenText(s.startAt)} · {relative(s.startAt)}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
