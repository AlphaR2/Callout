// Market data for Paper rooms from Hyperliquid's public WebSocket: ONE shared socket for every market and every room, an
// `l2Book` and a `trades` subscription per market, and the same rule as the Phoenix feed (phoenix.ts):
// Paper trades on the live book; while it cannot be reached the feed sends rehearsal prices, labelled so, and keeps
// retrying; a room takes rehearsal prices only before its bell, and after it a missing book is a stale book and trading on
// that market pauses. Why a second venue: Hyperliquid lists far more markets than Phoenix (every major perp, and builder
// markets for stocks and commodities) behind one free, keyless socket.
//
// The wire format is parsed in packages/paper/src/feed.ts (`parseHyperliquid`, tested without a network). Limits to respect
// (public docs, third-party summaries: confirm with `pnpm bench:feeds`): about 1000 subscriptions per address and a
// handful of connections, a ping at least every minute.
import {
  type FeedMessage,
  HYPERLIQUID_REST,
  HYPERLIQUID_WS,
  hyperliquidCoin,
  MARKETS,
  parseHyperliquid,
  parseHyperliquidMeta,
  rehearsalFeed,
  type Source,
} from '@earnduel/paper';
import WebSocket from 'ws';
import { Fanout, type FeedListener, type FeedOptions, type MarketFeed, seedOf } from './phoenix';

/** no live book for this long: rehearsal prices fill in (a room takes them only before its bell) */
const FALLBACK_MS = 5000;
const PING_MS = 25_000;

interface Market {
  sym: string;
  coin: string;
  fan: Fanout;
  lastBookAt: number;
  lastMid: number | null;
  onRehearsal: boolean;
  rehearsal: ReturnType<typeof rehearsalFeed>;
  pump: NodeJS.Timeout;
}

export function hyperliquidFeed(o: FeedOptions = {}): MarketFeed {
  const now = o.now ?? Date.now;
  const url = o.url ?? HYPERLIQUID_WS;
  const every = o.everyMs ?? 250;
  const F = o.fetch ?? globalThis.fetch;

  const markets = new Map<string, Market>();
  /** Hyperliquid's coin name → ours, for the parser */
  const alias: Record<string, string> = {};
  let sock: WebSocket | null = null;
  let retries = 0;
  let retryTimer: NodeJS.Timeout | null = null;
  let pingTimer: NodeJS.Timeout | null = null;
  let closed = false;

  const send = (msg: object) => {
    try {
      if (sock?.readyState === WebSocket.OPEN) sock.send(JSON.stringify(msg));
    } catch {
      /* the socket closed under us: the reconnect subscribes again */
    }
  };
  const subscribeCoin = (coin: string) => {
    send({ method: 'subscribe', subscription: { type: 'l2Book', coin } });
    send({ method: 'subscribe', subscription: { type: 'trades', coin } });
  };

  function open() {
    if (closed) return;
    try {
      sock = new WebSocket(url);
    } catch (e) {
      o.log?.warn({ err: String(e) }, 'hyperliquid: cannot open');
      return again();
    }
    const s = sock;
    s.on('open', () => {
      retries = 0;
      for (const m of markets.values()) subscribeCoin(m.coin);
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => send({ method: 'ping' }), PING_MS);
      pingTimer.unref();
    });
    s.on('message', (data) => {
      /* a frame we cannot read is dropped and logged: nothing a venue sends may throw out of this handler */
      try {
        const t = now();
        for (const m of parseHyperliquid(String(data), alias, t).out) {
          const mk = markets.get(m.sym);
          if (!mk) continue;
          if (m.kind === 'book') {
            mk.lastBookAt = t;
            if (mk.onRehearsal) {
              mk.onRehearsal = false;
              o.log?.info({ sym: m.sym }, 'hyperliquid: live book is back');
              o.onSource?.(m.sym, 'live');
            }
            const b = Number(m.bids?.[0]?.[0]),
              a = Number(m.asks?.[0]?.[0]);
            if (b > 0 && a > 0) mk.lastMid = (a + b) / 2;
          }
          mk.fan.send(m, 'live', (e) => o.log?.error?.({ err: e, sym: m.sym }, 'hyperliquid: listener'));
        }
      } catch (e) {
        o.log?.warn({ err: String(e) }, 'hyperliquid: bad frame');
      }
    });
    s.on('error', (e) => o.log?.warn({ err: e.message }, 'hyperliquid: socket error'));
    s.on('close', () => {
      if (pingTimer) clearInterval(pingTimer);
      sock = null;
      again();
    });
  }
  function again() {
    if (closed) return;
    retries++;
    retryTimer = setTimeout(open, Math.min(30_000, 1000 * 2 ** Math.min(5, retries - 1)));
    retryTimer.unref();
  }

  /** the markets' maximum leverage, once, over REST; best effort */
  async function meta() {
    try {
      const r = await F(HYPERLIQUID_REST, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'meta' }),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return;
      for (const m of parseHyperliquidMeta(await r.json(), alias, now())) markets.get(m.sym)?.fan.send(m, 'live');
    } catch (e) {
      o.log?.warn({ err: String(e) }, 'hyperliquid: meta');
    }
  }

  function add(sym: string): Market {
    const coin = hyperliquidCoin(sym);
    alias[coin] = sym;
    const rehearsal = rehearsalFeed(seedOf(sym), [sym]);
    const m: Market = {
      sym,
      coin,
      fan: new Fanout(),
      lastBookAt: 0,
      lastMid: null,
      onRehearsal: false,
      rehearsal,
      /* the rehearsal pump: runs only while the live book is missing */
      pump: setInterval(() => {
        const t = now();
        if (t - m.lastBookAt < FALLBACK_MS) return;
        if (!m.onRehearsal) {
          m.onRehearsal = true;
          o.log?.warn({ sym }, 'hyperliquid: no live book, sending rehearsal prices');
          o.onSource?.(sym, 'rehearsal');
        }
        if (m.lastMid != null) m.rehearsal.anchor(sym, m.lastMid);
        m.lastMid = null;
        for (const msg of m.rehearsal.step(t)) m.fan.send(msg as FeedMessage, 'rehearsal');
      }, every),
    };
    m.pump.unref();
    markets.set(sym, m);
    if (!sock) open();
    else subscribeCoin(coin);
    void meta();
    return m;
  }

  return {
    kind: 'hyperliquid',
    subscribe(sym, fn: FeedListener) {
      const m = markets.get(sym) ?? add(sym);
      const off = m.fan.add(fn);
      const info = MARKETS[sym];
      if (info) fn({ kind: 'meta', sym, maxLeverage: info.maxLeverage, name: info.name, recvT: now() }, 'rehearsal');
      return () => {
        off();
        if (!m.fan.size) {
          clearInterval(m.pump);
          markets.delete(sym);
          send({ method: 'unsubscribe', subscription: { type: 'l2Book', coin: m.coin } });
          send({ method: 'unsubscribe', subscription: { type: 'trades', coin: m.coin } });
        }
      };
    },
    status: () =>
      Object.fromEntries(
        [...markets].map(([s, m]) => [
          s,
          {
            source: (now() - m.lastBookAt < FALLBACK_MS ? 'live' : 'rehearsal') as Source,
            lastBookAt: m.lastBookAt,
            retries,
          },
        ]),
      ),
    close() {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      for (const m of markets.values()) clearInterval(m.pump);
      markets.clear();
      try {
        sock?.close();
      } catch {
        /* already gone */
      }
    },
  };
}
