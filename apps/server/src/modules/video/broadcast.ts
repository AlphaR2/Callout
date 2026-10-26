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
  stage?: { phase: 'loaded' | 'connected' | 'recording' | 'error'; at: number; note: string | null } | null;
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
  tailSec: number;
  /** may this person (a room's host) broadcast? (users/grants.ts) */
  canBroadcast: (userId: string) => Promise<boolean>;
  /** this person's monthly limit in recorder minutes (null: none), and the rooms they hosted since a time (app.ts) */
  monthlyLimit: (userId: string) => Promise<number | null>;
  hostedSince: (userId: string, since: number) => Promise<string[]>;
  log: { error(o: object, m?: string): void; warn(o: object, m?: string): void };
}

/** "rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl" → "rtmp://a.rtmp.youtube.com/live2/••••ijkl" */
const mask = (u: string) => {
  const i = u.lastIndexOf('/');
  return u.slice(0, i + 1) + '••••' + u.slice(i + 1).slice(-4);
};

const monthStartOf = (now: number) => {
  const t = new Date(now);
  return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1);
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
  /** a person's recorder minutes and shows this calendar month (UTC): the recordings kept of the rooms they hosted, plus
   *  the time on air of a broadcast still running (it has no recording yet) */
  async function usedBy(userId: string): Promise<{ minutes: number; shows: number }> {
    const now = d.clock();
    const monthStart = monthStartOf(now);
    /* a room may be made weeks before its show: look back a month for the rooms */
    const ids = await d.hostedSince(userId, monthStart - 31 * 86_400_000);
    let ms = 0,
      shows = 0;
    for (const id of ids) {
      for (const rec of (await d.store.getDoc<RecordingDoc[]>(id, 'recordings')) ?? [])
        if (rec.startedAt >= monthStart) {
          ms += rec.durationMs || (rec.endedAt ?? now) - rec.startedAt;
          shows++;
        }
      const doc = await d.store.getDoc<BroadcastDoc>(id, 'broadcast');
      if (doc && ['starting', 'live', 'stopping'].includes(doc.state) && doc.startedAt && doc.startedAt >= monthStart) {
        ms += now - doc.startedAt;
        shows++;
      }
    }
    return { minutes: Math.round(ms / 60_000), shows };
  }
  /** their minutes against their limit: null while they are under it, or have none */
  async function overLimit(userId: string): Promise<{ used: number; limit: number } | null> {
    const limit = await d.monthlyLimit(userId);
    if (limit == null) return null;
    const { minutes } = await usedBy(userId);
    return minutes >= limit ? { used: minutes, limit } : null;
  }
  const limitWhy = (o: { used: number; limit: number }) =>
    `The monthly broadcast limit is reached (${o.used} of ${o.limit} minutes used). It starts again on the 1st, or ask the EarnDuel team.`;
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
  /* ask LiveKit what the egress is doing, so a missing webhook cannot leave the broadcast "starting" for ever (and so the
     finished recording is found even when the "complete" webhook never came) */
  const lastPoll = new Map<string, number>();
  async function refresh(roomId: string): Promise<BroadcastDoc> {
    const doc = await get(roomId);
    const pending = ['starting', 'live', 'stopping'].includes(doc.state) || (doc.state === 'off' && !doc.filesSaved);
    if (!doc.egressId || !pending || !d.egress.info) return doc;
    const now = d.clock();
    if (now - (lastPoll.get(roomId) ?? 0) < 3_000) return doc;
    lastPoll.set(roomId, now);
    const i = await d.egress.info(doc.egressId);
    if (!i) return doc;
    if (i.status === 'complete' || i.status === 'failed') {
      await saveFiles(roomId, doc.egressId, i.files);
      if (!doc.filesSaved) await locked(roomId, async () => put(roomId, { ...(await get(roomId)), filesSaved: true }));
    }
    if (i.status === doc.egress?.status) return get(roomId);
    const after = await locked(roomId, async () => {
      const cur = await get(roomId);
      if (cur.egressId !== doc.egressId) return cur;
      let next: BroadcastDoc = { ...cur, egress: { status: i.status, at: now } };
      if (i.status === 'active' && cur.state === 'starting') next = { ...next, state: 'live', startedAt: now };
      else if (i.status === 'failed')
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
     recording file (the recordings list keeps both). A start that never worked, a host's stop and an ended room are
     not restarted. */
  const restarts = new Map<string, number[]>();
  async function recover(roomId: string, was: BroadcastDoc) {
    if (was.state !== 'live' || was.manualStop) return;
    const room = await d.rooms.get(roomId).catch(() => null);
    if (!room || ['ended', 'closed'].includes(room.state)) return;
    const now = d.clock();
    const recent = (restarts.get(roomId) ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= 3) {
      d.log.error({ room: roomId }, 'broadcast keeps failing: not restarting again');
      return;
    }
    restarts.set(roomId, [...recent, now]);
    d.log.warn({ room: roomId }, 'broadcast failed mid-show: restarting');
    await begin(roomId, { rtmp: was.rtmp, hls: was.outputs.hls, mp4: was.outputs.mp4 }).catch((e) =>
      d.log.error({ err: e, room: roomId }, 'broadcast restart'),
    );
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
        const templateUrl = `${d.appOrigin.replace(/\/$/, '')}/stage/${roomId}?st=${encodeURIComponent(st)}`;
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
      /* only a battle its host chose to broadcast, and only a host who may: a start after Go live is the same broadcast
         again (a retry after a failure), since stopping it switches the battle's broadcast off for good */
      if (!room.broadcast) fail(409, 'broadcast_off', 'Broadcast is off for this battle');
      if (!(await d.canBroadcast(room.host)))
        fail(403, 'broadcast_not_allowed', 'Broadcasting is by invitation for now: ask the EarnDuel team');
      const over = await overLimit(room.host);
      if (over) fail(403, 'broadcast_limit', limitWhy(over));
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
      /* off unless the host chose it for this battle */
      if (!room.broadcast) return { started: false, why: 'broadcast is off for this battle' };
      /* asked again now: access taken away since the battle was set up means no broadcast (the host is told) */
      if (!(await d.canBroadcast(room.host))) {
        const why = 'Broadcasting is not enabled for this account any more, so this battle is not broadcast.';
        await locked(roomId, async () => put(roomId, { ...(await get(roomId)), state: 'failed', error: why }));
        return { started: false, why: 'the host’s broadcast access was removed' };
      }
      /* the monthly limit is asked at the start only: a broadcast already on air is never cut off */
      const over = await overLimit(room.host);
      if (over) {
        await locked(roomId, async () =>
          put(roomId, { ...(await get(roomId)), state: 'failed', error: limitWhy(over) }),
        );
        return { started: false, why: 'the host’s monthly broadcast limit is reached' };
      }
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

    /** one person's recorder minutes and shows this month (the admin area's person sheet) */
    usageOf: usedBy,

    /** For the admin area: the broadcasts on air now (starting, live or stopping), those that failed, and this calendar
     *  month's (UTC) recorder minutes in total and by room: the recordings kept, plus the time on air of those still running. */
    async adminOverview(): Promise<{
      live: Array<{ roomId: string; state: BroadcastDoc['state']; startedAt: number | null; minutes: number }>;
      failed: Array<{ roomId: string; startedAt: number | null; error: string | null }>;
      month: { label: string; minutes: number; broadcasts: number };
      byRoom: Array<{ roomId: string; minutes: number; shows: number }>;
    }> {
      const now = d.clock();
      const t = new Date(now);
      const monthStart = monthStartOf(now);
      const mins = (ms: number) => Math.round(ms / 60_000);
      const docs = await d.store.docsOfKind<BroadcastDoc>('broadcast');
      /* a doc left on air by a stopped process or a reset room is not on air: the room must be live (or in its lobby) */
      const roomOk = new Map<string, boolean>();
      const inPlay = async (roomId: string) => {
        if (!roomOk.has(roomId)) {
          const room = await d.rooms.get(roomId).catch(() => null);
          roomOk.set(roomId, !!room && room.state !== 'draft' && room.state !== 'closed');
        }
        return roomOk.get(roomId)!;
      };
      const live: Array<{ roomId: string; state: BroadcastDoc['state']; startedAt: number | null; minutes: number }> =
        [];
      const failed: Array<{ roomId: string; startedAt: number | null; error: string | null }> = [];
      for (const x of docs) {
        if (['starting', 'live', 'stopping'].includes(x.doc.state) && (await inPlay(x.roomId)))
          live.push({
            roomId: x.roomId,
            state: x.doc.state,
            startedAt: x.doc.startedAt ?? null,
            minutes: x.doc.startedAt ? mins(now - x.doc.startedAt) : 0,
          });
        else if (x.doc.state === 'failed' && now - x.updatedAt < 7 * 86_400_000 && (await inPlay(x.roomId)))
          failed.push({ roomId: x.roomId, startedAt: x.doc.startedAt ?? null, error: x.doc.error ?? null });
      }
      const per = new Map<string, { ms: number; shows: number }>();
      const add = (roomId: string, ms: number) => {
        const v = per.get(roomId) ?? { ms: 0, shows: 0 };
        per.set(roomId, { ms: v.ms + ms, shows: v.shows + 1 });
      };
      for (const r of await d.store.docsOfKind<RecordingDoc[]>('recordings', monthStart))
        for (const rec of r.doc)
          if (rec.startedAt >= monthStart) add(r.roomId, rec.durationMs || (rec.endedAt ?? now) - rec.startedAt);
      /* a broadcast still on air has no recording kept yet */
      for (const l of live) if (l.startedAt && l.startedAt >= monthStart) add(l.roomId, now - l.startedAt);
      let ms = 0,
        count = 0;
      for (const v of per.values()) {
        ms += v.ms;
        count += v.shows;
      }
      return {
        live,
        failed,
        month: { label: t.toISOString().slice(0, 7), minutes: mins(ms), broadcasts: count },
        byRoom: [...per].map(([roomId, v]) => ({ roomId, minutes: mins(v.ms), shows: v.shows })),
      };
    },

    /** the stage page says how far it got (stage capability) */
    async beacon(roomId: string, phase: 'loaded' | 'connected' | 'recording' | 'error', note?: string) {
      await locked(roomId, async () => {
        const doc = await get(roomId);
        if (!['starting', 'live'].includes(doc.state)) return;
        await put(roomId, { ...doc, stage: { phase, at: d.clock(), note: note?.slice(0, 200) ?? null } });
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
      if (doc.state === 'stopping') {
        /* a broadcast stopped on purpose (by the host, or an admin) is over for this battle: it cannot be started again */
        await d.rooms.broadcastOff(roomId);
        await d.jobs.send(STOP, { roomId }, delaySec ? { delaySec } : undefined);
      }
      return view(await get(roomId));
    },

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
          if (e.status === 'failed' && doc.state === 'live') died = { ...doc };
          doc.egress = { status: e.status, at: d.clock() };
          if (e.status === 'active' && doc.state === 'starting')
            await put(roomId, { ...doc, state: 'live', startedAt: d.clock() });
          else if (e.status === 'failed')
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
      /* when Stream carries the show, the bucket's stream is the viewers' fallback */
      return { live: !!hls, hls, ...(doc.stream ? { fallback: bucket(doc) } : {}) };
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
          url: await d.storage.signedUrl(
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
