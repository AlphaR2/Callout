'use client';
// Callouts on the dashboard: the ones waiting for this person's answer, then the ones coming up. Nothing shows until there
// is something to answer or attend; "Call someone out" is always in reach.
import { ChevronRight, Swords } from 'lucide-react';
import Link from 'next/link';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Pill } from '@/components/ui/misc';
import { Pager, usePage } from '@/components/ui/pager';
import { relative, whenText } from '@/lib/when';
import { useMyCalloutsQuery } from '@/store/api';

export function CalloutsPanel() {
  const q = useMyCalloutsQuery(undefined, { pollingInterval: 30_000 });
  const c0 = q.data;
  /* a callout accepted for a set time is the duel notice above (its countdown and the way to the seat or the passes): not
     listed here twice */
  const c = c0 && { ...c0, upcoming: c0.upcoming.filter((r) => !(r.state === 'accepted' && r.startAt)) };
  const rows =
    !c || (!c.incoming.length && !c.upcoming.length && !c.outgoing.length)
      ? []
      : [
          ...c.incoming.map((r) => ({
            r,
            tag: <Pill tone="amber">Your answer</Pill>,
            line: `@${r.challenger} called you out`,
          })),
          ...c.upcoming.map((r) => ({
            r,
            tag: (
              <Pill tone={r.state === 'live' ? 'short' : 'signal'} dot={r.state === 'live'}>
                {r.state === 'live' ? 'On air' : 'Accepted'}
              </Pill>
            ),
            line: `vs ${r.with.map((h) => '@' + h).join(', ')}${r.startAt ? ` · ${whenText(r.startAt)} (${relative(r.startAt)})` : ''}`,
          })),
          ...c.outgoing.map((r) => ({
            r,
            tag: <Pill>Waiting</Pill>,
            line: `You called out ${r.with.map((h) => '@' + h).join(', ')}`,
          })),
        ];
  const page = usePage(rows);
  if (!page.total) return null;
  return (
    <section aria-label="Your callouts" className="flex flex-col gap-3">
      <Eyebrow as="h2" tone="muted">
        Callouts
      </Eyebrow>
      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
        {page.items.map(({ r, tag, line }) => (
          <li key={r.id} className="border-b border-ink-800 last:border-b-0">
            <Link
              href={`/x/${r.id}`}
              className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-ink-800/60 sm:px-5"
            >
              <span
                className="grid size-10 shrink-0 place-items-center rounded-xl border border-ink-700 text-ink-300"
                aria-hidden
              >
                <Swords className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-semibold">{line}</span>
                <span className="text-[13px] text-ink-500">{r.roundMin} min · Paper money</span>
              </span>
              {tag}
              <ChevronRight className="size-4 text-ink-500 group-hover:text-paper" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Pager {...page.pager} label="Callouts" />
    </section>
  );
}
