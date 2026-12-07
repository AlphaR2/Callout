'use client';
// The founder's live console (V7 at tag v7-final: ed-producer.js PED.build, reshaped by ed-rail R231 and ed-minimal
// R225), on the rework's server. One screen, no page scroll:
//   the HUD band · Back, and the take when one is running · the 1920×1080 program · the timeline · the bell bar · the dock
// and the rail on the right (Show, Watch, Seats, Director, Terminal), each opening a sheet. Go live, the doors, the
// bell and every round run from here.
import type { Decision, DirectorLogLine, StageInput } from '@earnduel/stage';
import { ArrowLeft, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { describe, useRoomEvents } from '@/components/show/activity';
import { ProgramCanvas } from '@/components/stage/program';
import { useSeatFaces } from '@/components/stage/seat-faces';
import { useTrackVideos } from '@/components/stage/track-videos';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { DeviceCheck } from '@/components/guest/device-check';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { useHost } from '@/lib/host';
import { ApiFailure, api, bearer, data, messageOf } from '@/lib/api';
import { rest } from '@/store/api';
import { useAppDispatch } from '@/store';
import { cn } from '@/lib/cn';
import { stageInput } from '@/lib/stage-input';
import { BroadcastPanel } from '../broadcast-panel';
import { HostTerminal } from '../host-terminal';
import { useHostRoom } from '../host-room';
import { DirectorSheet, type DirectorTab } from './director-sheet';
import { Dock, MoreMenu } from './dock';
import { DoorsBar, chipsOf } from './doors-bar';
import { Hud } from './hud';
import { mmss } from './led7';
import { model, signed, toneOf, useNow, type Model, type Phase } from './model';
import { Rail, RailSheet, type RailItem, type RailKey } from './rail';
import { SeatsSheet } from './seats-sheet';
import { TraderCharts } from './trader-charts';
import { Sources, SourcesBar } from './sources';
import { BellCountdown } from '@/components/show/bell-countdown';
import { finalField, useChampionCrowd } from '@/components/show/celebration';
import { ShowSheet } from './show-sheet';
import { shouldAutoTake, takeKey, useTake } from './take';
import { WrapUp } from './wrap-up';
import { Timeline } from './timeline';
import './producer.css';

export function Producer({ onFinished }: { onFinished(): void }) {
  /* the video connection is the room layout's (host-room.tsx): the console only uses it */
  return <Console onFinished={onFinished} />;
}

function Console({ onFinished }: { onFinished(): void }) {
  const dispatch = useAppDispatch();
  const { room, token, live, send, refresh, put } = useHostRoom();
  const router = useRouter();
  const forget = useHost((s) => s.forget);
  const wall = useNow(500);
  const m = useMemo(() => model(room, live, wall), [room, live, wall]);
  const take = useTake();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<RailKey | null>(null);
  const [tab, setTab] = useState<DirectorTab>('director');
  const [focus, setFocus] = useState<string | null>(null);
  const [terminal, setTerminal] = useState(false);
  const [ending, setEnding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /* the wrap-up after the show: the result, and the video to save */
  const [wrap, setWrap] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [onAir, setOnAir] = useState<Decision | null>(null);
  const [log, setLog] = useState<DirectorLogLine[]>([]);
  const plays = !!room.hostPlays && room.play === 'paper';
  const H = bearer(token);

  /* the timeline's middle: the latest thing that happened, or V7's quiet line */
  const events = useRoomEvents(room.id, token);
  const mid = useMemo(() => {
    for (let i = events.length - 1; i >= 0; i--) {
      const d = describe(events[i]!, room);
      if (d) return d.text.toUpperCase();
    }
    return 'THE DESK IS QUIET';
  }, [events, room]);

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

  /* the champion on air: the crowd in the host's ear too (when the host has the show's sound on) */
  useChampionCrowd(live.cues, finalField(room));

  /* the show is over: V7's line, once */
  const saidOver = useRef(false);
  useEffect(() => {
    if (m.phase === 'done' && !saidOver.current) {
      saidOver.current = true;
      toast.info('THE SHOW IS OVER', 'End it from the session card, then save the video from the wrap-up.');
    }
  }, [m.phase]);

  async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.ok(ok);
      await refresh();
    } catch (e) {
      toast.error('That did not work', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  /* a bout (solo or with people) checks the host's camera and mic once per device before the doors open */
  const [checking, setChecking] = useState(false);
  const checkKey = `callout.devcheck.${room.id}`;
  const checked = () => {
    try {
      return sessionStorage.getItem(checkKey) === '1';
    } catch {
      return false;
    }
  };
  const goLive = () => {
    if (room.origin?.kind === 'bout' && !checked()) {
      setChecking(true);
      return Promise.resolve();
    }
    return openDoors();
  };
  const openDoors = () =>
    act(
      'golive',
      async () => put((await data(api.doors({ params: { id: room.id }, body: {}, extraHeaders: H }), 200)).room),
      'ON AIR · THE DOORS ARE OPEN · RING THE BELL WHEN EVERYONE IS IN',
    );
  /* the bell, from the slider: the same rule as the Ring the bell button (everyone in, or the host chooses Ring anyway) */
  const ringBell = () => {
    const out = chipsOf(room).filter((c) => !c.ok);
    if (out.length) {
      toast.info(
        `${out.length} not in yet`,
        `Let them in, or use Ring anyway on the bell bar to start without ${out.length > 1 ? 'them' : out[0]!.name}.`,
      );
      return;
    }
    void act(
      'ring',
      async () => put((await data(api.ring({ params: { id: room.id }, body: {}, extraHeaders: H }), 200)).room),
      'THE BELL RINGS IN 15 S · ROUND ONE NEXT',
    );
  };
  const offAir = () => {
    if (m.phase === 'doors' || m.phase === 'countdown')
      void act(
        'close',
        async () => put((await data(api.closeDoors({ params: { id: room.id }, body: {}, extraHeaders: H }), 200)).room),
        'DOORS CLOSED · OFF AIR · NOTHING STARTED',
      );
    else setEnding(true);
  };
  const hold = {
    can: (m.phase === 'live' || m.phase === 'held') && live.status === 'open',
    held: m.phase === 'held',
    toggle: () =>
      void send(m.phase === 'held' ? 'resume' : 'pause', {}).catch((e) =>
        toast.error('The clock did not take it', e instanceof Error ? e.message : undefined),
      ),
  };
  /* Ending the event is the server's act (it closes the round flat, writes the result, ends the room and closes the video
     room); this page only asks, then shows what the server says. Then the wrap-up: the take is finished and waits for
     Save to this device; Finish leaves (the camera, mic and screen stop, the producer unmounts) for the result page. */
  async function endEvent() {
    setBusy('end');
    try {
      put((await data(api.close({ params: { id: room.id }, body: { why: 'host' }, extraHeaders: H }), 200)).room);
      setEnding(false);
      finishShow();
    } catch (e) {
      toast.error('Could not end the event', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  /* the session bar's End the show (a show that finished on its own): ask the server to close it out (a no-op if it is
     already ended, but it also closes the video room), then leave */
  async function endShow() {
    setBusy('end');
    try {
      put((await data(api.close({ params: { id: room.id }, body: { why: 'host' }, extraHeaders: H }), 200)).room);
    } catch {
      /* already over on the server: leaving is still right */
    }
    setBusy(null);
    finishShow();
  }
  /* a duel that has not gone on air can be thrown away: the server refuses once it has started */
  async function deleteDuel() {
    setBusy('delete');
    try {
      /* a phone's connection can drop under the request while the server still finishes it: ask once more, and a duel
         the server no longer knows (404) is a duel that is gone */
      try {
        await data(api.deleteRoom({ params: { id: room.id }, body: {}, extraHeaders: H }), 200);
      } catch (first) {
        if (!(first instanceof ApiFailure) || (first.status !== 0 && first.status !== 404)) throw first;
        if (first.status === 0) {
          await new Promise((r) => setTimeout(r, 1500));
          try {
            await data(api.deleteRoom({ params: { id: room.id }, body: {}, extraHeaders: H }), 200);
          } catch (again) {
            if (!(again instanceof ApiFailure) || again.status !== 404) throw again;
          }
        }
      }
      forget(room.id);
      dispatch(rest.util.invalidateTags(['Me']));
      router.push('/you');
    } catch (e) {
      toast.error('Could not delete the duel', messageOf(e));
      setBusy(null);
    }
  }
  /* the show is over: stop this browser's copy (so it can be saved) and show the wrap-up; the host leaves with Finish */
  function finishShow() {
    if (take.recording) take.stop();
    setWrap(true);
  }
  /* leave: finish the take if it still runs, then hand over to the result page. Nothing downloads by itself: the video is
     saved only with Save to this device (the wrap-up asks before leaving one unsaved) */
  const [leaving, setLeaving] = useState(false);
  function leave() {
    setLeaving(true);
    if (take.recording) take.stop();
  }
  useEffect(() => {
    if (!leaving || take.recording) return;
    dispatch(rest.util.invalidateTags([{ type: 'HostRoom', id: room.id }]));
    onFinished();
  }, [leaving, take.recording, room.id, onFinished, dispatch]);

  /* One copy a show, from Go live: the take starts when this console sees the room go on air (draft to the doors), so the
     video has everyone arriving, and runs to the end (Record never stops it, so a show is one file). A console opened on
     a show already running does not start one by itself: Record does, once. A refresh of this tab does: the mark is kept
     for the tab, and the new page starts the copy again from that moment. The console redraws about twice a second,
     so the start waits on animation frames for the program canvas, never on a timer a redraw would clear. */
  const autoTake = useRef(false);
  const [openedAt] = useState(room.state);
  const startTake = take.start;
  useEffect(() => {
    if (room.state === 'ended' || room.state === 'closed') sessionStorage.removeItem(takeKey(room.id));
  }, [room.state, room.id]);
  useEffect(() => {
    const resume = sessionStorage.getItem(takeKey(room.id)) === '1';
    if (
      !shouldAutoTake({
        openedAt,
        state: room.state,
        supported: take.supported,
        recording: take.recording,
        ready: take.ready,
        started: autoTake.current,
        resume,
      })
    )
      return;
    let stop = false;
    const begin = () => {
      if (stop || autoTake.current) return;
      if (!canvas.current) {
        requestAnimationFrame(begin);
        return;
      }
      autoTake.current = true;
      sessionStorage.setItem(takeKey(room.id), '1');
      startTake(canvas.current);
      toast.info(
        'RECORDING',
        resume ? 'This copy starts again from now.' : 'A copy of the show is being recorded on this computer.',
      );
    };
    begin();
    return () => {
      stop = true;
    };
  }, [openedAt, room.state, room.id, take.supported, take.recording, take.ready, startTake]);
  /* a recording that is not saved yet must not vanish with a closed tab */
  useEffect(() => {
    if (!take.recording && !(take.ready && !take.saved)) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [take.recording, take.ready, take.saved]);

  const waiting = room.passes.filter(
    (p) => p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting'),
  ).length;
  const seated = chipsOf(room).filter((c) => c.ok).length;
  const watch = typeof window !== 'undefined' && room.links?.watch ? window.location.origin + room.links.watch : null;

  const rail: RailItem[] = [
    {
      k: 'show',
      label: 'Show',
      status: m.phase === 'doors' ? 'Ring' : m.phase === 'countdown' ? `Round ${mmss(m.left ?? 0)}` : m.led.text,
      ...(m.phase === 'doors'
        ? { state: 'doors' as const, badge: 'doors' as const }
        : m.phase === 'countdown'
          ? { state: 'bell' as const, badge: 'bell' as const }
          : m.phase === 'live' || m.phase === 'break' || m.phase === 'held'
            ? { state: 'live' as const, badge: 'live' as const }
            : {}),
      on: sheet === 'show',
    },
    {
      k: 'watch',
      label: 'Watch',
      status: m.phase === 'live' || m.phase === 'break' || m.phase === 'held' ? 'Live' : '',
      on: sheet === 'watch',
    },
    {
      k: 'seats',
      label: 'Seats',
      status: waiting ? `${waiting} waiting` : `${seated}/${room.size}`,
      ...(waiting ? { badge: 'doors' as const } : {}),
      on: sheet === 'seats',
    },
    ...(room.play === 'paper'
      ? [
          {
            k: 'charts' as const,
            label: 'Charts',
            status: m.phase === 'live' || m.phase === 'break' || m.phase === 'held' ? 'Live' : 'Traders',
            on: sheet === 'charts',
          },
        ]
      : []),
    {
      k: 'director',
      label: 'Director',
      status: live.director?.mode === 'manual' ? 'Manual' : 'Auto',
      on: sheet === 'director',
    },
    ...(plays ? [{ k: 'term' as const, label: 'Terminal', status: 'Trade', on: terminal }] : []),
  ];

  const doorsBar = (inRail: boolean) => (
    <DoorsBar
      room={room}
      token={token}
      m={m}
      refresh={refresh}
      openSeats={(id) => {
        setFocus(id ?? null);
        setSheet('seats');
      }}
      onEnd={endShow}
      goLive={() => void goLive()}
      inRail={inRail}
    />
  );

  return (
    <>
      <BellCountdown clock={live.clock} offset={live.offset} who="host" />
      <main id="main" className="pd" aria-label="The console">
        <Hud
          room={room}
          rows={m.rows}
          book={live.book?.rows ?? []}
          onAir={live.director?.onAir ?? null}
          watching={live.clock?.watching}
        />
        <div className="pd-pgmh">
          <Link href="/you" className="pd-back" aria-label="Back to your contests">
            <ArrowLeft className="size-4" aria-hidden />
            <span>Back</span>
          </Link>
          {(take.recording || take.ready) && <span className="pd-take">THE TAKE · {room.name.toUpperCase()}</span>}
          {/* a phone: the room's name and where the show is, one line each (the pill above is for a computer) */}
          <div className="pd-ttl">
            <b>{room.name}</b>
            <span data-phase={m.phase}>
              {take.recording ? 'Recording · ' : ''}
              {PHASE_LABEL[m.phase]}
            </span>
          </div>
          {plays && (
            <button
              className="pd-desk"
              onClick={() => setTerminal(true)}
              title="Your own Paper desk: only you see it"
              aria-label="Paper desk: only you see it, not on air"
            >
              <TrendingUp className="pd-desk-ic" aria-hidden />
              <span className="pd-desk-t">
                <b>PAPER DESK</b> HOST ONLY · NOT ON AIR
              </span>
            </button>
          )}
          <MoreMenu
            roomId={room.id}
            fixed={!!room.origin}
            phase={m.phase}
            onStandings={() => {
              setTab('room');
              setSheet('director');
            }}
            {...(m.phase === 'standby' || m.phase === 'doors' || m.phase === 'countdown'
              ? { onDelete: () => setDeleting(true) }
              : {})}
            className="pd-more-top"
          />
        </div>
        <div className="pd-row">
          <div className={cn('pd-mon', m.phase !== 'standby' && m.phase !== 'done' && 'tally')}>
            <Monitor canvasRef={canvas} setOnAir={setOnAir} setLog={setLog} />
          </div>
        </div>
        {live.director &&
          (m.phase === 'live' || m.phase === 'break' || m.phase === 'held' || m.phase === 'countdown') && (
            <>
              <Sources room={room} live={live} send={send} />
              <SourcesBar room={room} live={live} send={send} />
              <PhoneStandings
                rows={m.rows}
                onOpen={() => {
                  setTab('room');
                  setSheet('director');
                }}
              />
            </>
          )}
        <Timeline room={room} m={m} mid={mid} />
        {m.phase === 'standby' || m.phase === 'doors' || m.phase === 'countdown' || m.phase === 'done'
          ? doorsBar(false)
          : null}
        <Dock
          roomId={room.id}
          fixed={!!room.origin}
          phase={m.phase}
          take={take}
          record={() => {
            if (take.recording || take.ready) return;
            autoTake.current = true;
            sessionStorage.setItem(takeKey(room.id), '1');
            take.start(canvas.current);
          }}
          onEnd={() => setEnding(true)}
          onStandings={() => {
            setTab('room');
            setSheet('director');
          }}
          onDelete={
            m.phase === 'standby' || m.phase === 'doors' || m.phase === 'countdown'
              ? () => setDeleting(true)
              : undefined
          }
        />
      </main>

      <Rail
        items={rail}
        onOpen={(k) => {
          if (k === 'term') return setTerminal(true);
          setFocus(null);
          setSheet((s) => (s === k ? null : k));
        }}
      />

      <RailSheet
        open={sheet === 'show'}
        onClose={() => setSheet(null)}
        k="show"
        title="Show"
        sub="Clock · go live · the bell"
      >
        <ShowSheet
          room={room}
          m={m}
          seated={seated}
          rec={take.since ? mmss(wall - take.since) : null}
          goLive={() => void goLive()}
          ring={ringBell}
          offAir={offAir}
          hold={hold}
          doorsBar={doorsBar(true)}
          face={
            plays ? (
              <div className="pd-seg" role="group" aria-label="You host">
                <span>YOU HOST</span>
                <button aria-pressed={!terminal} onClick={() => setTerminal(false)}>
                  Console
                </button>
                <button aria-pressed={terminal} onClick={() => setTerminal(true)}>
                  Desk
                </button>
              </div>
            ) : null
          }
        />
      </RailSheet>

      <RailSheet
        open={sheet === 'watch'}
        onClose={() => setSheet(null)}
        k="watch"
        title="Watch link"
        sub="The public link and the broadcast"
      >
        <section className="pd-card">
          <header>
            <b>Watch link</b>
            <span className="pd-k">Instant · starts at your bell</span>
          </header>
          {watch ? (
            <>
              <CopyField value={watch} label="Watch link" />
              <Button asChild size="sm">
                <a href={watch} target="_blank" rel="noreferrer">
                  Open
                </a>
              </Button>
            </>
          ) : (
            <p className="text-[13px] text-ink-300">This room has no watch link.</p>
          )}
          <p className="pd-k">Public · read-only · no keys inside</p>
        </section>
        <BroadcastPanel room={room} token={token} />
      </RailSheet>

      <RailSheet
        open={sheet === 'seats'}
        onClose={() => setSheet(null)}
        k="seats"
        title="Seats"
        sub="My seat · the lobby"
      >
        <SeatsSheet
          room={room}
          token={token}
          rows={m.rows}
          book={live.book?.rows ?? []}
          refresh={refresh}
          openTerminal={plays ? () => setTerminal(true) : null}
          focus={focus}
        />
      </RailSheet>

      <RailSheet
        open={sheet === 'charts'}
        onClose={() => setSheet(null)}
        k="charts"
        title="Charts"
        sub="Each trader’s market · open trades · realised and unrealised profit"
      >
        <TraderCharts
          roomId={room.id}
          token={token}
          seats={room.seats.filter((s) => s.role !== 'host' || room.hostPlays)}
          rows={m.rows}
          onAir={live.director?.onAir ?? null}
          play={room.play}
        />
      </RailSheet>

      <RailSheet
        open={sheet === 'director'}
        onClose={() => setSheet(null)}
        k="director"
        title="Director"
        sub="Director · room · seats · ledger · stage"
      >
        <DirectorSheet
          room={room}
          token={token}
          live={live}
          send={send}
          rows={m.rows}
          onAir={onAir}
          log={log}
          tab={tab}
          setTab={setTab}
        />
      </RailSheet>

      <Modal
        open={ending}
        onOpenChange={setEnding}
        title={
          room.origin?.kind !== 'bout'
            ? 'End the event for everyone?'
            : room.size === 1
              ? 'End your session?'
              : 'End the bout for everyone?'
        }
        description={
          room.origin?.kind !== 'bout'
            ? 'Trading stops, the standings as they are now are the result, and the broadcast closes.'
            : room.size === 1
              ? 'Trading stops before the last bell, so this session has no result.'
              : 'Trading stops before the last bell, so nobody is placed and there is no result. Everyone who stayed gets their stake back. You ended it, so you lose yours.'
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => setEnding(false)}>
              Keep going
            </Button>
            <Button variant="danger" loading={busy === 'end'} onClick={endEvent}>
              End event
            </Button>
          </>
        }
      />

      <Modal
        open={checking}
        onOpenChange={setChecking}
        fullOnPhone
        title="Check your camera and mic"
        description="Before the doors open: see yourself and hear your mic. Nothing is sent anywhere from this step."
        actions={
          <Button variant="ghost" onClick={() => setChecking(false)}>
            Not now
          </Button>
        }
      >
        <DeviceCheck
          host
          bleed
          onReady={() => {
            try {
              sessionStorage.setItem(checkKey, '1');
            } catch {
              /* no storage: it asks again next time */
            }
            setChecking(false);
            void openDoors();
          }}
        />
      </Modal>

      <Modal
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this duel?"
        description="The passes stop working and it leaves your contests. This cannot be undone."
        actions={
          <>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Keep it
            </Button>
            <Button variant="danger" loading={busy === 'delete'} onClick={() => void deleteDuel()}>
              Delete duel
            </Button>
          </>
        }
      />

      <WrapUp open={wrap} room={room} token={token} take={take} onDone={leave} />

      {terminal && plays && <HostTerminal room={room} token={token} onBack={() => setTerminal(false)} />}
    </>
  );
}

/** a phone: who is ahead, live, in the space under the cut bar (a computer has the director's table for this) */
function PhoneStandings({ rows, onOpen }: { rows: Model['rows']; onOpen(): void }) {
  if (!rows.length) return null;
  return (
    <button type="button" className="pd-stand" onClick={onOpen} aria-label="Open the standings">
      <span className="hd">
        <b>Standings</b>
        <span>Realised · open</span>
      </span>
      {rows.slice(0, 6).map((r) => (
        <span key={r.seat} className={cn('r', r.out && 'out')}>
          <i>{r.rank}</i>
          <b>{r.name}</b>
          <span className={toneOf(r.net)}>{signed(r.net)}</span>
          <em className={toneOf(r.open)}>{signed(r.open)}</em>
        </span>
      ))}
    </button>
  );
}

const PHASE_LABEL: Record<Phase, string> = {
  standby: 'Not started',
  doors: 'Doors open',
  countdown: 'Starting',
  live: 'Live',
  held: 'Held',
  break: 'Break',
  done: 'Ended',
};

/** the program as it airs: the stage renderer over the seats' cameras (when video is up) */
function Monitor({
  canvasRef,
  setOnAir,
  setLog,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  setOnAir(d: Decision): void;
  setLog(l: DirectorLogLine[]): void;
}) {
  const { connected } = useHostVideo();
  return connected ? (
    <WithVideo canvasRef={canvasRef} setOnAir={setOnAir} setLog={setLog} />
  ) : (
    <Program canvasRef={canvasRef} setOnAir={setOnAir} setLog={setLog} videos={noVideos} speaking={none} />
  );
}
const empty = new Map<string, HTMLVideoElement>();
const noVideos = () => empty;
const none = new Set<string>();
function WithVideo(p: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  setOnAir(d: Decision): void;
  setLog(l: DirectorLogLine[]): void;
}) {
  const { videos, speaking } = useTrackVideos();
  return <Program {...p} videos={videos} speaking={speaking} />;
}
function Program({
  canvasRef,
  setOnAir,
  setLog,
  videos,
  speaking,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  setOnAir(d: Decision): void;
  setLog(l: DirectorLogLine[]): void;
  videos: () => Map<string, HTMLVideoElement>;
  speaking: Set<string>;
}) {
  const { room, live } = useHostRoom();
  const faces = useSeatFaces(room.id);
  const latest = useRef({ room, live, speaking });
  useEffect(() => {
    latest.current = { room, live, speaking };
  });
  const input = useCallback((): StageInput => {
    const l = latest.current;
    return stageInput(l.room, l.live, videos(), l.speaking, null, null, faces());
  }, [videos, faces]);
  const last = useRef<{ layout: string; reason: string; n: number }>({ layout: '', reason: '', n: 0 });
  return (
    <ProgramCanvas
      input={input}
      canvasRef={canvasRef}
      label="The program as it airs"
      onFrame={(d, l) => {
        if (d.layout !== last.current.layout || d.reason !== last.current.reason) setOnAir(d);
        if (l.length !== last.current.n) setLog(l.slice(-40));
        last.current = { layout: d.layout, reason: d.reason, n: l.length };
      }}
    />
  );
}
