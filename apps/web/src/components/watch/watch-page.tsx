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
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Facts, Mark, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { dayIn, fieldText, formatName, timeIn, until } from '@/lib/format';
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
    refetchInterval: 10_000,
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
  const { room } = q.data;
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
              round={plan.rounds[0]!.name}
              meta={`Round 1 of ${plan.rounds[0]!.of} · ${plan.rounds[0]!.seats} → ${plan.rounds[0]!.keep} · ${room.drum.roundMin} min · ${formatName(room.play).toUpperCase()}`}
              tag={room.state === 'live' ? 'LIVE' : 'SOON'}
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
        {live.standings && live.standings.rows.length > 0 && (
          <Card className="p-5" label="Standings">
            <div className="mb-2 flex items-baseline justify-between">
              <Eyebrow tone="muted">
                Standings{live.clock?.segment.label ? ` · ${live.clock.segment.label}` : ''}
              </Eyebrow>
              <span className="text-[13px] text-ink-500">realised profit after fees</span>
            </div>
            <StandingsBoard rows={live.standings.rows} />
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
