'use client';
// The result page of an event that is over (or was closed before its bell). Everything on it is the server's saved room:
// the final order is the last scored round's result, the story is the ledger. Nothing here depends on a live socket, so it
// reads the same straight after the show, an hour later, or from the start screen on another day.
import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { ActivityFeed, describe, useRoomEvents } from '@/components/show/activity';
import { BoutPlaces } from '@/components/show/bout-note';
import { TraderCards } from '@/components/show/trader-cards';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { fieldText, formatName, signedMoney } from '@/lib/format';
import { AppHeader } from '@/components/account/shell';
import { Recordings } from './broadcast-panel';
import { ContestTrail } from './contest-frame';
import { useHostRoom } from './host-room';

/** Above a finished room: the app's header, then where it sits (Contests › the room › Result) and its state. */
export function ResultBar({ children }: { children: ReactNode }) {
  const { room } = useHostRoom();
  return (
    <>
      <AppHeader />
      <div className="border-b border-ink-800">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 px-4 py-3 sm:px-6">
          <ContestTrail items={[{ label: 'You', href: '/you' }, { label: room.name }]} end={children} />
          <span className="ed-label-mono text-ink-500">
            {formatName(room.play)} · {fieldText(room.size)}
          </span>
        </div>
      </div>
    </>
  );
}

export function Result() {
  const { room, token } = useHostRoom();
  const events = useRoomEvents(room.id, token, 15_000);
  const activity = useMemo(() => events.map((e) => describe(e, room)).filter((x) => x !== null), [events, room]);
  const nameOf = (code: string) => room.seats.find((s) => s.code === code)?.name ?? code;
  /* the rounds that were scored, in order: each with its result (what the server wrote when it ended) */
  const scored = room.heats.flatMap((h) =>
    h.rounds.filter((r) => r.state === 'done' && r.result?.length).map((r) => ({ heat: h, round: r })),
  );
  const last = scored.at(-1);
  const winner = last?.round.result?.find((x) => !x.out);
  const champion = room.state === 'ended' && winner ? nameOf(winner.seat) : null;
  const ended = room.state === 'ended';
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <ResultBar>
        <Pill tone={ended ? 'neutral' : 'amber'}>{ended ? 'Ended' : 'Closed'}</Pill>
      </ResultBar>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <Eyebrow>{ended ? 'Result' : 'Closed before the bell'}</Eyebrow>
          <h1 className="ed-display-l text-[28px] sm:text-[34px]">
            {ended ? 'The show is over' : 'This room is closed'}
          </h1>
          {ended && !scored.length && (
            <p className="text-ink-300">No round was scored: the event ended before any trading.</p>
          )}
        </div>
        <TraderCards
          rounds={scored.map(({ heat, round }) => ({
            heat: heat.name,
            keep: round.keep ?? 1,
            rows: round.result!.map((x) => ({ rank: x.rank, name: nameOf(x.seat), net: x.net ?? 0, out: !!x.out })),
          }))}
          champion={champion}
        />
        <BoutPlaces room={room} />
        {scored.map(({ heat, round }) => (
          <Card key={heat.id + round.n} className="p-5" label={`${heat.name} result`}>
            <Eyebrow tone="muted" className="mb-3">
              {heat.name} · {room.play === 'paper' ? 'ranked on Edge' : 'ranked by realised profit'}
            </Eyebrow>
            <ol className="divide-y divide-ink-700">
              {round.result!.map((x) => (
                <li key={x.seat} className="flex items-center gap-3 py-2.5">
                  <span className="w-6 font-mono text-[14px] text-ink-500">{x.rank}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(x.seat)}</span>
                  <span className="font-mono text-[12px] text-ink-500">{x.seat}</span>
                  {x.edgeOk !== undefined && (
                    <span className="w-14 text-right font-mono tabular-nums" title="Edge">
                      {x.edgeOk && x.edge != null ? (x.edge > 0 ? '+' : '') + x.edge : '—'}
                    </span>
                  )}
                  <span
                    className={cn(
                      'w-24 text-right font-mono tabular-nums',
                      (x.net ?? 0) > 0 ? 'text-long' : (x.net ?? 0) < 0 ? 'text-short' : 'text-ink-300',
                    )}
                  >
                    {signedMoney(x.net ?? 0)}
                  </span>
                  <Pill tone={x.out ? 'neutral' : 'long'}>
                    {x.out ? (round.keep === 1 ? 'Did not win' : 'Out') : round.keep === 1 ? 'Winner' : 'Through'}
                  </Pill>
                </li>
              ))}
            </ol>
          </Card>
        ))}
        {ended && (
          <Card className="p-5" label="The recording">
            <Eyebrow tone="muted" className="mb-2">
              The recording
            </Eyebrow>
            <Recordings room={room} token={token} />
            <p className="text-[13px] text-ink-500">
              The show as it aired. It appears here about a minute after the show ends, and each link works for an hour
              (reload this page for a new one).
            </p>
          </Card>
        )}
        <Card className="p-5" label="What happened">
          <Eyebrow tone="muted" className="mb-2">
            What happened
          </Eyebrow>
          <ActivityFeed items={activity} className="max-h-[360px] overflow-y-auto" />
        </Card>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row-reverse sm:justify-start">
          <Button asChild variant="primary" size="md">
            {/* a bout or solo session starts the next one the same way (Paper, the camera check, on Live at the bell);
                /new alone makes a plain contest, which is another thing */}
            {room.origin?.kind === 'bout' ? (
              <Link href={room.size === 1 ? '/new?bout=1&field=1' : '/new?bout=1'}>
                {room.size === 1 ? 'New solo session' : 'New bout'}
              </Link>
            ) : (
              <Link href="/new">New contest</Link>
            )}
          </Button>
          <Button asChild size="md">
            <Link href="/you">Dashboard</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
