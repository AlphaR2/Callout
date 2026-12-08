// Coin predictions on our server (December batch, modules/pmarkets): yes-or-no questions on the round now playing and on
// the big markets, priced by a pm-AMM pool. They go into the founder's own list (`MARKETS`), so his cards in a show's
// chat, his Panta button count, his Predictions tab and his You › Bouts rows show them as he drew them. A question on a
// market has no show (`sh: null`): its card opens in its own sheet. Every buy and sale is the server's: this sends what
// to buy, then shows the server's price, your holding and your coins. Validated with the contract before anything
// reaches his objects. Coins only here; USDC questions are the wallet's (lib/callout/wallet.ts).
import { pmList, pmMarket, pmPosition, pmQuote, pmTraded, type PmMarket, type PmPosition } from '@earnduel/contract';
import { z } from 'zod';
import { emit } from '@/callout/core/bus';
import { MARKETS, chatPush, pf } from '@/callout/core/predictions';
import { ST } from '@/callout/core/state';
import { pickMarket } from '@/callout/core/ticket';
import { toast } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import type { ChatShow, Market, MarketKind, MarketSide, MarketStatus } from '@/callout/types/predictions';

/** the open questions on markets are read again this often while the app is open */
const REFRESH_MS = 10_000;
/** what a buy or sale may slip from its quote before the server refuses it (409 price_moved) */
const SLIP = 0.03;

const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const mineList = z.object({ items: z.array(z.object({ market: pmMarket, mine: pmPosition })) });
const frame = z.object({ markets: z.array(pmMarket) });

export interface PredictDeps {
  api: string;
  fetch?: typeof fetch;
  /** leave his app for one of ours (tests pass their own) */
  go?: (href: string) => void;
  /** the coin wallet changed: read it again (lib/callout/points.ts) */
  refreshPoints?: () => Promise<unknown>;
}

/** his kinds: a question on a market to a set time reads as his price question */
const kindOf = (k: PmMarket['kind']): MarketKind => k;
const statusOf = (s: PmMarket['state']): MarketStatus => (s === 'yes' || s === 'no' || s === 'void' ? s : 'open');

/** the connection now, for Live's rooms (lib/callout/live.ts) */
let current: ReturnType<typeof connectPredict> | null = null;
export const pmAttach = (id: string, show: () => ChatShow | null) => current?.attach(id, show);
export const pmDetach = (id: string) => current?.detach(id);
export const pmTake = (id: string, data: unknown) => current?.take(id, data);
/** open a question's card by its server id (Zuby's market page): false when it is not one of ours here */
export const pmOpen = (id: string): Promise<boolean> => current?.open(id) ?? Promise.resolve(false);

export function connectPredict(d: PredictDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  const go = d.go ?? ((href: string) => window.location.assign(href));
  /** server id → his row; his ids are numbers, so ours get their own from a high counter */
  const rows = new Map<string, Market>();
  let seq = 1_000_000;
  /** rooms whose show is on screen (lib/callout/live.ts attaches them) */
  const rooms = new Map<string, () => ChatShow | null>();
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const busy = new Set<string>();

  async function call<T>(
    path: string,
    parse: z.ZodType<T>,
    init?: RequestInit,
  ): Promise<T | { error: string; status: number }> {
    try {
      const r = await doFetch(api + path, { credentials: 'include', cache: 'no-store', ...init });
      const body = await r.json().catch(() => null);
      if (r.ok) {
        const P = parse.safeParse(body);
        return P.success ? P.data : { error: 'The answer did not read right. Try again.', status: 0 };
      }
      const E = apiError.safeParse(body);
      return {
        error:
          r.status === 401 ? 'Sign in to predict' : E.success ? E.data.error.message : 'That did not work. Try again.',
        status: r.status,
      };
    } catch {
      return { error: 'Not reachable. Try again.', status: 0 };
    }
  }
  const failed = <T>(x: T | { error: string; status: number }): x is { error: string; status: number } =>
    !!x &&
    typeof x === 'object' &&
    'error' in x &&
    typeof (x as { error: unknown }).error === 'string' &&
    'status' in x;

  /** a holding into his stake: coins in (spent less taken back), the shares, what they sell for now, what was paid */
  function stakeOf(p: PmPosition) {
    return {
      side: p.side as MarketSide,
      amt: Math.max(0, p.paid - p.got),
      shares: p.shares,
      value: p.value,
      ...(p.payout != null ? { paid: p.payout } : {}),
    };
  }

  /** the server's question into his row (made once, then updated in place so his cards keep it) */
  function upsert(x: PmMarket, sh: ChatShow | null, mine?: PmPosition | null): Market {
    let m = rows.get(x.id);
    const was = m?.status;
    const hist: [number, number][] = x.history.length
      ? x.history.map(([t, c]) => [Math.max(0, (t - x.openedAt) / 1000), c / 100])
      : [[0, x.yes / 100]];
    if (!m) {
      m = {
        id: ++seq,
        sh,
        round: x.round ?? 0,
        status: 'open',
        yes: 0,
        no: 0,
        mine: null,
        hist,
        t0: x.openedAt,
        by: null,
        kind: kindOf(x.kind),
        q: x.question,
      };
      rows.set(x.id, m);
      MARKETS.push(m);
    }
    if (sh && !m.sh) m.sh = sh;
    m.status = statusOf(x.state);
    m.yes = x.yes;
    m.no = 100 - x.yes;
    m.hist = hist;
    if (x.a) m.a = x.a;
    if (x.b) m.b = x.b;
    if (x.sym) m.sym = x.sym;
    if (x.strike != null) m.strike = x.strike;
    m.pm = {
      id: x.id,
      currency: x.currency,
      state: x.state,
      rule: x.rule,
      closesAt: x.closesAt,
      settlesAt: x.settlesAt,
      vol: x.volume,
      traders: x.traders,
      sym: x.sym,
      voidWhy: x.voidWhy,
    };
    /* sold out of it, and nothing paid yet: you hold nothing (either side is open to you again) */
    if (mine !== undefined) m.mine = mine && (mine.shares > 0 || mine.payout != null) ? stakeOf(mine) : null;
    /* it settled while on screen: his SETTLED line in the show's chat, once */
    if (was === 'open' && m.status !== 'open' && m.sh)
      chatPush(m.sh, {
        sys: 'SETTLED',
        col: m.status === 'yes' ? '#3DDC84' : m.status === 'no' ? '#F0445A' : '#A2A6B0',
        txt: `${m.status.toUpperCase()} · ${m.q.replace(/\?$/, '')}`,
      });
    return m;
  }

  /** a room's questions (all of them, settled too) and your holdings in them */
  async function loadRoom(id: string) {
    const L = await call(`/v1/pm/markets?room=${encodeURIComponent(id)}`, pmList);
    const sh = rooms.get(id)?.() ?? null;
    if (failed(L) || stopped || !sh) return;
    const mine = new Map(L.mine.map((p) => [p.market, p]));
    for (const x of [...L.live, ...L.markets, ...L.calls])
      if (x.currency === 'coins') upsert(x, sh, mine.get(x.id) ?? null);
    emit('chat');
  }

  /** the questions on markets and calls (no show), and your holdings in them */
  async function loadOpen() {
    const L = await call('/v1/pm/markets', pmList);
    if (failed(L) || stopped) return;
    const mine = new Map(L.mine.map((p) => [p.market, p]));
    /* USDC ones too (open ones only): listed beside the coin ones, traded on the real-money page */
    for (const x of [...L.markets, ...L.calls])
      if (!x.room && (x.currency === 'coins' || x.state === 'open'))
        upsert(x, null, x.currency === 'coins' ? (mine.get(x.id) ?? null) : undefined);
    emit('chat');
  }

  /** your predictions, for his You › Bouts rows (`ST.bets`), newest first */
  async function loadMine() {
    const L = await call('/v1/me/pm', mineList);
    if (failed(L) || stopped) return;
    ST.bets = L.items
      .filter((i) => i.market.currency === 'coins')
      .map(({ market: x, mine: p }) => {
        const m = upsert(x, rows.get(x.id)?.sh ?? null, p);
        const over = m.status !== 'open';
        /* sold out of it before the end: done, with what the sales brought */
        const sold = p.shares <= 0 && p.payout == null && p.got > 0;
        return {
          m,
          q: x.question,
          side: p.side,
          show: m.sh?.cfg.title ?? x.sym ?? 'Prediction',
          /* void: what was staked came back, so it reads as the side taken */
          res: sold ? p.side : over ? (m.status === 'void' ? p.side : (m.status as MarketSide)) : null,
          ...(sold ? { sold } : {}),
          paid: (p.payout ?? 0) + p.got,
          amt: p.paid,
        };
      });
    emit('bout');
    emit('chat');
  }

  /** a trade answered: his row, your coins, your list */
  function took(t: z.infer<typeof pmTraded>, line: string) {
    const m = upsert(t.market, rows.get(t.market.id)?.sh ?? null, t.mine);
    ST.pts = t.balance;
    emit('coins');
    if (m.sh) chatPush(m.sh, { h: 'you', txt: line });
    emit('chat');
    void loadMine();
    void d.refreshPoints?.();
  }

  const key = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

  SEAMS.predict = {
    buy(m, side, coins) {
      const P = m.pm;
      if (!P || busy.has(P.id)) return;
      if (P.currency === 'usdc') return go(`/predict#${P.id}`);
      if (P.state !== 'open')
        return toast(P.state === 'held' ? 'On hold while the clock is stopped' : 'Trading on this one is over');
      busy.add(P.id);
      void (async () => {
        try {
          const q = await call(`/v1/pm/markets/${P.id}/quote?side=${side}&coins=${coins}`, pmQuote);
          if (failed(q)) return toast(q.error);
          const t = await call(`/v1/pm/markets/${P.id}/buy`, pmTraded, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ side, coins, minShares: Math.floor(q.shares * (1 - SLIP) * 1e6) / 1e6, key: key() }),
          });
          if (failed(t)) return toast(t.error);
          took(t, `${side.toUpperCase()} · ${pf(t.trade.coins)} coins on “${m.q}”`);
        } finally {
          busy.delete(P.id);
        }
      })();
    },
    sell(m) {
      const P = m.pm,
        mine = m.mine;
      if (!P || !mine || !mine.shares || busy.has(P.id)) return;
      busy.add(P.id);
      void (async () => {
        try {
          const shares = mine.shares!;
          const q = await call(`/v1/pm/markets/${P.id}/quote?side=${mine.side}&shares=${shares}`, pmQuote);
          if (failed(q)) return toast(q.error);
          const t = await call(`/v1/pm/markets/${P.id}/sell`, pmTraded, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ side: mine.side, shares, minCoins: Math.floor(q.coins * (1 - SLIP)), key: key() }),
          });
          if (failed(t)) return toast(t.error);
          took(t, `Sold ${mine.side.toUpperCase()} · ${pf(t.trade.coins)} coins back on “${m.q}”`);
          toast(`Sold for ${pf(t.trade.coins)} coins`);
        } finally {
          busy.delete(P.id);
        }
      })();
    },
    refresh() {
      void loadOpen();
    },
    usdc(m) {
      if (m.pm) go(`/predict#${m.pm.id}`);
    },
  };

  /* the first read waits a moment: his engine sets up `ST.bets` as it starts, after the adapters connect */
  const first = setTimeout(() => {
    void loadOpen();
    void loadMine();
  }, 1500);
  timer = setInterval(() => {
    void loadOpen();
    for (const id of rooms.keys()) void loadRoom(id);
  }, REFRESH_MS);

  const conn = {
    ready: Promise.resolve(),
    async open(id: string): Promise<boolean> {
      if (!rows.has(id)) await loadOpen();
      const m = rows.get(id);
      if (!m) return false;
      pickMarket(m);
      return true;
    },
    /** a real room's show is on screen: its questions are read, then each `markets` frame updates them */
    attach(id: string, show: () => ChatShow | null) {
      rooms.set(id, show);
      void loadRoom(id);
    },
    detach(id: string) {
      rooms.delete(id);
    },
    /** a `markets` frame from a room's socket: the room's questions, newest first (no holdings in it) */
    take(id: string, data: unknown) {
      const F = frame.safeParse(data);
      const sh = rooms.get(id)?.() ?? null;
      if (!F.success || !sh) return;
      /* one you may hold settled just now: your holdings and coins changed */
      const settled = F.data.markets.some((x) => rows.get(x.id)?.status === 'open' && statusOf(x.state) !== 'open');
      for (const x of F.data.markets) if (x.currency === 'coins') upsert(x, sh);
      emit('chat');
      if (settled) {
        void loadMine();
        void d.refreshPoints?.();
      }
    },
    stop() {
      stopped = true;
      clearTimeout(first);
      if (timer) clearInterval(timer);
      SEAMS.predict = null;
      rooms.clear();
      if (current === conn) current = null;
    },
  };
  current = conn;
  return conn;
}
