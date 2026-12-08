// Seam 5 of the Callout integration, part 1 (watching): his Live feed shows our real rooms. Each live Paper room on the
// public list (GET /v1/upcoming) becomes one of his shows (`makeShow({ remote })`), fed by the room's socket as a viewer:
// the seats and their order (on Edge), each seat's profit, Edge and largest open trade, the round and its clock, how
// many are watching. His directing (who is on screen, cuts, alerts) runs on those numbers, as decided 26 Nov 2026; his
// simulated shows are not started (`SEAMS.live`). Nothing here decides anything.
//
// Needs the market (lib/callout/market.ts) ready first: a show draws its seats' markets.
import {
  liveToken,
  liveUrl,
  serverMessage,
  upcomingRow,
  type ClockState,
  type LiveFrame,
  type Room,
  type StandingsState,
} from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { initials } from '@/callout/core/calls';
import { PAIRS, pairOf } from '@/callout/core/market';
import { T_LIVE, WATCH, makeShow } from '@/callout/core/show';
import { SEAMS } from '@/callout/seams';
import type { Show } from '@/callout/types/show';
import { chatAttach, chatDetach, chatTake } from './chat';
import { pmAttach, pmDetach, pmTake } from './predict';
import { roomRemote } from './room-feed';

/* a bout that just went on air is on the list within a few seconds (it was 30 s: a player had to hard-refresh to see it) */
const LIST_MS = 6_000;
const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];
const upcoming = z.object({ duels: z.array(upcomingRow) });

export interface LiveDeps {
  api: string;
  fetch?: typeof fetch;
  WebSocket?: typeof WebSocket;
}

interface Feed {
  id: string;
  name: string;
  roundMin: number;
  roundLen?: number;
  room: Room | null;
  clock: ClockState | null;
  standings: StandingsState | null;
  /** server ms − this device's ms (from the socket's hello) */
  offset: number;
  show: Show | null;
  ws: WebSocket | null;
  tries: number;
  retry: ReturnType<typeof setTimeout> | null;
  gone: boolean;
  /** the last round's trading start on the show clock (kept through the bell and the break) */
  lastLive?: number;
}

export function connectLive(d: LiveDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const Socket = d.WebSocket ?? WebSocket;
  const feeds = new Map<string, Feed>();
  let stopped = false;
  SEAMS.live = true;

  const remote = (f: Feed) => roomRemote(Object.assign(f, { faces: { api, room: f.id, fetch: doFetch } }));

  /** how far into the show the heat is by the server's clock, so a page that opens mid-heat (or is refreshed) joins at
   *  the real moment instead of starting the round over; his show counts from its own 5 s count-in */
  function elapsedOf(f: Feed): number {
    const at = remote(f).liveAt();
    return at == null ? 0 : Math.max(0, Date.now() / 1000 - at) + T_LIVE;
  }

  /** the room is ready to be a show once its seats and clock are known */
  function maybeShow(f: Feed) {
    if (f.show || !f.room || !f.clock || !f.standings || f.gone) return;
    const lead = f.standings.rows.find((r) => r.top)?.top?.sym;
    const gp = (lead && pairOf(lead) ? lead : PAIRS[0]?.s) ?? null;
    if (!gp) return; // no market priced yet: the next frame tries again
    f.show = makeShow({
      key: 'room:' + f.id,
      title: f.name,
      host: { h: f.name, ini: initials(f.name) },
      gp,
      watch: f.clock.watching ?? 0,
      off: elapsedOf(f),
      pool: [],
      rounds: f.clock.segment.of ?? 1,
      roundLen: f.roundMin * 60,
      remote: remote(f),
    });
    WATCH.shows.push(f.show);
    /* its chat: the latest lines, then each one as it is said (lib/callout/chat.ts) */
    chatAttach(f.id, () => (f.show && !f.show.dead ? f.show : null));
    /* its coin predictions: the room's questions, then each `markets` frame (lib/callout/predict.ts) */
    pmAttach(f.id, () => (f.show && !f.show.dead ? f.show : null));
    emit('live');
    /* the first show on the list is the one on screen without anyone choosing it: tell his chat dock (it follows `show`), or the
       dock stays empty until you pick a show by hand */
    if (WATCH.cur() === f.show) emit('show', f.show);
  }

  function drop(f: Feed) {
    f.gone = true;
    chatDetach(f.id);
    pmDetach(f.id);
    if (f.retry) clearTimeout(f.retry);
    f.ws?.close();
    f.ws = null;
    if (f.show) {
      f.show.setInView(false);
      f.show.dead = true;
      const i = WATCH.shows.indexOf(f.show);
      if (i >= 0) WATCH.shows.splice(i, 1);
      if (WATCH.index >= WATCH.shows.length) WATCH.index = 0;
      emit('live');
      /* the show on screen may have changed with it */
      const cur = WATCH.cur();
      if (cur) emit('show', cur);
    }
    feeds.delete(f.id);
  }

  function take(f: Feed, ch: LiveFrame['ch'], data: unknown) {
    if (ch === 'chat') return chatTake(f.id, data);
    if (ch === 'markets') return pmTake(f.id, data);
    if (ch === 'room') f.room = (data as { room: Room }).room;
    else if (ch === 'clock') f.clock = data as ClockState;
    else if (ch === 'standings') f.standings = data as StandingsState;
    if (f.clock?.segment.kind === 'result' || f.room?.state === 'ended' || f.room?.state === 'closed') return drop(f);
    maybeShow(f);
  }

  async function connect(f: Feed) {
    if (stopped || f.gone) return;
    let token: string;
    try {
      const r = await doFetch(`${api}/v1/watch/${encodeURIComponent(f.id)}/token`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!r.ok) return drop(f);
      token = liveToken.parse(await r.json()).token;
    } catch {
      return again(f);
    }
    const sock = new Socket(liveUrl(api, f.id, token));
    f.ws = sock;
    sock.onmessage = (e) => {
      let json: unknown;
      try {
        json = JSON.parse(String(e.data));
      } catch {
        return;
      }
      const m = serverMessage.safeParse(json);
      if (!m.success) return;
      const msg = m.data;
      if (msg.t === 'hello') {
        f.tries = 0;
        f.offset = msg.now - Date.now();
        f.room = msg.snapshot.room;
        f.clock = msg.snapshot.clock;
        f.standings = msg.snapshot.standings;
        take(f, 'standings', f.standings);
      } else if (msg.t === 'frame') take(f, msg.ch, msg.data);
    };
    sock.onclose = () => {
      if (f.ws === sock) f.ws = null;
      again(f);
    };
  }
  function again(f: Feed) {
    if (stopped || f.gone) return;
    const wait = BACKOFF_MS[Math.min(f.tries++, BACKOFF_MS.length - 1)]!;
    f.retry = setTimeout(() => void connect(f), wait * (0.75 + Math.random() * 0.5));
  }

  /** the public list: live Paper rooms join the feed, rooms that left the list leave it */
  async function refresh() {
    let rows: z.infer<typeof upcomingRow>[];
    try {
      const r = await doFetch(`${api}/v1/upcoming`, { credentials: 'include' });
      if (!r.ok) return;
      rows = upcoming.parse(await r.json()).duels;
    } catch {
      return;
    }
    if (stopped) return;
    const live = rows.filter((x) => x.state === 'live' && x.play === 'paper');
    const ids = new Set(live.map((x) => x.room));
    for (const f of [...feeds.values()]) if (!ids.has(f.id)) drop(f);
    for (const x of live)
      if (!feeds.has(x.room)) {
        const f: Feed = {
          id: x.room,
          name: x.name,
          roundMin: x.roundMin,
          roundLen: x.roundMin * 60,
          room: null,
          clock: null,
          standings: null,
          offset: 0,
          show: null,
          ws: null,
          tries: 0,
          retry: null,
          gone: false,
        };
        feeds.set(f.id, f);
        void connect(f);
      }
  }

  /* who is watching, for the numbers on the show (his "N watching", the host's count): this page says "I am here" for the
     one show on screen, every 10 s, and "I have gone" the moment it is swiped away, the tab is hidden or the page closes.
     The id is made up by this page: no account, nothing stored. */
  const me = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
  const here = new Map<string, number>(); // room id → when this page last said it was there
  const say = (path: 'ping' | 'leave', room: string, beacon = false) => {
    const url = `${api}/v1/watch/${encodeURIComponent(room)}/${path}`;
    const body = JSON.stringify({ id: me });
    if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
      return;
    }
    void doFetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body,
    }).catch(() => undefined);
  };
  function presence(now = Date.now()) {
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    for (const f of feeds.values()) {
      const on = visible && !f.gone && !!f.show && !f.show.dead && f.show.inView;
      const at = here.get(f.id);
      if (on && (at === undefined || now - at >= 10_000)) {
        here.set(f.id, now);
        say('ping', f.id);
      } else if (!on && at !== undefined) {
        here.delete(f.id);
        say('leave', f.id);
      }
    }
    /* a show that left the list: nothing to tell */
    for (const id of [...here.keys()]) if (!feeds.has(id)) here.delete(id);
  }
  const presenceTimer = setInterval(() => presence(), 2_000);
  const bye = () => {
    for (const id of here.keys()) say('leave', id, true);
    here.clear();
  };
  if (typeof window !== 'undefined') window.addEventListener('pagehide', bye);

  const timer = setInterval(() => {
    /* a hidden tab does not ask; coming back asks at once */
    if (typeof document === 'undefined' || document.visibilityState === 'visible') void refresh();
  }, LIST_MS);
  const wake = () => {
    if (document.visibilityState === 'visible') void refresh();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
  }
  const ready = refresh();
  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      clearInterval(timer);
      clearInterval(presenceTimer);
      bye();
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', bye);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', wake);
        window.removeEventListener('focus', wake);
      }
      for (const f of [...feeds.values()]) drop(f);
      SEAMS.live = false;
    },
  };
}
