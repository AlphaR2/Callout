'use client';
// The watch link: anyone may open it. It shows only the room's public facts and, once the server streams the show,
// the broadcast itself. Never a made-up name, format or time.
import { Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { showPlan } from '@earnduel/contract';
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
              aria-label="Callout home"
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
          <Player key={hls} src={hls} fallback={stream.data?.fallback ?? null} title={room.name} />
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
                    : room.broadcast
                      ? 'The show is live. The broadcast appears here as soon as the stream starts.'
                      : 'The show is live. It is not broadcast: the results appear here as it happens.'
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
                {(result.rounds.length > 1 ? 'Round by round · ' : '') +
                  (room.play === 'paper' ? 'ranked on Edge' : 'ranked by realised profit')}
              </Eyebrow>
              {result.stopped ? (
                <h2 className="ed-heading-m">Stopped before its last bell: nobody is placed</h2>
              ) : (
                !result.champion && <h2 className="ed-heading-m">No winner: every trader was locked out</h2>
              )}
            </div>
            {result.rounds.map((r) => (
              <div key={r.heat} className="flex flex-col gap-1">
                <span className="ed-label-mono text-ink-500">{r.heat}</span>
                <ol className="divide-y divide-ink-700">
                  {r.rows.map((x) => (
                    <li
                      key={x.rank + x.name}
                      className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 sm:flex"
                    >
                      <span className="w-6 font-mono text-[14px] text-ink-500">{x.rank}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold sm:text-base">{x.name}</span>
                      {/* a phone: the figures go on a line of their own under the name, so the name keeps the row */}
                      <span className="order-last col-start-2 col-end-4 flex items-center gap-4 sm:contents">
                        {x.edgeOk !== undefined && (
                          <span
                            className="font-mono text-[13px] tabular-nums sm:w-14 sm:text-right sm:text-base"
                            title="Edge"
                          >
                            <i className="mr-1 text-[11px] text-ink-500 not-italic sm:hidden">Edge</i>
                            {x.edgeOk && x.edge != null ? (x.edge > 0 ? '+' : '') + x.edge : '—'}
                          </span>
                        )}
                        <span
                          className={
                            'font-mono text-[13px] tabular-nums sm:w-24 sm:text-right sm:text-base ' +
                            (x.net > 0 ? 'text-long' : x.net < 0 ? 'text-short' : 'text-ink-300')
                          }
                        >
                          {signedMoney(x.net)}
                        </span>
                      </span>
                      {!result.stopped && (
                        <Pill tone={x.out ? 'neutral' : 'long'}>
                          {x.out
                            ? r.keep === 1
                              ? 'Did not win'
                              : 'Did not advance'
                            : r.keep === 1
                              ? 'Winner'
                              : 'Through'}
                        </Pill>
                      )}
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
                {live.standings.score === 'pnl'
                  ? 'P&L, open positions included'
                  : room.play === 'paper'
                    ? 'Edge, then realised profit'
                    : 'realised profit'}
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
          bout: !!room.bout,
        }}
      />
    </div>
  );
}

/** HLS playback: native on Safari, hls.js elsewhere (loaded only when there is a stream).
 *
 *  The broadcast is plain HLS (not low-latency HLS) in 4 s segments, so the picture is always several seconds behind the
 *  live socket's standings. What this player controls: it sits two segments from the live edge instead of hls.js's default
 *  three, it catches up a little faster than real time when it falls behind, it recovers from network and media errors by
 *  itself (a stalled picture used to stay frozen until the page was reloaded), it says when it is reconnecting, and it
 *  offers "Go live" when the viewer is far behind. Autoplay needs the video muted, so there is a button to turn the sound on. */
function Player({ src, fallback, title }: { src: string; fallback: string | null; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'playing' | 'reconnecting'>('playing');
  const [muted, setMuted] = useState(true);
  const [behind, setBehind] = useState(0);
  /* Cloudflare Stream carries the show when it is set up and the bucket's HLS is the fallback: when the first address fails
     (its network error, after a couple of tries) the player moves to the second (the parent remounts it if the address changes) */
  const [fell, setFell] = useState(false);
  const play = fell && fallback ? fallback : src;
  const jump = useRef<(() => void) | null>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = play;
      return;
    }
    let destroy: (() => void) | null = null;
    let gone = false;
    void import('hls.js').then(({ default: Hls, Events, ErrorTypes }) => {
      if (gone || !Hls.isSupported()) return;
      /* low-latency HLS (Cloudflare Stream's `protocol=llhls`) is played by hls.js's low-latency mode, which keeps its own
         distance from the live edge; plain HLS sits two segments behind */
      const ll = play.includes('llhls');
      const quick = !!fallback && !fell;
      const h = new Hls({
        lowLatencyMode: ll,
        ...(ll ? {} : { liveSyncDurationCount: 2 }),
        liveMaxLatencyDurationCount: 6,
        maxLiveSyncPlaybackRate: 1.1,
        backBufferLength: 30,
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
      h.on(Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        setState('reconnecting');
        if (d.type === ErrorTypes.NETWORK_ERROR && quick) return void setFell(true);
        if (d.type === ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
        else if (d.type === ErrorTypes.NETWORK_ERROR) {
          /* the playlist is not there (the broadcast restarted, or a blip): try again shortly */
          if (retry) clearTimeout(retry);
          retry = setTimeout(() => h.startLoad(), 2000);
        } else {
          h.destroy();
        }
      });
      h.on(Events.FRAG_LOADED, () => setState('playing'));
      const poll = setInterval(() => setBehind(Math.round(h.latency ?? 0)), 2000);
      destroy = () => {
        clearInterval(poll);
        if (retry) clearTimeout(retry);
        jump.current = null;
        h.destroy();
      };
    });
    return () => {
      gone = true;
      destroy?.();
    };
  }, [play, fallback, fell]);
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
