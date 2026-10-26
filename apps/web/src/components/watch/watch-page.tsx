'use client';
// The watch link: anyone may open it. It shows only the room's public facts and, once the server streams the show,
// the broadcast itself. Never a made-up name, format or time.
import { Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { showPlan } from '@earnduel/contract';
import {
  PLAYLIST_ERRORS,
  playbackSample,
  reloadDelayMs,
  reports,
  stripDelaySec,
  stallMeter,
  stripPoint,
  warmedUp,
} from '@/components/watch/playback-sample';
import { Confetti } from '@/components/show/celebration';
import { RulesSheet } from '@/components/show/rules-sheet';
import { StandingsBoard } from '@/components/show/standings-board';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Facts, Mark, Pill, Skeleton } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, statusOf } from '@/lib/api';
import { rest, useWatchQuery, useWatchStreamQuery, useWatchTokenQuery } from '@/store/api';
import { dayIn, fieldText, formatName, signedMoney, timeIn, until } from '@/lib/format';
import { useLive } from '@/lib/live';

export function WatchPage({ roomId }: { roomId: string }) {
  /* the room's public facts, asked every 10 s until the show is over */
  const seen = rest.endpoints.watch.useQueryState(roomId);
  const q = useWatchQuery(roomId, {
    pollingInterval: seen.data && ['ended', 'closed'].includes(seen.data.room.state) ? 0 : 10_000,
  });
  const [rules, setRules] = useState(false);
  /* the broadcast, while it is live */
  const seenStream = rest.endpoints.watchStream.useQueryState(roomId);
  const stream = useWatchStreamQuery(roomId, {
    skip: !q.data || ['ended', 'closed'].includes(q.data.room.state),
    pollingInterval: seenStream.data?.live ? 15_000 : 5_000,
  });
  /* the live standings: a viewer's token for the live socket (anyone with the watch link) */
  const viewer = useWatchTokenQuery(roomId, {
    skip: !q.data || !['doors', 'live', 'break'].includes(q.data.room.state),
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
          {statusOf(q.error) === 404 ? 'This show does not exist' : 'The show did not load'}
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

  /* the room's sponsor, said the same way before, during and after the show */
  const sponsor = room.sponsor ? (
    <p className="text-[13px] text-ink-300">
      Presented by{' '}
      {room.sponsor.url ? (
        <a
          href={room.sponsor.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-semibold text-paper underline-offset-2 hover:underline"
        >
          {room.sponsor.name}
        </a>
      ) : (
        <b className="font-semibold text-paper">{room.sponsor.name}</b>
      )}
    </p>
  ) : null;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-ink-700">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* the way out: the front door (a signed-in viewer lands on their dashboard) */}
            <Link
              href="/"
              aria-label="EarnDuel home"
              className="shrink-0 rounded-lg focus-visible:ring-2 focus-visible:ring-signal"
            >
              <Mark size={28} />
            </Link>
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
          <Player
            key={hls}
            roomId={roomId}
            src={hls}
            fallback={stream.data?.fallback ?? null}
            title={room.name}
            telemetry={stream.data?.telemetry ?? null}
            bench={!!stream.data?.bench}
            offset={live.offset}
          />
        ) : (
          <div className="relative">
            <Confetti play={result?.champion && (room.state === 'ended' || room.state === 'closed') ? roomId : null} />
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
        {room.state === 'ended' || room.state === 'closed' ? (
          <div className="flex flex-col gap-1">
            <p className="ed-label-mono text-ink-500">
              {plan.rounds.length === 1 ? '1 round' : `${plan.rounds.length} rounds`} · {room.drum.roundMin} min
              {plan.rounds.length > 1 ? ' each' : ''}
            </p>
            {sponsor}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-[1fr_320px]">
            <Card className="flex flex-col gap-2 p-5" label="About this show">
              <Eyebrow>{room.state === 'live' || room.state === 'break' ? 'On now' : 'Coming up'}</Eyebrow>
              <h1 className="ed-heading-m">{room.name}</h1>
              <p className="text-ink-300">
                {room.state === 'live' || room.state === 'break'
                  ? hls
                    ? 'Live now.'
                    : 'The show is live. The broadcast appears here as soon as the stream starts.'
                  : at
                    ? `Doors at ${timeIn(at)} · ${until(at)}.`
                    : 'It starts when the host goes live. Keep this page open.'}
              </p>
              {sponsor}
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
        )}
        {result && (
          <Card className="flex flex-col gap-4 p-5" label="The result">
            <div className="flex flex-col gap-1">
              <Eyebrow tone="muted">
                {result.rounds.length > 1 ? 'Round by round · ranked by realised profit' : 'Ranked by realised profit'}
              </Eyebrow>
              {!result.champion && <h2 className="ed-heading-m">No winner: every trader was locked out</h2>}
            </div>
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
                        {x.out
                          ? r.keep === 1
                            ? 'Did not win'
                            : 'Did not advance'
                          : r.keep === 1
                            ? 'Winner'
                            : 'Through'}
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
            mode: room.mode,
          },
        }}
      />
    </div>
  );
}

/** HLS playback: hls.js wherever the browser can run it, the native player where it cannot (loaded only when there is a stream).
 *
 *  Viewers play Cloudflare Stream's low-latency HLS when it carries the show (hls.js keeps its own short distance from the
 *  live edge), else the bucket's plain HLS in short segments, a few seconds further behind. What this player controls: it
 *  catches up a little faster than real time when it falls behind, it recovers from network and media errors by itself (a
 *  stalled picture used to stay frozen until the page was reloaded), it says when it is reconnecting, and it offers "Go
 *  live" when the viewer is far behind. When the server asks (a share of viewers, `telemetry`), every 10 s while the picture
 *  plays it tells the server how far behind live it is and how often it stalled (nothing about the person): the real delay
 *  from the stream's own clock, corrected by the server's time, and in a latency test the delay read from the clock strip.
 *  Autoplay needs the video muted, so there is a button to turn the sound on. */
function Player({
  roomId,
  src,
  fallback,
  title,
  telemetry,
  bench,
  offset,
}: {
  roomId: string;
  src: string;
  fallback: string | null;
  title: string;
  telemetry: { sample: number } | null;
  bench: boolean;
  /** the server's time minus this device's (ms), from the live socket */
  offset: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'playing' | 'reconnecting'>('playing');
  const [muted, setMuted] = useState(true);
  const [behind, setBehind] = useState(0);
  /* Cloudflare Stream carries the show when it is set up and the bucket's HLS is the fallback: when the first address fails
     (its network error, after a couple of tries) the player moves to the second (the parent remounts it if the address changes) */
  const [fell, setFell] = useState(false);
  const play = fell && fallback ? fallback : src;
  const jump = useRef<(() => void) | null>(null);
  /** the playlist-edge distance (hls.js), and the time of the frame on screen by the stream's clock (ms) */
  const latency = useRef<number | null>(null);
  const frameAt = useRef<(() => number | null) | null>(null);
  const offsetRef = useRef(offset);
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let destroy: (() => void) | null = null;
    let gone = false;
    void import('hls.js').then(({ default: Hls, Events, ErrorTypes }) => {
      if (gone) return;
      /* hls.js wherever the browser can run it: Chrome plays HLS natively now too, and its own player sits far from the live
         edge, knows nothing of the fallback address and says nothing of how far behind it is. The native player is only for
         browsers without media source extensions (an iPhone's Safari); its distance from the live edge is read from what it
         can seek to. */
      if (!Hls.isSupported()) {
        if (!el.canPlayType('application/vnd.apple.mpegurl')) return;
        el.src = play;
        const poll = setInterval(() => {
          const r = el.seekable;
          latency.current = r.length ? Math.max(0, r.end(r.length - 1) - el.currentTime) : null;
        }, 2000);
        /* Safari's player knows the stream's clock: the playlist's first date plus the time played */
        frameAt.current = () => {
          const start = (el as HTMLVideoElement & { getStartDate?: () => Date }).getStartDate?.().getTime();
          return start && Number.isFinite(start) ? start + el.currentTime * 1000 : null;
        };
        destroy = () => {
          clearInterval(poll);
          latency.current = null;
          frameAt.current = null;
        };
        return;
      }
      /* low-latency HLS (Cloudflare Stream's `protocol=llhls`) is played by hls.js's low-latency mode, which keeps its own
         distance from the live edge; plain HLS sits two segments behind */
      const ll = play.includes('llhls');
      const quick = !!fallback && !fell;
      const h = new Hls({
        lowLatencyMode: ll,
        ...(ll
          ? { liveSyncDuration: 2.5, liveMaxLatencyDuration: 7 }
          : { liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 6 }),
        maxLiveSyncPlaybackRate: 1.15,
        backBufferLength: 15,
        /* with a fallback to move to, give the first address only a couple of tries (about 5 s) before the network error
           that moves the player over; with nowhere to go, keep trying */
        manifestLoadingMaxRetry: quick ? 2 : 8,
        levelLoadingMaxRetry: quick ? 2 : 8,
        fragLoadingMaxRetry: quick ? 2 : 8,
      });
      h.loadSource(play);
      h.attachMedia(el);
      jump.current = () => {
        if (h.liveSyncPosition != null) el.currentTime = h.liveSyncPosition;
        void el.play().catch(() => {});
      };
      let retry: ReturnType<typeof setTimeout> | null = null;
      let reloads = 0;
      h.on(Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        setState('reconnecting');
        if (d.type === ErrorTypes.NETWORK_ERROR && quick) return void setFell(true);
        if (d.type === ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
        else if (d.type === ErrorTypes.NETWORK_ERROR) {
          if (retry) clearTimeout(retry);
          /* the playlist itself did not load (often: not written yet, the first seconds of a broadcast): restarting the
             segment loader cannot help without a playlist, so the address is loaded again, sooner first, then every 10 s.
             A segment or level that failed (a blip) only needs the loader restarted. */
          retry = PLAYLIST_ERRORS.has(d.details)
            ? setTimeout(() => h.loadSource(play), reloadDelayMs(reloads++))
            : setTimeout(() => h.startLoad(), 2000);
        } else {
          h.destroy();
        }
      });
      h.on(Events.FRAG_LOADED, () => {
        reloads = 0;
        setState('playing');
      });
      /* the frame on screen, by the stream's own clock (EXT-X-PROGRAM-DATE-TIME), when the playlist carries it */
      frameAt.current = () => h.playingDate?.getTime() ?? null;
      const poll = setInterval(() => {
        latency.current = h.latency ?? null;
        setBehind(Math.round(h.latency ?? 0));
      }, 2000);
      destroy = () => {
        clearInterval(poll);
        if (retry) clearTimeout(retry);
        jump.current = null;
        latency.current = null;
        frameAt.current = null;
        h.destroy();
      };
    });
    return () => {
      gone = true;
      destroy?.();
    };
  }, [play, fallback, fell]);
  /* every 10 s: how far behind live, and how many times (and for how long) the picture waited for data since the last
     sample, counting only the waits the viewer could see (see stallMeter) */
  useEffect(() => {
    const el = video.current;
    /* only the share of viewers the server asked for reports (decided once for this player) */
    if (!el || !telemetry || !reports(telemetry.sample, Math.random())) return;
    const meter = stallMeter();
    const visible = () => document.visibilityState === 'visible';
    const playing = () => meter.playing(Date.now(), visible());
    const waiting = () => meter.waiting(Date.now(), visible());
    el.addEventListener('playing', playing);
    el.addEventListener('waiting', waiting);
    /* a latency test: the clock strip is read from the picture itself (a canvas the size of the strip's row) */
    const strip = bench ? document.createElement('canvas') : null;
    const readStrip = (now: number) => {
      if (!strip || !el.videoWidth) return null;
      const scale = el.videoWidth / 1920;
      strip.width = el.videoWidth;
      strip.height = Math.ceil(24 * scale);
      const g = strip.getContext('2d', { willReadFrequently: true });
      if (!g) return null;
      try {
        g.drawImage(el, 0, 0, el.videoWidth, strip.height, 0, 0, el.videoWidth, strip.height);
        return stripDelaySec((i) => {
          const p = stripPoint(i);
          const d = g.getImageData(Math.floor(p.x * scale), Math.floor(p.y * scale), 1, 1).data;
          return (d[0]! + d[1]! + d[2]!) / 3 > 128;
        }, now);
      } catch {
        return null; // a picture the canvas may not read
      }
    };
    /* a player that was hidden, paused or stalled catches up to live over its first seconds: a sample taken then is the
       catch-up (a tab brought back after minutes read 44 s behind, then 11 s ten seconds later), not how the stream plays.
       So a sample waits until the picture has played on screen for WARM_UP_MS (15 s) without a break. */
    let steadySince: number | null = null;
    const broke = () => (steadySince = null);
    const hiding = () => {
      broke();
      if (!visible()) meter.hidden();
    };
    document.addEventListener('visibilitychange', hiding);
    el.addEventListener('pause', broke);
    el.addEventListener('waiting', broke);
    el.addEventListener('seeking', broke);
    const t = setInterval(() => {
      /* only while the picture is really playing: a frozen or hidden player has no delay to tell */
      if (document.visibilityState === 'hidden' || el.paused || el.readyState < 3) return void broke();
      steadySince ??= Date.now();
      if (!warmedUp(steadySince, Date.now())) return;
      const now = Date.now() + offsetRef.current;
      const at = frameAt.current?.() ?? null;
      const body = playbackSample({
        play,
        fallback,
        clockSec: at != null ? (now - at) / 1000 : null,
        edgeSec: latency.current,
        glassSec: readStrip(now),
        ...meter.peek(),
      });
      if (!body) return;
      meter.take();
      void api.watchPlayback({ params: { id: roomId }, body }).catch(() => undefined);
    }, 10_000);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', hiding);
      el.removeEventListener('pause', broke);
      el.removeEventListener('waiting', broke);
      el.removeEventListener('seeking', broke);
      el.removeEventListener('playing', playing);
      el.removeEventListener('waiting', waiting);
    };
  }, [roomId, play, fallback, telemetry, bench]);
  return (
    <div className="relative">
      <video
        ref={video}
        controls
        autoPlay
        muted={muted}
        playsInline
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        className="aspect-video w-full rounded-xl bg-ink-950"
        aria-label={`${title}, the broadcast`}
      />
      {state === 'reconnecting' && (
        <div
          role="status"
          className="absolute inset-0 grid place-items-center rounded-xl bg-ink-950/70 text-center text-[14px] text-paper"
        >
          Reconnecting to the broadcast…
        </div>
      )}
      <div className="absolute left-3 top-3 flex gap-2">
        {muted && (
          <Button size="sm" onClick={() => setMuted(false)}>
            Tap for sound
          </Button>
        )}
        {behind > 12 && (
          <Button size="sm" onClick={() => jump.current?.()}>
            Go live
          </Button>
        )}
      </div>
    </div>
  );
}
