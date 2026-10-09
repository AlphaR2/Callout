'use client';
// The watch link: anyone may open it. It shows only the room's public facts and, once the server streams the show,
// the broadcast itself. Never a made-up name, format or time.
import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { showPlan } from '@earnduel/contract';
import { RulesSheet } from '@/components/show/rules-sheet';
import { StandingsBoard } from '@/components/show/standings-board';
import { TitleCard } from '@/components/show/title-card';
import { TraderCards } from '@/components/show/trader-cards';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Facts, Mark, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { dayIn, fieldText, formatName, signedMoney, timeIn, until } from '@/lib/format';
import { useLive } from '@/lib/live';

export function WatchPage({ roomId }: { roomId: string }) {
  const q = useQuery({
    queryKey: ['watch', roomId],
    queryFn: () => data(api.watch({ params: { id: roomId } }), 200),
    refetchInterval: (query) =>
      query.state.data && ['ended', 'closed'].includes(query.state.data.room.state) ? false : 10_000,
    retry: (n, e) => !(e instanceof ApiFailure && e.status === 404) && n < 3,
  });
  const [rules, setRules] = useState(false);
  /* the broadcast, while it is live */
  const stream = useQuery({
    queryKey: ['watch-stream', roomId],
    queryFn: () => data(api.watchStream({ params: { id: roomId } }), 200),
    refetchInterval: (query) => (query.state.data?.live ? 15_000 : 5_000),
    enabled: !!q.data && !['ended', 'closed'].includes(q.data.room.state),
  });
  /* the live standings: a viewer's token for the live socket (anyone with the watch link) */
  const viewer = useQuery({
    queryKey: ['watch-token', roomId],
    queryFn: () => data(api.watchToken({ params: { id: roomId }, body: {} }), 200),
    enabled: !!q.data && ['doors', 'live', 'break'].includes(q.data.room.state),
    staleTime: 30 * 60_000,
    retry: 1,
  });
  const { live } = useLive(roomId, viewer.data?.token ?? null);

  /* say "I am here" every 25 s, with an id this page made up (no account, nothing stored): the host's viewer count */
  const watching = !!q.data && !['ended', 'closed'].includes(q.data.room.state);
  useEffect(() => {
    if (!watching) return;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
    const ping = () => {
      if (document.visibilityState === 'hidden') return;
      void api.watchPing({ params: { id: roomId }, body: { id } }).catch(() => undefined);
    };
    ping();
    const t = setInterval(ping, 25_000);
    return () => clearInterval(t);
  }, [watching, roomId]);

  if (q.isLoading)
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="aspect-video w-full" />
      </div>
    );
  if (!q.data)
    return (
      <main
        id="main"
        className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center"
      >
        <Mark size={56} />
        <h1 className="ed-display-l text-[30px]">
          {q.error instanceof ApiFailure && q.error.status === 404
            ? 'This show does not exist'
            : 'The show did not load'}
        </h1>
        <p className="text-ink-300">Check the link, or try again in a moment.</p>
      </main>
    );
  const { room, result } = q.data;
  const hls = stream.data?.live ? stream.data.hls : null;
  const plan = showPlan(room.size, room.drum);
  const at = room.timing?.mode === 'at' && room.timing.at ? room.timing.at : null;
  const state =
    room.state === 'live'
      ? { label: 'Live', tone: 'short' as const }
      : room.state === 'break'
        ? { label: 'Break', tone: 'amber' as const }
        : room.state === 'ended'
          ? { label: 'Ended', tone: 'neutral' as const }
          : room.state === 'closed'
            ? { label: 'Closed', tone: 'neutral' as const }
            : { label: 'Starting soon', tone: 'signal' as const };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-ink-700">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Mark size={28} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{room.name}</span>
              <span className="ed-label-mono text-ink-500">
                {formatName(room.play)} · {fieldText(room.size)}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Pill tone={state.tone} dot>
              {state.label}
            </Pill>
            <Button size="sm" onClick={() => setRules(true)}>
              Rules
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Share the watch link"
              onClick={async () => {
                const url = window.location.href;
                try {
                  if (navigator.share) await navigator.share({ title: room.name, url });
                  else {
                    await navigator.clipboard.writeText(url);
                    toast.ok('Watch link copied');
                  }
                } catch {
                  /* the person closed the share sheet */
                }
              }}
            >
              <Share2 className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
        {hls ? (
          <Player src={hls} title={room.name} />
        ) : (
          <div className="relative">
            <TitleCard
              room={room.name}
              round={result?.champion ?? plan.rounds[0]!.name}
              meta={
                result?.champion
                  ? `The champion · ${formatName(room.play).toUpperCase()} · ${fieldText(room.size)}`
                  : `Round 1 of ${plan.rounds[0]!.of} · ${plan.rounds[0]!.seats} → ${plan.rounds[0]!.keep} · ${room.drum.roundMin} min · ${formatName(room.play).toUpperCase()}`
              }
              tag={
                room.state === 'live' ? 'LIVE' : room.state === 'ended' || room.state === 'closed' ? 'ENDED' : 'SOON'
              }
              ended={room.state === 'ended' || room.state === 'closed'}
            />
          </div>
        )}
        <div className="grid gap-6 md:grid-cols-[1fr_320px]">
          <Card className="flex flex-col gap-2 p-5" label="About this show">
            <Eyebrow>
              {room.state === 'ended'
                ? 'The show is over'
                : room.state === 'live' || room.state === 'break'
                  ? 'On now'
                  : 'Coming up'}
            </Eyebrow>
            <h1 className="ed-heading-m">{room.name}</h1>
            <p className="text-ink-300">
              {room.state === 'live' || room.state === 'break'
                ? hls
                  ? 'Live now.'
                  : 'The show is live. The broadcast appears here as soon as the stream starts.'
                : room.state === 'ended'
                  ? 'This show has finished.'
                  : at
                    ? `Doors at ${timeIn(at)} · ${until(at)}.`
                    : 'It starts when the host goes live. Keep this page open.'}
            </p>
            {live.clock?.watching != null && live.clock.watching > 0 && (
              <p className="font-mono text-[13px] text-ink-300" aria-live="polite">
                {live.clock.watching} watching now
              </p>
            )}
          </Card>
          <Card className="px-5 py-2" label="The show">
            <Facts
              rows={[
                ['Format', `${formatName(room.play)} · ${fieldText(room.size)}`],
                ['Rounds', `${plan.rounds.length} × ${room.drum.roundMin} min`],
                ['Running time', `${plan.totalMin} min`],
                ...(at ? ([['Doors', `${timeIn(at)} · ${dayIn(at)}`]] as Array<[string, string]>) : []),
              ]}
            />
          </Card>
        </div>
        {result && (
          <Card className="flex flex-col gap-4 p-5" label="The result">
            <div className="flex flex-col gap-1">
              <Eyebrow tone="muted">The result · ranked by realised profit</Eyebrow>
              <h2 className="ed-heading-m">
                {result.champion ? (
                  <>
                    <span className="text-volt">{result.champion}</span> won the show
                  </>
                ) : (
                  'No winner: every trader was locked out'
                )}
              </h2>
            </div>
            <TraderCards rounds={result.rounds} champion={result.champion} />
            <Eyebrow tone="muted">Round by round</Eyebrow>
            {result.rounds.map((r) => (
              <div key={r.heat} className="flex flex-col gap-1">
                <span className="ed-label-mono text-ink-500">{r.heat}</span>
                <ol className="divide-y divide-ink-700">
                  {r.rows.map((x) => (
                    <li key={x.rank + x.name} className="flex items-center gap-3 py-2">
                      <span className="w-6 font-mono text-[14px] text-ink-500">{x.rank}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span>
                      <span
                        className={
                          'w-24 text-right font-mono tabular-nums ' +
                          (x.net > 0 ? 'text-long' : x.net < 0 ? 'text-short' : 'text-ink-300')
                        }
                      >
                        {signedMoney(x.net)}
                      </span>
                      <Pill tone={x.out ? 'neutral' : 'long'}>
                        {x.out ? 'Did not advance' : r.keep === 1 ? 'Winner' : 'Through'}
                      </Pill>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </Card>
        )}
        {live.standings && live.standings.rows.length > 0 && (
          <Card className="p-5" label="Standings">
            <div className="mb-2 flex items-baseline justify-between">
              <Eyebrow tone="muted">
                Standings{live.clock?.segment.label ? ` · ${live.clock.segment.label}` : ''}
              </Eyebrow>
              <span className="text-[13px] text-ink-500">
                {live.standings.score === 'pnl' ? 'P&L, open positions included' : 'realised profit'}
              </span>
            </div>
            <StandingsBoard rows={live.standings.rows} score={live.standings.score} />
          </Card>
        )}
      </main>
      <RulesSheet
        open={rules}
        onOpenChange={setRules}
        facts={{
          room: {
            name: room.name,
            play: room.play,
            size: room.size,
            drum: room.drum,
            timing: room.timing ?? { mode: 'now' },
          },
        }}
      />
    </div>
  );
}

/** HLS playback: native on Safari, hls.js elsewhere (loaded only when there is a stream). */
function Player({ src, title }: { src: string; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = src;
      return;
    }
    let destroy: (() => void) | null = null;
    void import('hls.js').then(({ default: Hls }) => {
      if (!Hls.isSupported()) return;
      const h = new Hls({ lowLatencyMode: true });
      h.loadSource(src);
      h.attachMedia(el);
      destroy = () => h.destroy();
    });
    return () => destroy?.();
  }, [src]);
  return (
    <video
      ref={video}
      controls
      autoPlay
      muted
      playsInline
      className="aspect-video w-full rounded-xl bg-ink-950"
      aria-label={`${title}, the broadcast`}
    />
  );
}
