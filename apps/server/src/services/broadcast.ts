// The broadcast and its recordings: the host starts and stops it; LiveKit Egress does the work (through the job queue,
// so a slow or failed call is retried away from the request); LiveKit's webhooks say when it is live and when it ended,
// and what it recorded. Kept beside the room (room_docs: "broadcast", "recordings"), not in it: it is the host's
// production, not the contest, and its stream keys must never reach a snapshot.
import type { Broadcast } from '@earnduel/contract';
import type { Store } from '../db/store';
import type { EgressService } from '../integrations/egress';
import type { LivekitEvent } from '../integrations/livekit';
import type { StorageService } from '../integrations/storage';
import type { JobQueue } from '../jobs/queue';
import type { Capabilities } from '../lib/crypto';
import { fail } from '../lib/errors';
import type { RoomService } from './rooms';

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
const STARTING_MS = 90_000;

export interface BroadcastDeps {
  store: Store;
  rooms: RoomService;
  egress: EgressService;
  storage: StorageService;
  jobs: JobQueue;
  caps: Capabilities;
  clock: () => number;
  appOrigin: string;
  tailSec: number;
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
  const get = async (roomId: string) => (await d.store.getDoc<BroadcastDoc>(roomId, 'broadcast')) ?? off();
  const put = (roomId: string, doc: BroadcastDoc) => d.store.putDoc(roomId, 'broadcast', { ...doc, at: d.clock() });
  const live = (doc: BroadcastDoc) => (doc.state === 'live' && doc.hls ? d.storage.publicUrl(doc.hls.live) : null);
  const view = (doc: BroadcastDoc): Broadcast => ({
    state: doc.state,
    startedAt: doc.startedAt,
    outputs: { rtmp: doc.rtmp.map(mask), hls: doc.outputs.hls, mp4: doc.outputs.mp4 },
    hls: live(doc),
    error: doc.error,
    at: doc.at,
  });

  /* ---------------- the jobs ---------------- */
  d.jobs.work<{ roomId: string }>(START, ({ roomId }) =>
    locked(roomId, async () => {
      const doc = await get(roomId);
      if (doc.state !== 'starting' || doc.egressId) return;
      try {
        /* the stage page Egress loads: our stage capability in `st`; LiveKit adds its own `url` and `token` */
        const st = await d.caps.sign({ r: roomId, role: 'stage', sub: 'egress' }, 12 * 3600);
        const templateUrl = `${d.appOrigin.replace(/\/$/, '')}/stage/${roomId}?st=${encodeURIComponent(st)}`;
        const s = await d.egress.start({
          roomId,
          templateUrl,
          rtmp: doc.rtmp,
          hls: doc.outputs.hls,
          mp4: doc.outputs.mp4,
        });
        await put(roomId, { ...doc, egressId: s.egressId, hls: s.hls, mp4: s.mp4 });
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
          await d.egress.stop(doc.egressId);
        } catch (e) {
          d.log.warn({ err: String(e), room: roomId }, 'egress stop'); // already ended on LiveKit's side
        }
      await put(roomId, { ...doc, state: 'off' });
    }),
  );

  return {
    async get(roomId: string): Promise<Broadcast> {
      await d.rooms.get(roomId);
      const doc = await get(roomId);
      if (doc.state !== 'starting' || d.clock() - doc.at < STARTING_MS) return view(doc);
      /* stuck: no webhook ever said it was live. Say so (the host can start again), and stop what may be running */
      return locked(roomId, async () => {
        const cur = await get(roomId);
        if (cur.state !== 'starting') return view(cur);
        if (cur.egressId) await d.egress.stop(cur.egressId).catch(() => undefined);
        const next: BroadcastDoc = {
          ...cur,
          state: 'failed',
          error:
            'the broadcast did not go live in time: check LiveKit Egress, its webhook and that the stage page opens',
        };
        await put(roomId, next);
        return view(next);
      });
    },

    async start(roomId: string, body: { rtmp?: Array<{ url: string; key: string }>; hls?: boolean; record?: boolean }) {
      const room = await d.rooms.get(roomId);
      if (ENDED.includes(room.state)) fail(409, 'room_over', 'this room has ended');
      if (!d.egress.ready)
        fail(501, 'realtime_not_configured', 'the broadcast needs LiveKit, which is not set up on this server');
      const hls = body.hls !== false,
        mp4 = body.record !== false;
      if ((hls || mp4) && !d.storage.ready)
        fail(501, 'storage_not_configured', 'HLS and recordings need storage (R2), which is not set up on this server');
      const rtmp = (body.rtmp ?? []).map((r) => r.url.replace(/\/$/, '') + '/' + r.key);
      if (!hls && !mp4 && !rtmp.length)
        fail(400, 'no_outputs', 'say where the broadcast goes: RTMP, HLS or a recording');
      return locked(roomId, async () => {
        const doc = await get(roomId);
        if (['starting', 'live', 'stopping'].includes(doc.state))
          fail(409, 'already_on', 'the broadcast is already ' + doc.state);
        const next: BroadcastDoc = { ...off(), state: 'starting', rtmp, outputs: { hls, mp4 } };
        await put(roomId, next);
        await d.jobs.send(START, { roomId });
        return view(next);
      }).then(async () => view(await get(roomId)));
    },

    async stop(roomId: string, delaySec = 0): Promise<Broadcast> {
      await d.rooms.get(roomId);
      const doc = await locked(roomId, async () => {
        const doc = await get(roomId);
        if (!['starting', 'live'].includes(doc.state)) return doc;
        const next = { ...doc, state: 'stopping' as const };
        await put(roomId, next);
        return next;
      });
      if (doc.state === 'stopping') await d.jobs.send(STOP, { roomId }, delaySec ? { delaySec } : undefined);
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
      await locked(roomId, async () => {
        const doc = await get(roomId);
        if (doc.egressId === e.id) {
          if (e.status === 'active' && doc.state === 'starting')
            await put(roomId, { ...doc, state: 'live', startedAt: d.clock() });
          else if (e.status === 'failed')
            await put(roomId, {
              ...doc,
              state: 'failed',
              error: 'the broadcast stopped: ' + (e.error ?? 'Egress failed'),
            });
          else if (e.status === 'complete' && doc.state !== 'off') await put(roomId, { ...doc, state: 'off' });
        }
        if (e.files.length && (e.status === 'complete' || e.status === 'failed')) {
          const list = (await d.store.getDoc<RecordingDoc[]>(roomId, 'recordings')) ?? [];
          for (const f of e.files)
            if (!list.some((r) => r.id === e.id && r.key === f.key))
              list.push({
                id: e.id,
                key: f.key,
                startedAt: f.startedAt,
                endedAt: f.endedAt,
                durationMs: f.durationMs,
                size: f.size,
              });
          await d.store.putDoc(roomId, 'recordings', list);
        }
      });
    },

    /** the watch page's stream, while live */
    async stream(roomId: string) {
      await d.rooms.get(roomId);
      const hls = live(await get(roomId));
      return { live: !!hls, hls };
    },

    async recordings(roomId: string) {
      await d.rooms.get(roomId);
      const list = (await d.store.getDoc<RecordingDoc[]>(roomId, 'recordings')) ?? [];
      return Promise.all(
        list.map(async (r) => ({
          id: r.id,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          durationMs: r.durationMs,
          size: r.size,
          url: await d.storage.signedUrl(r.key, 3600),
        })),
      );
    },
  };
}
export type BroadcastService = ReturnType<typeof broadcastService>;
