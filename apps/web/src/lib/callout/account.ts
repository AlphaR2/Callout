// Seam 2 of the Callout integration: his paper account (src/callout/core/state.ts `ST.cash`, `ST.positions`,
// `ST.history`) kept from our server's paper desk. Plugging in (`SEAMS.positions`) makes his ticket, close buttons, edit
// and reset ask the server, with a loading state until it answers (decided 25 Nov 2026); his stop/take loop and demo
// account stay off. Stops, takes and liquidations happen on the server and arrive on the paper socket.
//
// Needs the market (lib/callout/market.ts) ready first: a position is drawn on its pair. Nothing here decides anything:
// every number is the server's answer.
import {
  paperAccount,
  paperMessage,
  paperTrade,
  paperUrl,
  type PaperAccount,
  type PaperTrade,
} from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { CALLS } from '@/callout/core/calls';
import { callBySid, sidOfCall } from './calls';
import { plainFades } from './zuby';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { WATCH } from '@/callout/core/show';
import { toast } from '@/callout/core/ui';
import { SEAMS, type PositionsSeam } from '@/callout/seams';
import type { Call, ClosedTrade, CloseReason, OpenPosInput, Position } from '@/callout/types/core';
import type { PositionEdge } from '@/callout/types/edge';

const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];
const withTrade = z.object({ trade: paperTrade, account: paperAccount });
const onlyAccount = z.object({ account: paperAccount });
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export interface AccountDeps {
  /** our server, NEXT_PUBLIC_API_URL */
  api: string;
  fetch?: typeof fetch;
  WebSocket?: typeof WebSocket;
}

export interface AccountHandle {
  /** resolves once the account is loaded (or known to be signed out) */
  ready: Promise<void>;
  /** false until a session is seen: trading asks the person to sign in */
  readonly signedIn: boolean;
  stop(): void;
}

/** the engine's trade id ('t12') as his numeric position id (12) */
const idOf = (id: string) => Number(id.slice(1));

export function connectAccount(d: AccountDeps): AccountHandle {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const Socket = d.WebSocket ?? WebSocket;
  /* his position objects, kept by id: a screen that holds one (the edit ticket) sees it update */
  const byId = new Map<number, Position>();
  /* closed trades already announced (a close can arrive both as the answer and on the socket) */
  const told = new Set<number>();
  let signedIn = false;
  let stopped = false;
  let ws: WebSocket | null = null;
  let tries = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;

  /* a trade copied from a call carries the server's id of the call (lib/callout/calls.ts keeps both ids) */
  const callOf = (id: string | null): Call | null =>
    callBySid(id) ?? (id ? (CALLS.find((c) => String(c.id) === id) ?? null) : null);

  function egOf(x: PaperTrade): PositionEdge {
    /* a trade a call was posted from hands its score to the call (the server moved it) */
    if (!x.eg) return { skip: x.meta.call ? 'copy' : byId.get(idOf(x.id))?.myCall ? 'call' : 'open' };
    return { L: x.eg.line, scored: x.eg.scored, ...(x.eg.edge != null ? { edge: x.eg.edge } : {}) };
  }

  function toPos(x: PaperTrade): Position | null {
    const pair = pairOf(x.sym);
    if (!pair) return null; // a market the list no longer prices: shown again once it is
    const id = idOf(x.id);
    const prev = byId.get(id);
    const plain = plainFades.has(x.id);
    const f = {
      id,
      pair,
      side: x.side,
      usd: x.margin,
      lev: x.lev,
      bout: false,
      entry: x.entry,
      qty: x.qty,
      tp: x.take,
      sl: x.stop,
      /* a fade the server did not make a duel shows as a plain trade (lib/callout/zuby.ts) */
      from: plain ? null : x.meta.from,
      tag: plain ? null : x.meta.tag,
      call: callOf(x.meta.call),
      followExit: x.meta.followExit,
      /* a fade (seam 7): the duel the server keeps; his chart-candle id is not the server's, so none is kept */
      kr: plain
        ? null
        : (prev?.kr ?? (x.meta.kr ? { mode: 'fade' as const, tf: x.meta.kr.tf, tId: -1, chg: x.meta.kr.chg } : null)),
      t: x.openedAt,
      /* how the server scores it (seam 4): his edgeTag and edgeSettle find it decided, and work nothing out */
      ...(x.eg !== undefined ? { eg: egOf(x) } : {}),
    };
    if (prev) return Object.assign(prev, f);
    const p = f as Position;
    byId.set(id, p);
    pair.markers.push({ t: x.openedAt, price: x.entry, side: x.side }); // his fill marker on the chart
    return p;
  }

  function toClosed(x: PaperTrade): ClosedTrade | null {
    const p = toPos(x);
    if (!p || x.exit == null || x.pnl == null) return null;
    return {
      ...p,
      exit: x.exit,
      pnl: x.pnl,
      why: (x.why ?? 'manual') as CloseReason,
      closedAt: x.closedAt ?? x.openedAt,
    } as ClosedTrade;
  }

  /** the server's account into his state; while a bout runs his paper account is parked, so it goes there */
  function sync(a: PaperAccount) {
    const open = a.open.map(toPos).filter((p): p is Position => !!p);
    const keep = new Set(open.map((p) => p.id));
    for (const id of [...byId.keys()]) if (!keep.has(id)) byId.delete(id);
    const history = a.history.map(toClosed).filter((h): h is ClosedTrade => !!h);
    if (ST.parked) {
      ST.parked.cash = a.cash;
      ST.parked.positions = open;
    } else {
      ST.cash = a.cash;
      ST.positions = open;
    }
    ST.history = history;
    emit('pos');
  }

  /** a closed trade, told once: his notes (target hit, stopped, liquidated) follow `closed` */
  function announce(x: PaperTrade): ClosedTrade | null {
    const h = toClosed(x);
    if (!h || told.has(h.id)) return h;
    told.add(h.id);
    emit('closed', h);
    return h;
  }

  async function call<T>(method: string, path: string, body: unknown, parse: z.ZodType<T>): Promise<T | null> {
    let r: Response;
    try {
      r = await doFetch(api + path, {
        method,
        credentials: 'include',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      toast('No connection: try again');
      return null;
    }
    const json: unknown = await r.json().catch(() => null);
    if (r.ok) return parse.parse(json);
    if (r.status === 401) {
      signedIn = false;
      toast('Sign in to trade');
      return null;
    }
    const e = apiError.safeParse(json);
    toast(e.success ? e.data.error.message : 'Something went wrong: try again');
    return null;
  }

  /** a trade from a real room's copy button names the room and the seat copied (the room counts its copies) */
  function copyOf(o: OpenPosInput) {
    const sh = WATCH.cur();
    if (o.tag !== 'copy' || !sh?.cfg.remote || !sh.cfg.key.startsWith('room:') || !sh.S.cues.ctaId) return {};
    return { copyOf: { room: sh.cfg.key.slice(5), seat: sh.S.cues.ctaId } };
  }

  const seam: PositionsSeam = {
    async open(o: OpenPosInput) {
      /* preview: his demo calls are look-only, so copying one places nothing (lib/callout/calls.ts) */
      if (o.call && SEAMS.preview && !sidOfCall(o.call)) {
        toast('A preview call: copy a real call to trade it');
        return null;
      }
      const r = await call(
        'POST',
        '/v1/paper/orders',
        {
          sym: o.pair.s,
          side: o.side,
          margin: o.usd,
          lev: o.lev || 1,
          ...(o.tpP && o.tpP > 0 ? { takePct: o.tpP } : {}),
          ...(o.slP && o.slP > 0 ? { stopPct: o.slP } : {}),
          meta: {
            from: o.from ?? null,
            tag: o.tag ?? null,
            call: o.call ? (sidOfCall(o.call) ?? String(o.call.id)) : null,
            followExit: !!o.followExit,
            ...copyOf(o),
            /* a fade against Zuby's forecast: the server decides its duel (seam 7) */
            ...(o.kr && o.kr.mode === 'fade' && o.kr.chg != null ? { kr: { tf: o.kr.tf, chg: o.kr.chg } } : {}),
          },
        },
        withTrade,
      );
      if (!r) return null;
      sync(r.account);
      if (r.trade.closedAt != null) {
        announce(r.trade);
        return null; // it closed on its first heartbeat: the note says how
      }
      return byId.get(idOf(r.trade.id)) ?? null;
    },
    async close(p: Position, why: CloseReason) {
      const r = await call(
        'POST',
        `/v1/paper/trades/t${p.id}/close`,
        { why: why === 'analyst' ? 'analyst' : 'manual' },
        withTrade,
      );
      if (!r) {
        void reload(); // it may have closed on the server already (a stop): show what is true
        return null;
      }
      sync(r.account);
      return announce(r.trade);
    },
    async brackets(p: Position, tp: number | null, sl: number | null) {
      const r = await call('PATCH', `/v1/paper/trades/t${p.id}`, { stop: sl, take: tp }, onlyAccount);
      if (!r) return false;
      sync(r.account);
      return true;
    },
    async reset() {
      const r = await call('POST', '/v1/paper/reset', {}, onlyAccount);
      if (!r) return false;
      byId.clear();
      told.clear();
      sync(r.account);
      return true;
    },
  };

  async function reload() {
    try {
      const r = await doFetch(api + '/v1/paper', { credentials: 'include' });
      if (r.status === 401) {
        signedIn = false;
        return;
      }
      if (!r.ok) return;
      signedIn = true;
      sync(paperAccount.parse(await r.json()));
    } catch {
      /* the next reconnect asks again */
    }
  }

  function connect() {
    if (stopped || !signedIn) return;
    const sock = new Socket(paperUrl(api));
    ws = sock;
    sock.onopen = () => {
      if (tries > 0) void reload(); // what happened while the socket was down
      tries = 0;
    };
    sock.onmessage = (e) => {
      let json: unknown;
      try {
        json = JSON.parse(String(e.data));
      } catch {
        return;
      }
      const m = paperMessage.safeParse(json);
      if (!m.success || m.data.t !== 'acct') return;
      sync(m.data.account);
      if (m.data.closed) announce(m.data.closed);
    };
    sock.onclose = () => {
      if (ws === sock) ws = null;
      if (stopped) return;
      const wait = BACKOFF_MS[Math.min(tries++, BACKOFF_MS.length - 1)]!;
      retry = setTimeout(connect, wait * (0.75 + Math.random() * 0.5));
    };
  }

  SEAMS.positions = seam;
  const ready = (async () => {
    await reload();
    connect();
  })();

  return {
    ready,
    get signedIn() {
      return signedIn;
    },
    stop() {
      stopped = true;
      if (SEAMS.positions === seam) SEAMS.positions = null;
      if (retry) clearTimeout(retry);
      ws?.close();
      ws = null;
    },
  };
}
