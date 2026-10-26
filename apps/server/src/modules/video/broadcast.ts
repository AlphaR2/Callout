// The broadcast and its recordings: the host starts and stops it; LiveKit Egress does the work (through the job queue,
// so a slow or failed call is retried away from the request); LiveKit's webhooks say when it is live and when it ended,
// and what it recorded. Kept beside the room (room_docs: "broadcast", "recordings"), not in it: it is the host's
// production, not the contest, and its stream keys must never reach a snapshot.
import { withRetry } from '../../core/retry';
import { seal, unseal } from '../../core/seal';
import type { CloudflareStream } from './cloudflare-stream';
import type { Broadcast } from '@earnduel/contract';
import type { Store } from '../../db/store';
import type { EgressService } from './egress';
import type { LivekitEvent } from './livekit';
import type { StorageService } from '../storage/r2';
import type { JobQueue } from '../../jobs/queue';
import type { Capabilities } from '../../core/crypto';
import { fail } from '../../core/errors';
import type { RoomService } from '../rooms/service';

interface BroadcastDoc {
  state: Broadcast['state'];
  egressId: string | null;
  startedAt: number | null;
  /** full RTMP addresses with their keys: never sent to anyone */
  rtmp: string[];
  outputs: { hls: boolean; mp4: boolean };
  hls: { playlist: string; live: string } | null;
  mp4: string | null;
  error: string | null;
  at: number;
  /** when the start was asked for (`at` moves with every write) */
  askedAt?: number;
  /** what the stage page last said (the beacon), and what LiveKit says the egress is doing */
  stage?: {
    phase: 'loaded' | 'connected' | 'recording' | 'error';
    at: number;
    note: string | null;
    /** how many "recording" beacons came: the stage page repeats it every 10 s while it records, so once two have come a
     *  silence means the recorder died (see STALL_MS) */
    beats?: number;
  } | null;
  egress?: { status: string; at: number } | null;
  /** the outputs the host chose before the doors opened; the broadcast starts with them by itself */
  plan?: Plan | null;
  /** the host stopped it on purpose: the doors and the bell do not start it again */
  manualStop?: boolean;
  /** the finished files are in the recordings list (from the webhook, or read from LiveKit) */
  filesSaved?: boolean;
  /** the Cloudflare Stream live input made for this broadcast, and the address viewers play */
  stream?: { provider: 'cloudflare'; inputId: string; hls: string } | null;
}
interface Plan {
  rtmp: string[];
  hls: boolean;
  mp4: boolean;
}
interface RecordingDoc {
  id: string;
  key: string;
  /** hls: the recorder stopped before it wrote its MP4; `key` is the stream's own playlist, kept so the show is not lost */
  kind?: 'mp4' | 'hls';
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  size: number;
}

const START = 'egress-start';
const STOP = 'egress-stop';
const ENDED = ['ended', 'closed'];
/** a broadcast that has not gone live this long after Go on air is called failed (LiveKit never said "active") */
const STARTING_MS = 120_000;
/** a live broadcast whose stage page has not said "recording" for this long has stopped: the recorder (its Chrome, or the
 *  whole egress process) is gone, and LiveKit may never say so. The page repeats it every 10 s. */
const STALL_MS = 35_000;

export interface BroadcastDeps {
  /** Cloudflare Stream, when set up: viewers watch it instead of the R2 stream (which stays as their fallback) */
  stream?: CloudflareStream;
  /** seals the streaming services' addresses and keys while they are stored (core/seal.ts) */
  sealSecret: string;
  store: Store;
  rooms: RoomService;
  egress: EgressService;
  storage: StorageService;
  jobs: JobQueue;
  caps: Capabilities;
  clock: () => number;
  appOrigin: string;
  /** adds ?bench=1 to the stage page so it paints the latency clock strip */
  stageBench?: boolean;
  /** whether the watch page's players report their delay, and the share of them that do (null: none) */
  telemetry?: { sample: number } | null;
  tailSec: number;
  /** the wait before the first new try when a start fails after the recorder took it (the second try waits 4 times as long) */
  startRetrySec?: number;
  log: { error(o: object, m?: string): void; warn(o: object, m?: string): void };
}

/** "rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl" → "rtmp://a.rtmp.youtube.com/live2/••••ijkl" */
const mask = (u: string) => {
  const i = u.lastIndexOf('/');
  return u.slice(0, i + 1) + '••••' + u.slice(i + 1).slice(-4);
};

export function broadcastService(d: BroadcastDeps) {
  const off = (): BroadcastDoc => ({
    state: 'off',
    egressId: null,
    startedAt: null,
    rtmp: [],
    outputs: { hls: false, mp4: false },
    hls: null,
    mp4: null,
    error: null,
    at: d.clock(),
  });
  /* one change at a time per room (the host, the jobs and LiveKit's webhooks all write it) */
  const locks = new Map<string, Promise<unknown>>();
  function locked<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const run = (locks.get(roomId) ?? Promise.resolve()).then(fn, fn);
    locks.set(
      roomId,
      run.catch(() => {}),
    );
    return run;
  }
  /** the rooms this server has a broadcast going for: the watchdog checks them (an ended show's lobby is not an "active"
   *  room, and its broadcast still has to be watched) */
  const watching = new Set<string>();
  /** egresses whose live playlist has been seen in the bucket, and when each other one was last looked for */
  const playlistSeen = new Set<string>();
  const playlistAsked = new Map<string, { at: number; there: boolean | null }>();
  /** a stored streaming address, opened (empty when it cannot be: the secret changed) */
  const open = (stored: string) => unseal(d.sealSecret, 'rtmp', stored) ?? '';
  const get = async (roomId: string) => (await d.store.getDoc<BroadcastDoc>(roomId, 'broadcast')) ?? off();
  const put = (roomId: string, doc: BroadcastDoc) => d.store.putDoc(roomId, 'broadcast', { ...doc, at: d.clock() });
  /** the stream from our own bucket (what LiveKit's HLS output writes) */
  const bucket = (doc: BroadcastDoc) => (doc.state === 'live' && doc.hls ? d.storage.publicUrl(doc.hls.live) : null);
  /** what viewers play: Cloudflare Stream's address when it carries the show, else the bucket's */
  const live = (doc: BroadcastDoc) => (doc.state === 'live' && doc.stream ? doc.stream.hls : bucket(doc));
  const view = (doc: BroadcastDoc): Broadcast => ({
    state: doc.state,
    startedAt: doc.startedAt,
    outputs: { rtmp: doc.rtmp.map((r) => mask(open(r))), hls: doc.outputs.hls, mp4: doc.outputs.mp4 },
    hls: live(doc),
    error: doc.error,
    at: doc.at,
    stage: doc.stage ?? null,
    egress: doc.egress ?? null,
    armed: !!doc.plan && doc.state === 'off',
  });
  /** what the stage page last said, for an error that must tell the host where it stopped */
  const stageNote = (doc: BroadcastDoc) =>
    doc.stage
      ? ` The stage page last said “${doc.stage.phase}”${doc.stage.note ? ': ' + doc.stage.note : ''}.`
      : ' The stage page never reported in: LiveKit may not have been able to open it.';
  /** the finished files of an egress go into the recordings list, once each */
  async function saveFiles(
    roomId: string,
    id: string,
    files: Array<{ key: string; size: number; durationMs: number; startedAt: number; endedAt: number | null }>,
  ) {
    if (!files.length) return;
    const list = (await d.store.getDoc<RecordingDoc[]>(roomId, 'recordings')) ?? [];
    for (const f of files)
      if (!list.some((r) => r.id === id && r.key === f.key))
        list.push({
          id,
          key: f.key,
          startedAt: f.startedAt,
          endedAt: f.endedAt,
          durationMs: f.durationMs,
          size: f.size,
        });
    await d.store.putDoc(roomId, 'recordings', list);
  }
  /** The recorder died before writing its MP4 (it writes it only when it finishes): the stream's own copy is kept in the
   *  recordings instead, so the show is not lost. The playlist (index.m3u8) lists every segment it uploaded. */
  async function keepArchive(roomId: string, doc: BroadcastDoc) {
    if (!doc.egressId || !doc.hls || !doc.outputs.mp4) return;
    const list = (await d.store.getDoc<RecordingDoc[]>(roomId, 'recordings')) ?? [];
    if (list.some((r) => r.id === doc.egressId)) return; // its MP4 (or this copy) is already there
    const startedAt = doc.startedAt ?? doc.askedAt ?? d.clock();
    list.push({
      id: doc.egressId,
      key: doc.hls.playlist,
      kind: 'hls',
      startedAt,
      endedAt: d.clock(),
      durationMs: Math.max(0, d.clock() - startedAt),
      size: 0,
    });
    await d.store.putDoc(roomId, 'recordings', list);
    d.log.warn({ room: roomId, egress: doc.egressId }, 'no MP4 from the recorder: the stream copy is kept');
  }
  /** A live broadcast whose recorder went silent: say so, stop what may be left of it, keep the stream's copy, restart. */
  async function stalled(roomId: string, doc: BroadcastDoc) {
    const after = await locked(roomId, async () => {
      const cur = await get(roomId);
      if (cur.egressId !== doc.egressId || cur.state !== 'live') return null;
      const next: BroadcastDoc = {
        ...cur,
        state: 'failed',
        error: 'the broadcast froze: the recorder stopped reporting, so it is being restarted',
      };
      await put(roomId, next);
      return next;
    });
    if (!after) return;
    d.log.warn({ room: roomId, egress: doc.egressId }, 'broadcast stalled: the recorder stopped reporting');
    if (doc.egressId) void d.egress.stop(doc.egressId).catch(() => undefined);
    await keepArchive(roomId, after).catch((e) => d.log.error({ err: e, room: roomId }, 'keep the stream copy'));
    void recover(roomId, doc);
  }
  /* ask LiveKit what the egress is doing, so a missing webhook cannot leave the broadcast "starting" for ever (and so the
     finished recording is found even when the "complete" webhook never came) */
  const lastPoll = new Map<string, number>();
  async function refresh(roomId: string): Promise<BroadcastDoc> {
    const doc = await get(roomId);
    /* the watchdog: the stage page says "recording" every 10 s while it records; once it has, a long silence is a frozen
       stream (LiveKit may still call the egress active: its process is gone and never said so) */
    if (
      doc.state === 'live' &&
      doc.stage?.phase === 'recording' &&
      (doc.stage.beats ?? 0) >= 2 &&
      d.clock() - doc.stage.at > STALL_MS
    ) {
      await stalled(roomId, doc);
      return get(roomId);
    }
    if (['off', 'failed'].includes(doc.state)) watching.delete(roomId);
    const pending = ['starting', 'live', 'stopping'].includes(doc.state) || (doc.state === 'off' && !doc.filesSaved);
    if (!doc.egressId || !pending || !d.egress.info) return doc;
    const now = d.clock();
    if (now - (lastPoll.get(roomId) ?? 0) < 3_000) return doc;
    lastPoll.set(roomId, now);
    const i = await d.egress.info(doc.egressId);
    if (!i) return doc;
    if (i.status === 'complete' || i.status === 'failed') {
      await saveFiles(roomId, doc.egressId, i.files);
      if (i.status === 'failed' && !i.files.some((f) => f.key.endsWith('.mp4'))) await keepArchive(roomId, doc);
      if (!doc.filesSaved) await locked(roomId, async () => put(roomId, { ...(await get(roomId)), filesSaved: true }));
    }
    if (i.status === doc.egress?.status) return get(roomId);
    const after = await locked(roomId, async () => {
      const cur = await get(roomId);
      if (cur.egressId !== doc.egressId) return cur;
      let next: BroadcastDoc = { ...cur, egress: { status: i.status, at: now } };
      if (i.status === 'active' && cur.state === 'starting') {
        next = { ...next, state: 'live', startedAt: now };
        startTries.delete(roomId);
      } else if (i.status === 'failed')
        next = { ...next, state: 'failed', error: 'the broadcast stopped: ' + (i.error ?? 'Egress failed') };
      else if (i.status === 'complete' && cur.state === 'starting')
        next = {
          ...next,
          state: 'failed',
          error: 'LiveKit ended the egress before it recorded anything.' + stageNote(cur),
        };
      else if (i.status === 'complete' && ['live', 'stopping'].includes(cur.state)) next = { ...next, state: 'off' };
      await put(roomId, next);
      return next;
    });
    if (after.state === 'failed') void recover(roomId, doc);
    return after;
  }
  /* A broadcast that dies mid-show (the egress failed, the stage page crashed, the runner was evicted) comes back by itself,
     up to 3 times in 10 minutes, so viewers are not left with a frozen player and the host does not have to notice and
     press "Try again". The restart is a new egress: a new playlist (the watch page follows the stream poll) and a new
     recording file (the recordings list keeps both). A host's stop and an ended room are not restarted.
     A start that failed after the recorder took it (its page did not load, Chrome did not start: often a blip, a recorder
     that was just restarted) is tried again twice, after `startRetrySec` and four times that, then left failed with its
     message for the host. A start that was refused outright (a bad key, no such room) is not tried again. */
  const restarts = new Map<string, number[]>();
  const startTries = new Map<string, number>();
  async function recover(roomId: string, was: BroadcastDoc) {
    if (was.manualStop || !['starting', 'live'].includes(was.state)) return;
    const room = await d.rooms.get(roomId).catch(() => null);
    if (!room || ['ended', 'closed'].includes(room.state)) return;
    const plan = { rtmp: was.rtmp, hls: was.outputs.hls, mp4: was.outputs.mp4 };
    if (was.state === 'starting') {
      const tried = startTries.get(roomId) ?? 0;
      if (tried >= 2) {
        d.log.error({ room: roomId }, 'broadcast cannot start: not trying again');
        return;
      }
      startTries.set(roomId, tried + 1);
      const wait = (d.startRetrySec ?? 5) * 4 ** tried;
      d.log.warn({ room: roomId, attempt: tried + 2, inSec: wait }, 'broadcast failed to start: trying again');
      const t = setTimeout(
        () =>
          void begin(roomId, plan).catch((e) => {
            /* the host pressed Start in the meantime (already on), or the room ended: nothing to do */
            if (e?.status !== 409) d.log.error({ err: e, room: roomId }, 'broadcast start retry');
          }),
        wait * 1000,
      );
      t.unref();
      return;
    }
    const now = d.clock();
    const recent = (restarts.get(roomId) ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= 3) {
      d.log.error({ room: roomId }, 'broadcast keeps failing: not restarting again');
      return;
    }
    restarts.set(roomId, [...recent, now]);
    d.log.warn({ room: roomId }, 'broadcast failed mid-show: restarting');
    await begin(roomId, plan).catch((e) => d.log.error({ err: e, room: roomId }, 'broadcast restart'));
  }
  /** one start at a time: the state goes to "starting" and the job asks LiveKit */
  function begin(roomId: string, plan: Plan) {
    return locked(roomId, async () => {
      const doc = await get(roomId);
      if (['starting', 'live', 'stopping'].includes(doc.state))
        fail(409, 'already_on', 'the broadcast is already ' + doc.state);
      const next: BroadcastDoc = {
        ...off(),
        plan,
        state: 'starting',
        rtmp: plan.rtmp,
        outputs: { hls: plan.hls, mp4: plan.mp4 },
        askedAt: d.clock(),
      };
      await put(roomId, next);
      watching.add(roomId);
      await d.jobs.send(START, { roomId });
      return view(next);
    });
  }

  /* ---------------- the jobs ---------------- */
  d.jobs.work<{ roomId: string }>(START, ({ roomId }) =>
    locked(roomId, async () => {
      const doc = await get(roomId);
      if (doc.state !== 'starting' || doc.egressId) return;
      try {
        /* the stage page Egress loads: our stage capability in `st`; LiveKit adds its own `url` and `token` */
        const st = await d.caps.sign({ r: roomId, role: 'stage', sub: 'egress' }, 12 * 3600);
        const templateUrl = `${d.appOrigin.replace(/\/$/, '')}/stage/${roomId}?st=${encodeURIComponent(st)}${d.stageBench ? '&bench=1' : ''}`;
        /* a dropped connection or a 5xx from LiveKit is asked again (three tries, 1 s then 2 s): a blip at "go live" must not
           fail the broadcast. A refusal (a bad key, a bad address) fails at once, with its message. */
        /* Cloudflare Stream carries the show to viewers: a live input for this broadcast, and one more RTMP output to it. If
           Stream cannot be reached the broadcast still starts and viewers get the bucket's HLS (the fallback is the point). */
        let viaStream: { uid: string; rtmp: string; hls: string } | null = null;
        if (d.stream?.ready)
          try {
            viaStream = await d.stream.createInput(roomId);
          } catch (e) {
            d.log.warn(
              { err: String(e), room: roomId },
              'cloudflare stream: no live input, viewers get the bucket stream',
            );
          }
        const s = await withRetry(
          () =>
            d.egress.start({
              roomId,
              templateUrl,
              rtmp: [...doc.rtmp.map(open).filter(Boolean), ...(viaStream ? [viaStream.rtmp] : [])],
              hls: doc.outputs.hls,
              mp4: doc.outputs.mp4,
            }),
          {
            tries: 3,
            baseMs: 1000,
            onRetry: (e, n) => d.log.warn({ err: String(e), room: roomId, attempt: n }, 'egress start: retrying'),
          },
        );
        await put(roomId, {
          ...doc,
          egressId: s.egressId,
          hls: s.hls,
          mp4: s.mp4,
          stream: viaStream ? { provider: 'cloudflare', inputId: viaStream.uid, hls: viaStream.hls } : null,
        });
      } catch (e) {
        d.log.error({ err: e, room: roomId }, 'egress start');
        await put(roomId, {
          ...doc,
          state: 'failed',
          error: 'the broadcast could not start: ' + String((e as Error)?.message ?? e).slice(0, 160),
        });
      }
    }),
  );
  d.jobs.work<{ roomId: string }>(STOP, ({ roomId }) =>
    locked(roomId, async () => {
      const doc = await get(roomId);
      if (!['starting', 'live', 'stopping'].includes(doc.state)) return;
      if (doc.egressId)
        try {
          await withRetry(() => d.egress.stop(doc.egressId!), { tries: 3, baseMs: 1000 });
        } catch (e) {
          d.log.warn({ err: String(e), room: roomId }, 'egress stop'); // already ended on LiveKit's side
        }
      await put(roomId, { ...doc, state: 'off' });
      watching.delete(roomId);
      /* a show's Stream live input is done with (opt-in; see CloudflareStream.deleteInput): never blocks the stop */
      if (doc.stream && d.stream?.deleteAfter)
        void d.stream
          .deleteInput(doc.stream.inputId)
          .catch((e) =>
            d.log.warn({ err: String(e), room: roomId }, 'cloudflare stream: could not delete the live input'),
          );
    }),
  );

  return {
    async get(roomId: string): Promise<Broadcast> {
      await d.rooms.get(roomId);
      const doc = await refresh(roomId);
      if (doc.state !== 'starting' || d.clock() - (doc.askedAt ?? doc.at) < STARTING_MS) return view(doc);
      /* stuck: no webhook ever said it was live. Say so (the host can start again), and stop what may be running */
      return locked(roomId, async () => {
        const cur = await get(roomId);
        if (cur.state !== 'starting') return view(cur);
        if (cur.egressId) await d.egress.stop(cur.egressId).catch(() => undefined);
        const next: BroadcastDoc = {
          ...cur,
          state: 'failed',
          error: 'the broadcast did not go live in time.' + stageNote(cur),
        };
        await put(roomId, next);
        return view(next);
      });
    },

    async start(
      roomId: string,
      body: { rtmp?: Array<{ url: string; key: string }>; hls?: boolean; record?: boolean; arm?: boolean },
    ) {
      const room = await d.rooms.get(roomId);
      if (ENDED.includes(room.state)) fail(409, 'room_over', 'this room has ended');
      if (!d.egress.ready)
        fail(501, 'realtime_not_configured', 'the broadcast needs LiveKit, which is not set up on this server');
      const hls = body.hls !== false,
        mp4 = body.record !== false;
      if ((hls || mp4) && !d.storage.ready)
        fail(501, 'storage_not_configured', 'HLS and recordings need storage (R2), which is not set up on this server');
      /* a streaming service's address and key are sealed the moment they arrive: what is stored cannot be read back */
      const rtmp = (body.rtmp ?? []).map((r) => seal(d.sealSecret, 'rtmp', r.url.replace(/\/$/, '') + '/' + r.key));
      if (!hls && !mp4 && !rtmp.length)
        fail(400, 'no_outputs', 'say where the broadcast goes: RTMP, HLS or a recording');
      const plan: Plan = { rtmp, hls, mp4 };
      /* before the doors: remember the outputs; the broadcast starts by itself when they open */
      if (body.arm)
        return locked(roomId, async () => {
          const doc = await get(roomId);
          await put(roomId, { ...doc, plan, manualStop: false });
          return view(await get(roomId));
        });
      startTries.delete(roomId); // the host asked: the automatic tries start over
      return begin(roomId, plan).then(async () => view(await get(roomId)));
    },

    /** The doors opened (or, with ED_BROADCAST_START=bell, the bell's countdown began): go on air at once with the chosen
     *  outputs, or the defaults (the watch page and a recording). Once a show: one that already started (and ended, or
     *  failed) is not started again by itself, so a show has one recording. Nothing happens when LiveKit is not set up,
     *  or the host stopped it on purpose. */
    async autoStart(roomId: string): Promise<{ started: boolean; why: string | null }> {
      if (!d.egress.ready) return { started: false, why: 'LiveKit is not set up on this server' };
      const room = await d.rooms.get(roomId);
      if (ENDED.includes(room.state)) return { started: false, why: 'the room has ended' };
      const doc = await get(roomId);
      if (['starting', 'live', 'stopping'].includes(doc.state) || doc.manualStop)
        return { started: false, why: doc.manualStop ? 'the host stopped the broadcast' : 'already on' };
      if (doc.askedAt) return { started: false, why: 'this show’s broadcast already started once' };
      const p = doc.plan ?? { rtmp: [], hls: true, mp4: true };
      const hls = p.hls && d.storage.ready,
        mp4 = p.mp4 && d.storage.ready;
      if (!hls && !mp4 && !p.rtmp.length) {
        const why = 'the watch page and the recording need storage (R2), which is not set up on this server';
        await locked(roomId, async () => put(roomId, { ...(await get(roomId)), state: 'failed', error: why }));
        return { started: false, why };
      }
      await begin(roomId, { rtmp: p.rtmp, hls, mp4 });
      return { started: true, why: null };
    },

    /** the stage page says how far it got (stage capability) */
    async beacon(roomId: string, phase: 'loaded' | 'connected' | 'recording' | 'error', note?: string) {
      await locked(roomId, async () => {
        const doc = await get(roomId);
        if (!['starting', 'live'].includes(doc.state)) return;
        const beats = phase === 'recording' ? (doc.stage?.phase === 'recording' ? (doc.stage.beats ?? 1) : 0) + 1 : 0;
        await put(roomId, { ...doc, stage: { phase, at: d.clock(), note: note?.slice(0, 200) ?? null, beats } });
      });
    },

    async stop(roomId: string, delaySec = 0): Promise<Broadcast> {
      await d.rooms.get(roomId);
      const doc = await locked(roomId, async () => {
        const doc = await get(roomId);
        if (!['starting', 'live'].includes(doc.state)) return doc;
        const next = { ...doc, state: 'stopping' as const, manualStop: true };
        await put(roomId, next);
        return next;
      });
      if (doc.state === 'stopping') await d.jobs.send(STOP, { roomId }, delaySec ? { delaySec } : undefined);
      return view(await get(roomId));
    },

    /** The host closed the doors before the bell: off air. The broadcast stops now (no tail: nothing was played), and the
     *  "once a show" mark is cleared, so the next Go live starts a new one. Not the host's manual stop: the doors start it
     *  again. */
    async offAir(roomId: string) {
      const doc = await locked(roomId, async () => {
        const cur = await get(roomId);
        const next: BroadcastDoc = ['starting', 'live'].includes(cur.state)
          ? { ...cur, state: 'stopping', manualStop: false }
          : { ...cur };
        delete next.askedAt;
        await put(roomId, next);
        return next;
      });
      if (doc.state === 'stopping') await d.jobs.send(STOP, { roomId });
    },

    /** the watchdog's look at one room (a frozen recorder is marked failed and restarted; LiveKit is asked how it is) */
    async check(roomId: string) {
      await refresh(roomId);
    },
    /** the rooms this server has a broadcast going for */
    watched: () => [...watching],

    /** the show is over: the broadcast runs on for the tail (the result and the champion), then stops */
    async roomOver(roomId: string) {
      const doc = await get(roomId);
      if (['starting', 'live'].includes(doc.state)) await d.jobs.send(STOP, { roomId }, { delaySec: d.tailSec });
    },

    /** LiveKit says an egress started, changed or ended */
    async egressEvent(e: NonNullable<LivekitEvent['egress']>) {
      const roomId = e.room;
      if (!(await d.rooms.get(roomId).catch(() => null))) return;
      let died = null as BroadcastDoc | null; // set inside the lock below (the cast keeps TypeScript from narrowing it to null)
      await locked(roomId, async () => {
        const doc = await get(roomId);
        if (doc.egressId === e.id) {
          if (e.status === 'failed' && ['live', 'starting'].includes(doc.state)) died = { ...doc };
          doc.egress = { status: e.status, at: d.clock() };
          if (e.status === 'active' && doc.state === 'starting') {
            startTries.delete(roomId);
            await put(roomId, { ...doc, state: 'live', startedAt: d.clock() });
          } else if (e.status === 'failed')
            await put(roomId, {
              ...doc,
              state: 'failed',
              error: 'the broadcast stopped: ' + (e.error ?? 'Egress failed'),
            });
          else if (e.status === 'complete' && doc.state === 'starting')
            await put(roomId, {
              ...doc,
              state: 'failed',
              error: 'LiveKit ended the egress before it recorded anything.' + stageNote(doc),
            });
          else if (e.status === 'complete' && doc.state !== 'off') await put(roomId, { ...doc, state: 'off' });
          else await put(roomId, doc);
        }
        if (e.status === 'failed' && doc.egressId === e.id && !e.files.some((f) => f.key.endsWith('.mp4')))
          await keepArchive(roomId, doc);
        if (e.files.length && (e.status === 'complete' || e.status === 'failed')) {
          await saveFiles(roomId, e.id, e.files);
          await put(roomId, { ...(await get(roomId)), filesSaved: true });
        }
      });
      if (died) void recover(roomId, died);
    },

    /** the watch page's stream, while live */
    async stream(roomId: string) {
      await d.rooms.get(roomId);
      const doc = await refresh(roomId);
      const hls = live(doc);
      const extra = { telemetry: d.telemetry ?? null, ...(d.stageBench ? { bench: true } : {}) };
      /* the egress is active a few seconds before it has written its first playlist: until the playlist is in the bucket the
         stream is "starting", so a player does not ask for an address that answers 404 (it waits and asks again). Asked at
         most every 2 s per room; when the bucket cannot be asked, the stream is offered as before. */
      if (hls && !doc.stream && doc.hls && doc.egressId && !playlistSeen.has(doc.egressId)) {
        const last = playlistAsked.get(roomId);
        const fresh = last && d.clock() - last.at < 2000;
        const there = fresh ? last.there : await d.storage.exists(doc.hls.live);
        if (!fresh) playlistAsked.set(roomId, { at: d.clock(), there });
        if (there === false) return { live: false, hls: null, starting: true, ...extra };
        if (there) playlistSeen.add(doc.egressId);
      }
      /* when Stream carries the show, the bucket's stream is the viewers' fallback */
      return { live: !!hls, hls, ...(doc.stream ? { fallback: bucket(doc) } : {}), ...extra };
    },

    async recordings(roomId: string) {
      await d.rooms.get(roomId);
      await refresh(roomId);
      const list = (await d.store.getDoc<RecordingDoc[]>(roomId, 'recordings')) ?? [];
      return Promise.all(
        list.map(async (r) => ({
          id: r.id,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          durationMs: r.durationMs,
          size: r.size,
          ...(r.kind === 'hls' ? { kind: 'hls' as const } : {}),
          url:
            r.kind === 'hls'
              ? d.storage.publicUrl(r.key)
              : await d.storage.signedUrl(
                  r.key,
                  3600,
                  `earnduel-${roomId}-${new Date(r.startedAt || d.clock()).toISOString().slice(0, 16).replace(/[-:T]/g, '')}.mp4`,
                ),
        })),
      );
    },
  };
}
export type BroadcastService = ReturnType<typeof broadcastService>;
