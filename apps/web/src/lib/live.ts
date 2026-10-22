'use client';
// The live socket (packages/contract/src/live.ts): one per page, per room. The server pushes state on channels; this
// keeps the latest of each, answers commands with acks, reconnects with backoff and resumes after the last frame.
// A server that cannot be reached leaves the socket `unavailable`: pages fall back to REST and it keeps trying, slowly.
import { useCallback, useEffect, useMemo } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import {
  liveUrl,
  LIVE_CLOSE,
  serverMessage,
  type AccountState,
  type ClockState,
  type Cue,
  type DirectorState,
  type LiveCommand,
  type LiveCommandName,
  type LiveRole,
  type MarketState,
  type Notice,
  type Room,
  type BookState,
  type ScreenState,
  type StandingsState,
} from '@earnduel/contract';
import { API_URL } from './api';

export type LiveStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'unavailable' | 'closed';

export interface LiveState {
  status: LiveStatus;
  closeReason: string | null;
  role: LiveRole | null;
  seat: string | null;
  /** server time minus this browser's time, in ms */
  offset: number;
  clock: ClockState | null;
  room: Room | null;
  markets: Record<string, MarketState>;
  standings: StandingsState | null;
  /** the host's HUD figures per seat (the host's socket only) */
  book: BookState | null;
  account: AccountState | null;
  cues: Cue[];
  /** the server director's state (host and stage) */
  director: DirectorState | null;
  /** the terminal of the trader on program, during a Paper round (host and stage) */
  screen: ScreenState | null;
  notices: Notice[];
  seq: number;
}

type ArgsOf<C extends LiveCommandName> = Extract<LiveCommand, { cmd: C }>['args'];
export interface LiveHandle {
  store: StoreApi<LiveState>;
  /** send a command; resolves when the server acknowledges it, rejects with its message when refused */
  send<C extends LiveCommandName>(cmd: C, args: ArgsOf<C>): Promise<void>;
  /** a desk: the market it is watching (its book and candles come at full speed), and whether its market list is open
   *  (the other markets' prices come only then) */
  focus(sym: string, list?: boolean): void;
  close(): void;
}

const empty = (): LiveState => ({
  status: 'idle',
  closeReason: null,
  role: null,
  seat: null,
  offset: 0,
  clock: null,
  room: null,
  markets: {},
  standings: null,
  book: null,
  account: null,
  cues: [],
  director: null,
  screen: null,
  notices: [],
  seq: 0,
});

const mergeCandles = (old: MarketState | undefined, next: MarketState): MarketState => {
  if (!old || !next.candles.length) return old ? { ...next, candles: old.candles } : next;
  const byT = new Map(old.candles.map((c) => [c.t, c]));
  for (const c of next.candles) byT.set(c.t, c);
  return { ...next, candles: [...byT.values()].sort((a, b) => a.t - b.t).slice(-720) };
};

export function connectLive(roomId: string, token: string): LiveHandle {
  const store = createStore<LiveState>(() => ({ ...empty(), status: 'connecting' }));
  /* a command waits for its ack across a reconnect: it is re-sent with the same id once the socket is back, and the
     server answers a known id from its memory instead of acting twice (no doubled order on a flaky line) */
  const pending = new Map<
    string,
    { resolve: () => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout>; wire: string }
  >();
  /* when a frame (or a pong) last arrived: a socket that has gone quiet is dead even if the browser has not noticed */
  let lastAt = Date.now();
  let watchdog: ReturnType<typeof setInterval> | null = null;
  let ws: WebSocket | null = null;
  let attempts = 0;
  let everOpened = false;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let focused: string | null = null;
  let listing = false;
  /* market frames waiting to go into the store together */
  const pendingMarkets = new Map<string, MarketState>();
  let pendingSeq = 0;
  let marketTimer: ReturnType<typeof setTimeout> | null = null;
  function flushMarkets() {
    marketTimer = null;
    if (!pendingMarkets.size) return;
    const s = store.getState();
    const markets = { ...s.markets };
    for (const [sym, mk] of pendingMarkets) markets[sym] = mk;
    pendingMarkets.clear();
    store.setState({ markets, seq: Math.max(s.seq, pendingSeq) });
  }
  let ping: ReturnType<typeof setInterval> | null = null;

  function open() {
    if (closed) return;
    try {
      ws = new WebSocket(liveUrl(API_URL, roomId, token));
    } catch {
      store.setState({ status: 'unavailable' });
      return;
    }
    ws.onopen = () => {
      attempts = 0;
      lastAt = Date.now();
      const { seq } = store.getState();
      if (everOpened && seq) ws?.send(JSON.stringify({ t: 'resume', after: seq }));
      /* the market this desk watches, said again on every new socket (the server forgets it with the old one) */
      if (focused) ws?.send(JSON.stringify({ t: 'focus', sym: focused, list: listing }));
      everOpened = true;
      /* commands that were in flight when the line dropped go again, with the same id */
      for (const [, p] of pending) ws?.send(p.wire);
      ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: 'ping' })), 15_000);
    };
    ws.onmessage = (ev) => {
      lastAt = Date.now();
      let raw: unknown;
      try {
        raw = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const parsed = serverMessage.safeParse(raw);
      if (!parsed.success) return;
      const m = parsed.data;
      const offset = 'now' in m && typeof m.now === 'number' ? m.now - Date.now() : store.getState().offset;
      if (m.t === 'hello') {
        /* merged with what this page already has, so a reconnect keeps the chart's candles; frames still waiting from
           before this hello are dropped (the hello is newer) */
        pendingMarkets.clear();
        const had = store.getState().markets;
        const markets: Record<string, MarketState> = {};
        for (const mk of m.snapshot.markets) markets[mk.sym] = mergeCandles(had[mk.sym], mk);
        store.setState({
          status: 'open',
          role: m.role,
          seat: m.seat,
          offset,
          seq: m.seq,
          clock: m.snapshot.clock,
          room: m.snapshot.room,
          markets,
          standings: m.snapshot.standings,
          book: m.snapshot.book,
          account: m.snapshot.account,
          cues: m.snapshot.cues,
          director: m.snapshot.director,
        });
      } else if (m.t === 'ack') {
        const p = pending.get(m.id);
        if (!p) return;
        pending.delete(m.id);
        clearTimeout(p.timer);
        if (m.ok) p.resolve();
        else p.reject(new Error(m.error?.message ?? 'The server refused that.'));
      } else if (m.t === 'pong') {
        store.setState({ offset });
      } else if (m.t === 'frame') {
        const s = store.getState();
        const base = { seq: Math.max(s.seq, m.seq), status: 'open' as const };
        switch (m.ch) {
          case 'clock':
            store.setState({ ...base, clock: m.data, offset: m.data.now - Date.now() });
            break;
          case 'room':
            store.setState({ ...base, room: m.data.room });
            break;
          case 'market': {
            /* prices arrive in bursts (every listed market's price at once, the watched one four times a second): they are
               gathered and put in the store together, at most ten times a second, so a burst is one render, not fifty */
            const sym = m.data.sym;
            pendingMarkets.set(sym, mergeCandles(pendingMarkets.get(sym) ?? s.markets[sym], m.data));
            pendingSeq = Math.max(pendingSeq, m.seq);
            marketTimer ??= setTimeout(flushMarkets, 100);
            break;
          }
          case 'standings':
            store.setState({ ...base, standings: m.data });
            break;
          case 'book':
            store.setState({ ...base, book: m.data });
            break;
          case 'account':
            store.setState({ ...base, account: m.data });
            break;
          case 'cues':
            store.setState({
              ...base,
              cues: [...s.cues.slice(-79), m.data],
              ...(m.data.kind === 'director' ? { director: m.data.data } : {}),
            });
            break;
          case 'screen':
            store.setState({ ...base, screen: m.data });
            break;
          case 'notice':
            store.setState({ ...base, notices: [...s.notices.slice(-49), m.data] });
            break;
        }
      }
    };
    ws.onclose = (event) => {
      if (ping) clearInterval(ping);
      ping = null;
      if (closed) return failPending('The connection closed before the server answered.');
      if (
        [
          LIVE_CLOSE.badToken,
          LIVE_CLOSE.forbidden,
          LIVE_CLOSE.noRoom,
          LIVE_CLOSE.badMessage,
          LIVE_CLOSE.replaced,
          LIVE_CLOSE.over,
        ].some((code) => code === event.code)
      ) {
        closed = true;
        failPending('The connection closed before the server answered.');
        store.setState({
          status: 'closed',
          closeReason:
            event.code === LIVE_CLOSE.replaced
              ? 'This seat was opened elsewhere. Continue in the other tab or device, or reload here to take it back.'
              : event.code === LIVE_CLOSE.over
                ? 'The show is over.'
                : 'This connection was closed. Reopen your pass to check access.',
        });
        return;
      }
      // a server that never accepted the socket (down, or not reachable from here): let the page use REST
      if (!everOpened && attempts >= 2) {
        // keep trying, slowly: the page works over REST meanwhile and connects as soon as the server answers
        store.setState({ status: 'unavailable' });
        attempts++;
        retry = setTimeout(open, 20_000 + Math.random() * 10_000);
        return;
      }
      attempts++;
      store.setState({ status: everOpened ? 'reconnecting' : 'connecting' });
      /* spread out: after a server restart every viewer comes back at once, and a fixed backoff makes them arrive in
         waves (each hello is built and sent per socket); the random share grows with the wait */
      const base = Math.min(15_000, 500 * 2 ** Math.min(attempts, 5));
      const wait = base + Math.random() * Math.max(400, base * 0.6);
      retry = setTimeout(open, wait);
    };
  }
  function failPending(why: string) {
    for (const [, p] of pending) {
      clearTimeout(p.timer);
      p.reject(new Error(why));
    }
    pending.clear();
  }
  /* reconnect now instead of waiting out the backoff (the network came back, or the page came back to the front) */
  function reconnectNow() {
    if (closed || (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING))) return;
    if (retry) clearTimeout(retry);
    retry = null;
    attempts = 0;
    open();
  }
  const onOnline = () => reconnectNow();
  const onOffline = () => {
    if (!closed && everOpened) store.setState({ status: 'reconnecting' });
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') reconnectNow();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    /* the server sends something at least every 20 s (frames, heartbeats, pongs to our 15 s pings): 40 s of silence on an
       open socket means it is dead (a Wi-Fi switch, a sleeping laptop); close it so the reconnect path runs */
    watchdog = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN && Date.now() - lastAt > 40_000) ws.close();
    }, 5_000);
  }

  open();

  return {
    store,
    send(cmd, args) {
      return new Promise<void>((resolve, reject) => {
        if (closed) return reject(new Error('This connection is closed.'));
        if (!everOpened) return reject(new Error('Not connected to the show yet. Try again in a moment.'));
        const id = crypto.randomUUID();
        const wire = JSON.stringify({ t: 'cmd', id, cmd, args });
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error('The server did not answer in time. Check your connection: it may still go through.'));
        }, 12_000);
        pending.set(id, { resolve, reject, timer, wire });
        /* sent now if the socket is open; otherwise it goes the moment the socket is back (onopen) */
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(wire);
      });
    },
    focus(sym, list = false) {
      if (focused === sym && listing === list) return;
      focused = sym;
      listing = list;
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'focus', sym, list }));
    },
    close() {
      closed = true;
      if (retry) clearTimeout(retry);
      if (marketTimer) clearTimeout(marketTimer);
      if (ping) clearInterval(ping);
      if (watchdog) clearInterval(watchdog);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
        document.removeEventListener('visibilitychange', onVisible);
      }
      failPending('The connection was closed.');
      ws?.close();
    },
  };
}

/* one connection per room and capability, shared by every component that asks, closed shortly after the last one leaves
   (so React's strict-mode double mount and quick re-mounts reuse the same socket) */
const pool = new Map<string, { handle: LiveHandle; users: number; timer: ReturnType<typeof setTimeout> | null }>();
function connection(roomId: string, token: string): { key: string; handle: LiveHandle } {
  const key = roomId + '|' + token;
  let e = pool.get(key);
  if (!e) {
    e = { handle: connectLive(roomId, token), users: 0, timer: null };
    pool.set(key, e);
  }
  return { key, handle: e.handle };
}
function acquire(key: string) {
  const e = pool.get(key);
  if (!e) return;
  e.users++;
  if (e.timer) clearTimeout(e.timer);
  e.timer = null;
}
function release(key: string) {
  const e = pool.get(key);
  if (!e) return;
  e.users--;
  if (e.users <= 0)
    e.timer = setTimeout(() => {
      e.handle.close();
      pool.delete(key);
    }, 3_000);
}
const fallbackStore = createStore<LiveState>(() => empty());

/** The room's live state while mounted (and while `token` is known). */
export function useLive(roomId: string, token: string | null) {
  const entry = useMemo(
    () => (token && typeof window !== 'undefined' ? connection(roomId, token) : null),
    [roomId, token],
  );
  useEffect(() => {
    if (!entry) return;
    acquire(entry.key);
    return () => release(entry.key);
  }, [entry]);
  const state = useStore(entry?.handle.store ?? fallbackStore);
  const send: LiveHandle['send'] =
    entry?.handle.send ?? (async () => Promise.reject(new Error('Not connected to the show.')));
  const focus = useCallback((sym: string, list?: boolean) => entry?.handle.focus(sym, list), [entry]);
  return { live: state, send, focus };
}

/** The server's "now", corrected for this browser's clock. */
