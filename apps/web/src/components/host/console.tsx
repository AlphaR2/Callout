'use client';
import type { Room } from '@earnduel/contract';
// The host's console during the show: where it is, the clock, the bell and pause (live socket), the standings, who is
// in, and what happened. Before the doors it sends the host to the passes; at the end it shows the result.
import { Pause, Play, Radio, Square } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityFeed, describe, useRoomEvents } from '@/components/show/activity';
import { Countdown } from '@/components/show/countdown';
import { RunOfShow } from '@/components/show/run-of-show';
import { StandingsBoard } from '@/components/show/standings-board';
import { HostMedia, HostVideoRoom, SeatGrid } from '@/components/video/seat-grid';
import { BroadcastPanel } from './broadcast-panel';
import { Director } from './director';
import { HostTerminal } from './host-terminal';
import { VenueBoard } from './venue-board';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Mark, Notice, Pill } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fieldText, formatName } from '@/lib/format';
import { showPosition } from '@/lib/show-clock';
import { ConsoleSkeleton, useHostRoom } from './host-room';

export function HostConsole() {
  const router = useRouter();
  const { room } = useHostRoom();
  useEffect(() => {
    if (room.state === 'draft') router.replace(`/host/${room.id}/passes`);
    else if (room.state === 'doors') router.replace(`/host/${room.id}/go-live`);
  }, [room.state, room.id, router]);
  if (room.state === 'draft' || room.state === 'doors') return <ConsoleSkeleton />;
  if (room.state === 'ended' || room.state === 'closed') return <Result />;
  return <LiveConsole />;
}

function ConsoleBar({ children }: { children: ReactNode }) {
  const { room } = useHostRoom();
  return (
    <header className="sticky top-0 z-[var(--ed-z-chrome)] border-b border-ink-700 bg-ink-950/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Start screen">
            <Mark size={32} />
          </Link>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{room.name}</span>
            <span className="ed-label-mono text-ink-500">
              {formatName(room.play)} · {fieldText(room.size)}
            </span>
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}

function LiveConsole() {
  const { room, token, live, send, put } = useHostRoom();
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /* a host who plays trades C-01 from here (Paper; a venue or Open Floor seat is the guests' own) */
  const [terminal, setTerminal] = useState(false);
  const plays = !!room.hostPlays && room.play === 'paper';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // ticks once a second so the run-of-show progress moves (the countdown keeps its own finer clock)
  const pos = showPosition(room, live.clock, now + live.offset);
  const events = useRoomEvents(room.id);
  const activity = useMemo(() => events.map((e) => describe(e, room)).filter((x) => x !== null), [events, room]);
  const liveOpen = live.status === 'open';
  const players = room.seats.filter((s) => s.role === 'player');

  async function cmd(name: 'pause' | 'resume', label: string) {
    setBusy(name);
    try {
      await send(name, {});
    } catch (e) {
      toast.error(`Could not ${label}`, e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  }
  /** the bell: the first heat at the start, and each next heat after a break (the same room service as the socket) */
  async function ring() {
    setBusy('ring');
    try {
      const out = await data(api.ring({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200);
      put(out.room);
      toast.ok(next ? `The bell · ${next.label}` : 'The bell');
    } catch (e) {
      toast.error('Could not ring the bell', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  /* what the server tells the host (a seat left, dropped, locked, is back): said once, as it happens */
  const told = useRef(0);
  useEffect(() => {
    const fresh = live.notices.slice(told.current);
    told.current = live.notices.length;
    for (const n of fresh) {
      if (/left|dropped|locked/.test(n.kind)) toast.error(n.text);
      else toast.info(n.text);
    }
  }, [live.notices]);
  const next = live.clock?.next ?? null;

  async function end() {
    setBusy('end');
    try {
      const out = await data(
        api.close({ params: { id: room.id }, body: { why: 'host' }, extraHeaders: bearer(token) }),
        200,
      );
      put(out.room);
      setEnding(false);
      toast.ok('The show is over');
    } catch (e) {
      toast.error('Could not end the show', messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <ConsoleBar>
        <div className="flex items-center gap-2">
          <Pill tone={room.state === 'break' ? 'amber' : 'short'} dot>
            {room.state === 'break' ? 'Break' : 'Live'}
          </Pill>
          {plays && (
            <Button size="sm" onClick={() => setTerminal(true)}>
              My terminal
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => setEnding(true)}>
            <Square className="size-3.5" aria-hidden /> End event
          </Button>
        </div>
      </ConsoleBar>
      {plays && terminal && <HostTerminal room={room} token={token} onBack={() => setTerminal(false)} />}
      <HostVideoRoom room={room} hostToken={token}>
        <main
          id="main"
          className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]"
        >
          <div className="flex min-w-0 flex-col gap-6">
            <HostMedia />
            <Card className="flex flex-col gap-5 p-5 sm:p-6" label="The show">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <Eyebrow>{pos.kind === 'round' ? 'On air' : pos.kind === 'break' ? 'Break' : 'The show'}</Eyebrow>
                  <h1 className="font-display text-[34px] leading-none font-bold tracking-tight sm:text-[44px]">
                    {pos.label}
                  </h1>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="ed-label-mono text-ink-500">
                    {pos.paused ? 'Paused' : pos.kind === 'break' ? 'Next round in' : 'Ends in'}
                  </span>
                  <Countdown
                    to={pos.endsAt}
                    offset={live.offset}
                    paused={pos.paused}
                    leftMs={pos.leftMs}
                    label="Time left"
                    className="text-[44px] leading-none font-bold text-signal sm:text-[56px]"
                  />
                </div>
              </div>
              <RunOfShow plan={pos.plan} {...(pos.at ? { at: pos.at } : {})} compact />
              <div className="flex flex-wrap items-center gap-2">
                {pos.awaitingHost ? (
                  <Button variant="primary" size="lg" loading={busy === 'ring'} onClick={ring}>
                    <Radio className="size-4" aria-hidden /> Ring the bell{next ? ` · ${next.label}` : ''}
                  </Button>
                ) : pos.paused ? (
                  <Button
                    variant="primary"
                    loading={busy === 'resume'}
                    disabled={!liveOpen}
                    onClick={() => cmd('resume', 'resume')}
                  >
                    <Play className="size-4" aria-hidden /> Resume
                  </Button>
                ) : (
                  <Button loading={busy === 'pause'} disabled={!liveOpen} onClick={() => cmd('pause', 'pause')}>
                    <Pause className="size-4" aria-hidden /> Pause the clock
                  </Button>
                )}
                <LiveStatus status={live.status} />
              </div>
            </Card>

            <Director room={room} live={live} send={send} />

            <Card className="p-5 sm:p-6" label="Seat cameras">
              <Eyebrow tone="muted" className="mb-3">
                Seat cameras
              </Eyebrow>
              <SeatGrid room={room} />
            </Card>

            {room.play === 'canvas' && <VenueBoard room={room} token={token} />}

            <Card className="p-5 sm:p-6" label="Standings">
              <div className="mb-2 flex items-baseline justify-between">
                <Eyebrow tone="muted">Standings</Eyebrow>
                <span className="text-[13px] text-ink-500">ranked by realised profit after fees</span>
              </div>
              {live.standings ? (
                <StandingsBoard rows={live.standings.rows} />
              ) : (
                <p className="py-6 text-center text-[14px] text-ink-500">
                  The standings arrive from the show as trades fill.
                </p>
              )}
            </Card>
          </div>

          <aside className="flex flex-col gap-6">
            <BroadcastPanel room={room} token={token} />
            <Card className="p-5" label="Seats">
              <Eyebrow tone="muted" className="mb-3">
                In the show · {players.filter((s) => s.state === 'live').length}
              </Eyebrow>
              <ul className="flex flex-col gap-1.5">
                {players.length === 0 && <li className="text-[14px] text-ink-500">Nobody was let in.</li>}
                {players.map((s) => (
                  <li key={s.code} className="flex items-center justify-between gap-3 rounded-lg px-1 py-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[12px] text-ink-500">{s.code}</span>
                      <span className="truncate">{s.name}</span>
                    </span>
                    <SeatState seat={s} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5" label="Activity">
              <Eyebrow tone="muted" className="mb-2">
                Activity
              </Eyebrow>
              <ActivityFeed items={activity.slice(-40)} className="max-h-[420px] overflow-y-auto" />
            </Card>
          </aside>
        </main>
      </HostVideoRoom>

      <Modal
        open={ending}
        onOpenChange={setEnding}
        title="End the show for everyone?"
        description="Trading stops, the standings are final and the result goes on air. This cannot be undone."
        actions={
          <>
            <Button variant="ghost" onClick={() => setEnding(false)}>
              Keep going
            </Button>
            <Button variant="danger" loading={busy === 'end'} onClick={end}>
              End the show
            </Button>
          </>
        }
      />
    </div>
  );
}

function LiveStatus({ status }: { status: string }) {
  const text: Record<string, string> = {
    open: 'Live controls connected',
    connecting: 'Connecting the live controls…',
    reconnecting: 'Reconnecting the live controls…',
    unavailable: 'Live controls are not available on this server yet: the clock follows the round times',
    idle: '',
  };
  return (
    <span
      className={cn('flex items-center gap-2 text-[13px]', status === 'open' ? 'text-long' : 'text-ink-500')}
      role="status"
    >
      <span
        aria-hidden
        className={cn(
          'size-2 rounded-full',
          status === 'open' ? 'bg-long' : status === 'unavailable' ? 'bg-ink-500' : 'animate-pulse bg-amber',
        )}
      />
      {text[status] ?? ''}
    </span>
  );
}

function Result() {
  const { room, live } = useHostRoom();
  const events = useRoomEvents(room.id, 15_000);
  const activity = useMemo(() => events.map((e) => describe(e, room)).filter((x) => x !== null), [events, room]);
  const leader = live.standings?.rows[0];
  return (
    <div className="flex min-h-dvh flex-col">
      <ConsoleBar>
        <Pill>{room.state === 'ended' ? 'Ended' : 'Closed'}</Pill>
      </ConsoleBar>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <Eyebrow>{room.state === 'ended' ? 'Result' : 'Closed before the bell'}</Eyebrow>
          <h1 className="ed-display-l text-[36px] sm:text-[44px]">
            {room.state === 'ended' ? 'The show is over' : 'This room is closed'}
          </h1>
          {leader && (
            <p className="text-[17px] text-ink-300">
              <b className="text-paper">{leader.name}</b> finished first.
            </p>
          )}
        </div>
        {room.state === 'ended' &&
          (live.standings ? (
            <Card className="p-5" label="Final standings">
              <StandingsBoard rows={live.standings.rows} />
            </Card>
          ) : (
            <Notice title="Final standings">The final standings appear here once the show server has sent them.</Notice>
          ))}
        <Card className="p-5" label="What happened">
          <Eyebrow tone="muted" className="mb-2">
            What happened
          </Eyebrow>
          <ActivityFeed items={activity} className="max-h-[360px] overflow-y-auto" />
        </Card>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="primary" size="lg">
            <Link href="/new">New contest</Link>
          </Button>
          <Button asChild size="lg">
            <Link href="/">Start screen</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}

/** a seat's place in the show, with its video connection as LiveKit reports it */
function SeatState({ seat }: { seat: Room['seats'][number] }) {
  const m = seat.media?.state;
  if (seat.state === 'left') return <Pill tone="short">Left</Pill>;
  if (seat.state === 'out') return <Pill>Out</Pill>;
  if (m === 'dropped')
    return (
      <Pill tone="amber" dot>
        Dropped
      </Pill>
    );
  if (m === 'left') return <Pill tone="amber">Video off</Pill>;
  if (seat.state === 'live')
    return (
      <Pill tone="long" dot>
        {m === 'on' ? 'On camera' : 'In'}
      </Pill>
    );
  if (seat.state === 'through') return <Pill tone="long">Through</Pill>;
  return <Pill tone="signal">{seat.state === 'ready' ? 'Ready' : 'Waiting'}</Pill>;
}
