// The paper desk (seam 2 of the Callout integration): everyone's everyday paper account, on one Paper engine that runs for
// good. The bout engine's rules, without the 25% guardrail (decided 25 Nov 2026): $10,000 to start, the leverage cap
// (50×, never above the market's own), each trade's liquidation, stops and takes, market orders filled against the live
// book after the latency, no fees. Only the live book is ever traded: rehearsal prices are dropped, so a market whose
// live book is gone goes stale and pauses.
//
// Kept like a room: every change is journalled (desk_ops, hash-chained), the engine's state is saved every few minutes
// (desk_state), and a restart restores the state and replays the journal after it. Each trade is also written to
// paper_trades as it opens and closes (his positions and history), in the order the engine made them.
import { createPaper, type FillRecord, type Op, type Snapshot, type AccountView } from '@earnduel/paper';
import type { Databank } from '../databank/service';
import type { PaperAccount, PaperMeta, PaperMessage, PaperOrderBody, PaperTrade, PaperWhy } from '@earnduel/contract';
import { and, desc, eq, gt, isNotNull, isNull, lte, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { deskOps, deskState, paperTrades } from '../../db/schema';
import { fail } from '../../core/errors';
import { journal, type Journal } from '../engine/journal';
import type { FeedItem, MarketFeed } from '../feeds/phoenix';

const STATE_ID = 'desk';
/** the heartbeat: stops, takes, liquidations and fills that are due */
const TICK_MS = 100;
/** the engine's state is saved this often */
const SAVE_MS = 5 * 60_000;
/** journal entries the saved state holds are kept this long, then pruned */
const KEEP_OPS_MS = 7 * 24 * 3600_000;
/** closed trades shown in the history */
const HISTORY = 200;

type Row = typeof paperTrades.$inferSelect;

export interface DeskDeps {
  db: Db;
  feed: MarketFeed;
  clock: () => number;
  /** the Perps (Phoenix) markets: the ones whose trades earn Edge */
  symbols: string[];
  /** the markets beside them (CoinGecko): paper practice, 1×, no Edge, no duel with Zuby */
  spot?: Pick<Databank, 'watch' | 'market'> | undefined;
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
  /** run the heartbeat and the saves (off in tests, which call `tick` and `save`) */
  timers?: boolean;
  /** a trade opened from a Live room's copy button: the room counts it (the stage's "N COPYING") */
  onCopy?: (room: string, seat: string) => void;
  /** a trade opened from an analyst's call: the call counts it (his "copies", seam 3) */
  onCallCopy?: (callId: string) => void;
  /** a trade opened as a fade of Zuby's forecast (seam 7): Zuby checks it against its own read and starts the duel. The
   *  browser's copy of the forecast (`meta.kr.chg`) is not passed on: only the server's read counts. */
  onFade?: (t: {
    id: string;
    userId: string;
    sym: string;
    side: 'long' | 'short';
    openedAt: number;
    tf: NonNullable<PaperMeta['kr']>['tf'];
  }) => void;
  /** a trade closed (Zuby decides a fade still open) */
  onClosed?: (t: { id: string; pnl: number | null }) => void;
  /** Callout points (seam 4): a trade is scored when it opens and settled when it closes */
  points?: {
    tradeOpened(userId: string, t: PaperTrade): Promise<PaperTrade['eg']>;
    tradeClosed(userId: string, t: PaperTrade): Promise<PaperTrade['eg']>;
    tradeEdges(userId: string, ids: string[]): Promise<Map<string, NonNullable<PaperTrade['eg']>>>;
  };
}

const WHY: Record<string, PaperWhy> = { liquidation: 'liq', stop: 'sl', 'take-profit': 'tp', analyst: 'analyst' };
const r2 = (x: number) => Math.round(x * 100) / 100;

export function createDesk(d: DeskDeps) {
  const E = createPaper({ now: d.clock, ddLock: Infinity });
  let J: Journal | null = null;
  let started = false;
  const unsub: Array<() => void> = [];
  const timers: NodeJS.Timeout[] = [];
  /* each order's meta, from 'placed' to its fill; and each closing order's trade */
  let nextMeta: PaperMeta | null = null;
  const metaOf = new Map<string, PaperMeta>();
  const closingTrade = new Map<string, string>();
  /* the trade each opening order made (read back by `order`) */
  const tradeOfOrder = new Map<string, string>();
  /* the writes to paper_trades, one at a time, in the engine's order */
  let writes: Promise<unknown> = Promise.resolve();
  const write = (f: () => Promise<unknown>) =>
    (writes = writes.then(f).catch((e) => d.log.error({ err: String(e) }, 'desk: a trade was not written')));
  /* who is watching their account (the paper socket), by person */
  const watchers = new Map<string, Set<(m: PaperMessage) => void>>();

  E.on((e) => {
    if (e.type === 'op') {
      J?.push(e.op);
      const op = e.op;
      if (op.op === 'fill' && op.reduce === false && op.trade) {
        const meta = metaOf.get(op.order) ?? { from: null, tag: null, call: null, followExit: false };
        metaOf.delete(op.order);
        tradeOfOrder.set(op.order, op.trade);
        const lev = op.lev ?? 1;
        const row = {
          id: op.trade,
          userId: op.seat,
          sym: op.sym,
          side: op.side === 'buy' ? 'long' : 'short',
          lev,
          margin: r2((op.qty * op.px) / lev),
          qty: op.qty,
          entry: op.px,
          meta,
          openedAt: op.at,
        };
        if (meta.copyOf) d.onCopy?.(meta.copyOf.room, meta.copyOf.seat);
        if (meta.call) d.onCallCopy?.(meta.call);
        const scored = !d.spot?.market(op.sym);
        if (scored && meta.tag === 'fade' && meta.kr)
          d.onFade?.({
            id: op.trade,
            userId: op.seat,
            sym: op.sym,
            side: op.side === 'buy' ? 'long' : 'short',
            openedAt: op.at,
            tf: meta.kr.tf,
          });
        write(async () => {
          await d.db.insert(paperTrades).values(row);
          /* scored on its line, if it has a stop and a take (his `edgeTag`, at the open) */
          if (!scored) return;
          await d.points?.tradeOpened(op.seat, {
            ...view({ ...row, exit: null, pnl: null, why: null, closedAt: null }, null),
            stop: op.stop,
            take: op.tp,
          });
        });
      } else if (op.op === 'fill' && op.reduce === true && op.target) closingTrade.set(op.order, op.target);
    } else if (e.type === 'placed' && nextMeta) {
      metaOf.set(e.order, nextMeta);
      nextMeta = null;
    } else if (e.type === 'fill') {
      const id = closingTrade.get(e.fill.order);
      if (id) {
        closingTrade.delete(e.fill.order);
        void closed(e.seat, id, e.fill);
      }
    }
  });

  /** a trade closed (by hand, a stop, a take, liquidation): its row gets the exit, and its owner is told */
  async function closed(userId: string, id: string, f: FillRecord) {
    await write(() =>
      d.db
        .update(paperTrades)
        .set({ exit: f.px, pnl: r2(f.realized - f.fee), why: WHY[f.why] ?? 'manual', closedAt: f.at })
        .where(eq(paperTrades.id, id)),
    );
    const [row] = await d.db.select().from(paperTrades).where(eq(paperTrades.id, id));
    if (row) d.onClosed?.({ id: row.id, pnl: row.pnl });
    /* its Edge at the exit (his `edgeSettle`), in the same order as the writes */
    if (row && d.points) await write(() => d.points!.tradeClosed(userId, view(row, null)));
    const w = watchers.get(userId);
    if (!w?.size) return;
    const account = await accountOf(userId);
    const told = account.history.find((x) => x.id === id) ?? (row ? view(row, null) : null);
    for (const f of w) f({ t: 'acct', account, ...(told ? { closed: told } : {}) });
  }

  /** a row as the screen shows it, with the engine's live fields for an open trade */
  function view(row: Row, live: AccountView['trades'][number] | null): PaperTrade {
    return {
      id: row.id,
      sym: row.sym,
      side: row.side === 'short' ? 'short' : 'long',
      lev: row.lev,
      margin: live ? live.margin : row.margin,
      qty: live ? live.qty : row.qty,
      entry: row.entry,
      stop: live ? live.stop : null,
      take: live ? live.take : null,
      liq: live ? live.liq : null,
      meta: row.meta as PaperMeta,
      openedAt: row.openedAt,
      exit: row.exit,
      pnl: row.pnl,
      why: (row.why as PaperWhy | null) ?? null,
      closedAt: row.closedAt,
    };
  }

  async function accountOf(userId: string): Promise<PaperAccount> {
    await writes;
    const v = E.accountView(userId);
    const [open, history] = await Promise.all([
      d.db
        .select()
        .from(paperTrades)
        .where(and(eq(paperTrades.userId, userId), isNull(paperTrades.closedAt)))
        .orderBy(desc(paperTrades.openedAt)),
      d.db
        .select()
        .from(paperTrades)
        .where(and(eq(paperTrades.userId, userId), isNotNull(paperTrades.closedAt)))
        .orderBy(desc(paperTrades.closedAt))
        .limit(HISTORY),
    ]);
    const live = new Map((v?.trades ?? []).map((x) => [x.id, x]));
    const eg = d.points
      ? await d.points.tradeEdges(
          userId,
          [...open, ...history].map((r) => r.id),
        )
      : new Map();
    const withEg = (t: PaperTrade): PaperTrade => (d.points ? { ...t, eg: eg.get(t.id) ?? null } : t);
    const start = v?.start ?? E.cfg.startBalance;
    return {
      cash: v ? v.available : start,
      equity: v ? v.equity : start,
      start,
      /* a row whose trade the engine no longer holds is closing right now: it shows once its close is written */
      open: open.filter((r) => live.has(r.id)).map((r) => withEg(view(r, live.get(r.id)!))),
      history: history.map((r) => withEg(view(r, null))),
      at: d.clock(),
    };
  }

  function onFeed(m: FeedItem, source: 'live' | 'rehearsal') {
    if (source !== 'live') return; // the desk never trades on rehearsal prices
    if (m.kind === 'oracle') return E.setOracle(m.sym, m.px, m.t, m.src);
    E.setSource(m.sym, 'live');
    E.ingest(m);
  }

  async function save() {
    if (!J) return;
    await J.flushed();
    const snap: Snapshot = E.snapshot(0);
    const row = { id: STATE_ID, at: d.clock(), opN: snap.opN, hash: J.head, snapshot: snap };
    await d.db.insert(deskState).values(row).onConflictDoUpdate({ target: deskState.id, set: row });
    await d.db.delete(deskOps).where(and(lte(deskOps.n, snap.opN), lt(deskOps.at, d.clock() - KEEP_OPS_MS)));
  }

  return {
    /** restore the desk (saved state, then the journal after it), or open a new one; then listen to the markets */
    async start() {
      if (started) return;
      started = true;
      const [state] = await d.db.select().from(deskState).where(eq(deskState.id, STATE_ID));
      const after = state?.opN ?? 0;
      const ops = await d.db.select().from(deskOps).where(gt(deskOps.n, after)).orderBy(deskOps.n);
      if (state) E.restore(state.snapshot as Snapshot);
      for (const o of ops) E.apply(o.doc as Op);
      const last = ops[ops.length - 1];
      const head = last ? { n: last.n, hash: last.hash } : state ? { n: state.opN, hash: state.hash } : null;
      J = journal(
        { appendOps: async (_id, rows) => void (await d.db.insert(deskOps).values(rows)) },
        STATE_ID,
        head,
        (e) => d.log.error({ err: String(e) }, 'desk: the journal could not be written'),
      );
      if (!state && !ops.length) E.startBout([]); // a new desk: open for good, people join as they come
      for (const sym of d.symbols) unsub.push(d.feed.subscribe(sym, onFeed));
      d.spot?.watch((m) => unsub.push(d.feed.subscribe(m.sym, onFeed)));
      if (d.timers ?? true) {
        timers.push(
          setInterval(() => E.tick(d.clock()), TICK_MS),
          setInterval(() => void save().catch((e) => d.log.error({ err: String(e) }, 'desk: save')), SAVE_MS),
        );
        for (const t of timers) t.unref();
      }
    },
    async stop() {
      for (const f of unsub.splice(0)) f();
      for (const t of timers.splice(0)) clearInterval(t);
      if (started) await save().catch((e) => d.log.error({ err: String(e) }, 'desk: save on stop'));
      await writes;
    },
    /** the heartbeat (tests drive it) */
    tick: (t = d.clock()) => E.tick(t),
    save,

    account: accountOf,

    /** open a trade at the market; answers once it has filled */
    async order(userId: string, b: PaperOrderBody): Promise<{ trade: PaperTrade; account: PaperAccount }> {
      const spot = d.spot?.market(b.sym);
      if (!d.symbols.includes(b.sym) && !spot) fail(404, 'no_market', 'no such market: ' + b.sym);
      if (spot && !spot.open) fail(409, 'market_closed', `${b.sym} takes no new trades any more`);
      E.addSeat(userId, userId);
      nextMeta = b.meta;
      const p = E.order({
        seat: userId,
        sym: b.sym,
        side: b.side === 'long' ? 'buy' : 'sell',
        usd: b.margin * b.lev,
        leverage: b.lev,
        stopPct: b.stopPct ? b.stopPct : null,
        takePct: b.takePct ? b.takePct : null,
        why: 'manual',
      });
      nextMeta = null; // a refusal before 'placed' must not leave it for the next order
      const r = await p;
      /* a market beside Perps whose prices have stopped coming (CoinGecko unreachable, or slow) pauses: said plainly,
         not as a book that went quiet, because there is no book to speak of */
      if (!r.ok && spot && r.code === 'trading_paused')
        fail(409, r.code, `${b.sym} prices are paused for a moment: waiting for the next update. Try again shortly.`);
      if (!r.ok) fail(409, r.code, r.message);
      await J?.flushed();
      const id = tradeOfOrder.get(r.order);
      tradeOfOrder.delete(r.order);
      const account = await accountOf(userId);
      /* a trade can close on its very first heartbeat (a stop right at the fill): then it is in the history */
      const trade = account.open.find((x) => x.id === id) ?? account.history.find((x) => x.id === id);
      if (!trade) fail(500, 'not_recorded', 'The trade filled but was not recorded');
      return { trade, account };
    },

    /** close a trade at the market; answers once it has filled */
    async close(userId: string, id: string, why: 'manual' | 'analyst' = 'manual') {
      const x = E.accountView(userId)?.trades.find((t) => t.id === id);
      if (!x) fail(404, 'no_trade', 'That trade is not open');
      const r = await E.order({ seat: userId, sym: x.sym, side: x.side === 'long' ? 'sell' : 'buy', trade: id, why });
      if (!r.ok) fail(409, r.code, r.message);
      await J?.flushed();
      await writes;
      const [row] = await d.db.select().from(paperTrades).where(eq(paperTrades.id, id));
      if (!row) fail(404, 'no_trade', 'That trade is not open');
      const account = await accountOf(userId);
      return { trade: account.history.find((x) => x.id === id) ?? view(row, null), account };
    },

    /** move a trade's stop and take */
    async brackets(userId: string, id: string, stop: number | null, take: number | null) {
      const x = E.accountView(userId)?.trades.find((t) => t.id === id);
      if (!x) fail(404, 'no_trade', 'That trade is not open');
      const no = E.setBrackets(userId, x.sym, stop, take, id);
      if (no) fail(400, no.code, no.message);
      await J?.flushed();
      return { account: await accountOf(userId) };
    },

    /** back to the start balance with no trades and no history (his "Reset paper account") */
    async reset(userId: string) {
      E.resetSeat(userId);
      await J?.flushed();
      await write(() => d.db.delete(paperTrades).where(eq(paperTrades.userId, userId)));
      return { account: await accountOf(userId) };
    },

    /** the paper socket: told after every change the server makes on its own */
    watch(userId: string, f: (m: PaperMessage) => void): () => void {
      let set = watchers.get(userId);
      if (!set) watchers.set(userId, (set = new Set()));
      set.add(f);
      return () => {
        set.delete(f);
        if (!set.size) watchers.delete(userId);
      };
    },
  };
}
export type Desk = ReturnType<typeof createDesk>;
