// USDC questions on the pm-AMM program: made by the server (an analyst asking for one on their own open call, the
// server's own price questions, or an admin on any open call), traded by people from their own wallets on transactions
// built and checked here, settled by the server from the same record as the coin question beside it, and claimed on chain.
// The chain holds the money and the positions; our tables say which questions there are and what was asked of wallets.
import {
  type CallView,
  type PmChainInfo,
  type PmChainMine,
  type PmChainTx,
  type PmMarket,
  usdcText,
} from '@earnduel/contract';
import { COMMON_PROGRAMS, TxError, checkTx, compileV0, parseTx } from '@earnduel/solana';
import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import type { Db } from '../../db/client';
import { pmChainMarkets, pmChainOrders } from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail, isApiError } from '../../core/errors';
import { ChainError, type ChainMarket, type PmChain, type Side } from './chain';
import { chainPool, chainQuote } from './chain-quote';
import { priceYes } from './curve';
import type { Pmarkets } from './service';
import { askCall, callAnswer, callOdds } from './questions';

export interface UsdcSettings {
  /** USDC base units */
  seed: number;
  betCap: number;
  marketCap: number;
  dailyPerAnalyst: number;
  dailyTotal: number;
  /** trading stops this share of a question's life before its end, and at least this long before */
  closePct: number;
  minBeforeMin: number;
  /** a question needs at least this long to live */
  minLifeMin: number;
  /** the server wallet is low under these (whole units) */
  warnSol: number;
  warnUsdc: number;
}

export interface UsdcDeps {
  db: Db;
  clock: () => number;
  chain: PmChain | null;
  settings: UsdcSettings;
  coins: Pick<Pmarkets, 'openCall' | 'find' | 'twin'>;
  /** an open call as asked about, or null */
  callOf: (id: string) => Promise<{
    userId: string;
    name: string;
    sym: string;
    side: 'long' | 'short';
    tp: number;
    sl: number;
    status: CallView['status'];
    expiresAt: number;
  } | null>;
  isAnalyst: (userId: string) => Promise<boolean>;
  priceOf: (sym: string) => number | null;
  record: (sym: string, from: number, to: number) => Promise<Array<{ t: number; h: number; l: number }>>;
  /** the person's linked wallet */
  walletOf: (userId: string) => Promise<string | null>;
  tell: (userIds: string[], say: { kind: string; title: string; body: string; href: string }) => Promise<void>;
  log: { warn(o: object, msg?: string): void; error(o: object, msg?: string): void };
}

type Row = typeof pmChainMarkets.$inferSelect;
type Order = typeof pmChainOrders.$inferSelect;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** our minutes are kept a week, so a question cannot run longer than we can answer for */
const MAX_LIFE_MS = 6 * DAY;
/** the program wants more than five minutes */
const CHAIN_MIN_MS = 6 * MIN;
const READ_MS = 10_000;
/** the last minute of the record is written when the next starts, and the chain's clock may trail ours */
const SETTLE_GRACE_MS = 90_000;
/** a price question whose coin twin has no price this long after the end settles No */
const PRICE_WAIT_MS = 15 * MIN;
/** a transaction built for a wallet is good about as long as its blockhash */
const TX_LIVES_MS = 60_000;
const HISTORY = 120;
const UNIT = 1_000_000;

const cents = (p: number) => Math.round(p * 1000) / 10;
const dayStart = (t: number) => Math.floor(t / DAY) * DAY;
/** "12.5" to base units; at most six decimals */
export function toUnits(text: string): number {
  const m = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!m) return fail(400, 'bad_amount', 'give an amount with at most six decimals');
  return Number(m[1]) * UNIT + Number((m[2] ?? '').padEnd(6, '0'));
}

export function createUsdc(d: UsdcDeps) {
  const { db, clock, settings: s } = d;
  const chain = () => d.chain ?? fail(404, 'usdc_off', 'USDC questions are not on here');
  /** one thing at a time on the server's own wallet and the daily counts */
  let line: Promise<unknown> = Promise.resolve();
  const inLine = <T>(f: () => Promise<T>) => {
    const next = line.then(f);
    line = next.catch(() => undefined);
    return next;
  };

  const rowOf = async (id: string): Promise<Row> => {
    const [m] = await db.select().from(pmChainMarkets).where(eq(pmChainMarkets.id, id));
    if (!m || m.status === 'failed' || m.status === 'creating') fail(404, 'no_market', 'no such prediction');
    return m!;
  };
  const stateOf = (m: Row, now: number): PmMarket['state'] =>
    m.status !== 'open' ? (m.status as 'yes') : m.decided || now >= m.closesAt ? 'closed' : 'open';

  /** what the chain says now, kept a few seconds; the row remembers the last reading for the lists */
  const kept = new Map<string, { at: number; read: Promise<ChainMarket | null> }>();
  function read(address: string, fresh = false) {
    const now = clock();
    let k = kept.get(address);
    if (!k || fresh || now - k.at >= READ_MS) {
      k = { at: now, read: chain().read(address) };
      kept.set(address, k);
      k.read.catch(() => kept.delete(address));
    }
    return k.read;
  }
  async function refresh(m: Row): Promise<Row> {
    if (!d.chain || m.status !== 'open') return m;
    const now = clock();
    if (m.readAt != null && now - m.readAt < READ_MS) return m;
    const c = await read(m.address).catch((e) => (d.log.warn({ err: String(e), market: m.id }, 'usdc read'), null));
    if (!c) return m;
    const yes = now < c.endsAt ? cents(priceYes(chainPool(c, now))) : m.yes;
    const moved = Math.abs(yes - (m.hist.at(-1)?.[1] ?? -1)) >= 0.5;
    const [r] = await db
      .update(pmChainMarkets)
      .set({
        yes,
        pot: Number(c.pot),
        readAt: now,
        ...(moved ? { hist: [...m.hist, [now, yes] as [number, number]].slice(-HISTORY) } : {}),
      })
      .where(eq(pmChainMarkets.id, m.id))
      .returning();
    return r ?? m;
  }

  async function views(rows: Row[]): Promise<PmMarket[]> {
    if (!rows.length) return [];
    const done = await db
      .select({
        id: pmChainOrders.marketId,
        people: sql<number>`count(distinct ${pmChainOrders.userId})::int`,
        spent: sql<string>`coalesce(sum(${pmChainOrders.amount}) filter (where ${pmChainOrders.action} = 'buy'), 0)`,
      })
      .from(pmChainOrders)
      .where(
        and(
          inArray(
            pmChainOrders.marketId,
            rows.map((r) => r.id),
          ),
          eq(pmChainOrders.status, 'confirmed'),
        ),
      )
      .groupBy(pmChainOrders.marketId);
    const by = new Map(done.map((x) => [x.id, x]));
    const now = clock();
    return rows.map((m) => ({
      id: m.id,
      currency: 'usdc' as const,
      kind: m.kind as PmMarket['kind'],
      question: m.question,
      rule: m.rule,
      room: null,
      heat: null,
      round: null,
      sym: m.sym,
      strike: m.strike,
      a: null,
      b: null,
      state: stateOf(m, now),
      yes: m.status === 'yes' ? 100 : m.status === 'no' ? 0 : m.yes,
      openedAt: m.openedAt,
      closesAt: m.closesAt,
      settlesAt: m.settlesAt,
      heldAt: null,
      /* USDC bought through this site */
      volume: Number(by.get(m.id)?.spent ?? 0) / UNIT,
      traders: by.get(m.id)?.people ?? 0,
      settledPrice: null,
      voidWhy: null,
      twin: m.twin,
      history: m.hist,
      callId: m.callId,
      chain: {
        cluster: m.cluster as 'devnet',
        address: m.address,
        pot: m.pot == null ? null : usdcText(m.pot),
      },
    }));
  }

  /* ---------------- making ---------------- */

  /** today's count of questions made (failed ones cost nothing) */
  async function made(analyst: string | null) {
    const [r] = await db
      .select({
        all: sql<number>`count(*)::int`,
        mine: sql<number>`count(*) filter (where ${pmChainMarkets.openedBy} = ${analyst ?? ''})::int`,
      })
      .from(pmChainMarkets)
      .where(and(gte(pmChainMarkets.openedAt, dayStart(clock())), ne(pmChainMarkets.status, 'failed')));
    return { all: r?.all ?? 0, mine: r?.mine ?? 0 };
  }

  type New = {
    key: string;
    kind: 'call' | 'above';
    question: string;
    rule: string;
    sym: string;
    strike: number | null;
    callId: string | null;
    twin: () => Promise<string | null>;
    openedBy: string | null;
    why: string | null;
    analystId: string | null;
    yes: number;
    closesAt: number;
    settlesAt: number;
  };
  /** make one: the row first (so a crash is found again), then the chain */
  async function create(a: New): Promise<Row> {
    const c = chain();
    const [had] = await db.select().from(pmChainMarkets).where(eq(pmChainMarkets.key, a.key));
    if (had) fail(409, 'has_market', 'There is already a USDC question on this');
    const funds = await c.funds().catch(() => fail(502, 'chain_unavailable', 'Solana could not be reached'));
    if (funds.usdc < s.seed / UNIT || funds.sol < 0.05)
      fail(503, 'house_low', 'The house wallet cannot seed a new question right now');
    const twin = await a.twin();
    if (!twin) fail(409, 'budget_spent', 'No new questions until the weekly budget resets');
    const { twin: _make, yes, ...rest } = a;
    const marketNo = randomInt(1, 2 ** 47);
    const id = newId('pm', 16);
    const now = clock();
    const [row] = await db
      .insert(pmChainMarkets)
      .values({
        ...rest,
        id,
        cluster: c.cluster,
        twin: twin!,
        marketNo,
        address: c.addressOf(marketNo),
        status: 'creating',
        openedAt: now,
        seed: s.seed,
        yes,
        pot: s.seed,
        hist: [[now, yes]],
      })
      .returning();
    return finishCreate(row!);
  }
  async function finishCreate(m: Row): Promise<Row> {
    const c = chain();
    let signature: string | null = null;
    let why: string | null = null;
    try {
      signature = await c.create({
        marketNo: m.marketNo,
        name: nameOn(m),
        /* trading on chain stops at our close, not at the answer: nobody can buy once the answer is near or known */
        endsAt: m.closesAt,
        yesBps: Math.round(m.yes * 100),
        seed: BigInt(m.seed),
      });
    } catch (e) {
      why = String((e as Error).message).slice(0, 300);
    }
    /* sent but not confirmed in time still counts: the chain has the last word */
    if (!signature && !(await c.read(m.address).catch(() => null))) {
      d.log.error({ market: m.id, why }, 'usdc question could not be made');
      await db
        .update(pmChainMarkets)
        .set({ status: 'failed', error: why, key: `${m.key}:failed:${m.id}` })
        .where(eq(pmChainMarkets.id, m.id));
      fail(502, 'chain_failed', 'Solana did not take the new market: try again');
    }
    const [r] = await db
      .update(pmChainMarkets)
      .set({ status: 'open', createTx: signature })
      .where(eq(pmChainMarkets.id, m.id))
      .returning();
    await d.coins.twin(m.twin, m.id);
    return r!;
  }
  /** the market's name on chain: at most 64 bytes */
  const nameOn = (m: Row) => `Callout ${m.sym} ${m.kind === 'call' ? 'call' : 'price'} ${m.id.slice(3, 11)}`;

  /** the window of a question ending at `end`, if it is long enough */
  function window(end: number) {
    const now = clock(),
      life = end - now;
    if (life < Math.max(s.minLifeMin * MIN, CHAIN_MIN_MS)) fail(409, 'too_late', 'Too little time is left on this one');
    if (life > MAX_LIFE_MS) fail(409, 'too_long', 'This one runs too long for a USDC question (6 days at most)');
    const closesAt = end - Math.round(Math.max(s.minBeforeMin * MIN, (life * s.closePct) / 100));
    /* the program trades until its end, so its end is our close; it wants at least five minutes */
    if (closesAt - now < CHAIN_MIN_MS) fail(409, 'too_late', 'Too little time is left on this one');
    return closesAt;
  }

  /** "Make it a market": the analyst on their own open call, or an admin on any (with the reason, audited) */
  function openCall(callId: string, by: { userId: string } | { admin: string; why: string }) {
    return inLine(async () => {
      chain();
      const call = await d.callOf(callId);
      if (!call) return fail(404, 'no_call', 'No such call');
      if (call.status !== 'open') fail(409, 'call_settled', 'This call has settled');
      if ('userId' in by) {
        if (call.userId !== by.userId) fail(403, 'not_yours', 'Only the analyst can make their call a market');
        if (!(await d.isAnalyst(by.userId))) fail(403, 'not_analyst', 'Only analysts can make a market');
      }
      const today = await made('userId' in by ? by.userId : null);
      if (today.all >= s.dailyTotal) fail(429, 'daily_limit', 'Today’s USDC questions are all made');
      if ('userId' in by && today.mine >= s.dailyPerAnalyst)
        fail(429, 'daily_limit', `At most ${s.dailyPerAnalyst} a day`);
      const closesAt = window(call.expiresAt);
      const price = d.priceOf(call.sym);
      if (price == null) fail(409, 'no_price', 'This market has no price right now');
      const levels = { side: call.side, tp: call.tp, sl: call.sl };
      if (callAnswer([{ t: clock(), h: price!, l: price! }], levels, clock(), call.expiresAt))
        fail(409, 'call_settled', 'The price is already past a level');
      const p0 = callOdds(levels, price!);
      const words = askCall(call.name, call.sym, levels, call.expiresAt);
      const m = await create({
        key: 'call:' + callId,
        kind: 'call',
        ...words,
        sym: call.sym,
        strike: null,
        callId,
        twin: () => d.coins.openCall({ callId, sym: call.sym, ...words, p0, closesAt, settlesAt: call.expiresAt }),
        openedBy: 'userId' in by ? by.userId : by.admin,
        why: 'why' in by ? by.why : null,
        analystId: call.userId,
        yes: cents(p0),
        closesAt,
        settlesAt: call.expiresAt,
      });
      return (await views([m]))[0]!;
    });
  }

  /** the server's own: a USDC question beside each price question it opens, while today's count allows */
  function openPrice(coinId: string) {
    if (!d.chain) return Promise.resolve(false);
    return inLine(async () => {
      const q = await d.coins.find(coinId);
      if (!q || q.kind !== 'above' || q.twin || q.state !== 'open') return false;
      if ((await made(null)).all >= s.dailyTotal) return false;
      const life = q.settlesAt - clock();
      if (life < Math.max(s.minLifeMin * MIN, CHAIN_MIN_MS) || life > MAX_LIFE_MS) return false;
      let closesAt: number;
      try {
        closesAt = Math.min(q.closesAt, window(q.settlesAt));
      } catch {
        return false;
      }
      if (closesAt - clock() < CHAIN_MIN_MS) return false;
      await create({
        key: 'price:' + coinId,
        kind: 'above',
        question: q.question,
        rule: q.rule,
        sym: q.sym!,
        strike: q.strike,
        callId: null,
        twin: async () => coinId,
        openedBy: null,
        why: null,
        analystId: null,
        yes: Math.min(99, Math.max(1, q.yes)),
        closesAt,
        settlesAt: q.settlesAt,
      });
      return true;
    });
  }

  /* ---------------- trading ---------------- */

  const walletOf = async (userId: string) =>
    (await d.walletOf(userId)) ?? fail(409, 'no_wallet', 'Connect a wallet first');

  /** the unsigned transaction for one action, checked as the browser will check it, and remembered */
  async function build(
    userId: string,
    id: string,
    a: { action: 'buy' | 'sell' | 'claim'; side?: Side | undefined; amount?: string | undefined; slippagePct: number },
  ): Promise<PmChainTx> {
    const c = chain();
    const m = await rowOf(id);
    const wallet = await walletOf(userId);
    if (a.action !== 'claim') {
      if (m.analystId === userId) fail(409, 'own_call', 'You cannot trade a question about your own call');
      if (stateOf(m, clock()) !== 'open') fail(409, 'closed', 'This prediction has closed');
      if (!a.side || !a.amount) fail(400, 'bad_amount', 'give a side and an amount');
    }
    const now = clock();
    const chainNow = await read(m.address, true).catch(() =>
      fail(502, 'chain_unavailable', 'Solana could not be reached'),
    );
    if (!chainNow) fail(502, 'chain_unavailable', 'The market could not be read');
    const held = await c
      .holdings(m.address, wallet)
      .catch(() => fail(502, 'chain_unavailable', 'Solana could not be reached'));
    let amount: number,
      minOut: number,
      quote: PmChainTx['quote'] = null,
      instructions;
    if (a.action === 'claim') {
      if (!chainNow!.resolved) fail(409, 'not_resolved', 'This one has not been settled on chain yet');
      const winning = held[chainNow!.winner!];
      if (winning <= 0n) fail(409, 'nothing_to_claim', 'There is nothing to claim here');
      amount = Number(winning);
      minOut = amount;
      instructions = await c.claim({ owner: wallet, market: m.address });
    } else {
      amount = toUnits(a.amount!);
      if (amount <= 0) fail(400, 'bad_amount', 'give an amount above zero');
      if (a.action === 'buy') {
        if (amount < UNIT) fail(400, 'too_small', 'The least is 1 USDC');
        if (amount > s.betCap) fail(409, 'bet_cap', `At most ${usdcText(s.betCap)} USDC a bet`);
        if (Number(chainNow!.pot) + amount > s.marketCap)
          fail(409, 'market_cap', `This market is at its limit of ${usdcText(s.marketCap)} USDC`);
      } else if (BigInt(amount) > held[a.side!]) {
        fail(409, 'nothing_to_sell', `You hold ${usdcText(Number(held[a.side!]))} shares`);
      }
      const q = chainQuote(chainNow!, a.side!, a.action, BigInt(amount), now);
      if (q.out <= 0n) fail(409, 'too_small', 'That is too little to trade');
      minOut = Math.floor((Number(q.out) * (100 - a.slippagePct)) / 100);
      quote = {
        in: usdcText(amount),
        out: usdcText(Number(q.out)),
        minOut: usdcText(minOut),
        yes: cents(q.yes),
        after: cents(q.after),
      };
      instructions = await c.swap({
        owner: wallet,
        market: m.address,
        side: a.side!,
        action: a.action,
        amount: BigInt(amount),
        minOut: BigInt(minOut),
      });
    }
    const programs = [...COMMON_PROGRAMS, c.program];
    let bytes: Uint8Array;
    try {
      bytes = compileV0({ payer: wallet, blockhash: await c.blockhash(), instructions, allowed: programs });
    } catch (e) {
      d.log.error({ err: String(e), market: id }, 'usdc transaction refused');
      return fail(502, 'unsafe_tx', e instanceof TxError ? e.message : 'the transaction could not be built');
    }
    const maxTokenOut = a.action === 'buy' ? BigInt(amount) : 0n;
    const { problems } = checkTx(bytes, { wallet, programs, usdcMint: c.mint, maxTokenOut });
    if (problems.length) {
      d.log.error({ problems, market: id }, 'usdc transaction failed the checks');
      fail(502, 'unsafe_tx', problems[0]!);
    }
    const order = newId('pmo', 16);
    const transaction = Buffer.from(bytes).toString('base64');
    await db.insert(pmChainOrders).values({
      id: order,
      userId,
      marketId: id,
      wallet,
      action: a.action,
      side: a.side ?? null,
      amount,
      minOut,
      tx: transaction,
      status: 'built',
      createdAt: now,
    });
    return {
      order,
      transaction,
      wallet,
      cluster: c.cluster,
      programs,
      maxTokenOut: maxTokenOut.toString(),
      expiresAt: now + TX_LIVES_MS,
      quote,
    };
  }

  /** the signed transaction must be the one we built: the same payer, and the program's instruction untouched */
  function sameAs(order: Order, signed: Uint8Array) {
    const c = chain();
    const built = parseTx(Uint8Array.from(Buffer.from(order.tx, 'base64')));
    let got;
    try {
      got = parseTx(signed);
    } catch {
      return fail(400, 'bad_tx', 'that is not a transaction');
    }
    if (got.signatures[0]?.every((b) => b === 0)) fail(400, 'bad_tx', 'it is not signed');
    const programs = [...COMMON_PROGRAMS, c.program];
    /* a wallet may add its own priority fee; everything else is held to the rules the unsigned one passed */
    const blank = Uint8Array.from(signed);
    blank.fill(0, 1, 1 + 64 * got.signatures.length);
    const { problems } = checkTx(blank, {
      wallet: order.wallet,
      programs,
      usdcMint: c.mint,
      maxTokenOut: order.action === 'buy' ? BigInt(order.amount) : 0n,
    });
    if (problems.length) fail(400, 'bad_tx', `the signed transaction was changed: ${problems[0]}`);
    const ours = (t: typeof got) =>
      t.instructions
        .filter((i) => i.programId === c.program)
        .map((i) => Buffer.from(i.data).toString('hex') + '|' + i.accounts.map((x) => x.pubkey).join(','));
    if (JSON.stringify(ours(got)) !== JSON.stringify(ours(built)))
      fail(400, 'bad_tx', 'the signed transaction is not the one that was built');
  }

  async function submit(userId: string, orderId: string, signedBase64: string) {
    const c = chain();
    const [o] = await db.select().from(pmChainOrders).where(eq(pmChainOrders.id, orderId));
    if (!o || o.userId !== userId) return fail(404, 'no_order', 'no such order');
    if (o.status === 'confirmed') return { order: o.id, status: 'confirmed' as const, signature: o.signature };
    if (o.status !== 'built') fail(409, 'sent', 'That order was already sent: build a new one');
    const m = await rowOf(o.marketId);
    if (o.action !== 'claim' && stateOf(m, clock()) !== 'open') fail(409, 'closed', 'This prediction has closed');
    const raw = Uint8Array.from(Buffer.from(signedBase64, 'base64'));
    sameAs(o, raw);
    const claimed = await db
      .update(pmChainOrders)
      .set({ status: 'sending' })
      .where(and(eq(pmChainOrders.id, o.id), eq(pmChainOrders.status, 'built')))
      .returning({ id: pmChainOrders.id });
    if (!claimed.length) fail(409, 'sent', 'That order was already sent');
    try {
      const signature = await c.send(raw);
      await db.update(pmChainOrders).set({ status: 'confirmed', signature }).where(eq(pmChainOrders.id, o.id));
      kept.delete(m.address);
      await db.update(pmChainMarkets).set({ readAt: null }).where(eq(pmChainMarkets.id, m.id));
      return { order: o.id, status: 'confirmed' as const, signature };
    } catch (e) {
      const why = String((e as Error).message);
      await db
        .update(pmChainOrders)
        .set({ status: 'failed', error: why.slice(0, 300) })
        .where(eq(pmChainOrders.id, o.id));
      d.log.warn({ err: why, order: o.id }, 'usdc order not taken');
      if (/SlippageExceeded|0x1777|"Custom":6007/.test(why)) fail(409, 'price_moved', 'The price moved: look again');
      if (/insufficient|0x1\b|"Custom":1\b/i.test(why))
        fail(409, 'not_enough', 'Your wallet does not have enough USDC or SOL for this');
      return fail(502, 'chain_failed', 'Solana did not take it. Check your wallet before trying again.');
    }
  }

  /** what a wallet holds on a question, read from the chain */
  async function holding(m: Row, wallet: string): Promise<PmChainMine> {
    const c = chain();
    const [held, now] = await Promise.all([c.holdings(m.address, wallet), read(m.address)]);
    const winner = now?.resolved ? now.winner : null;
    const sell = (side: Side) =>
      held[side] > 0n && now && stateOf(m, clock()) === 'open'
        ? usdcText(Number(chainQuote(now, side, 'sell', held[side], clock()).out))
        : null;
    return {
      market: m.id,
      wallet,
      yes: usdcText(Number(held.yes)),
      no: usdcText(Number(held.no)),
      yesValue: sell('yes'),
      noValue: sell('no'),
      claimable: winner && held[winner] > 0n ? usdcText(Number(held[winner])) : null,
    };
  }

  /** the questions this person has traded here */
  const tradedBy = async (userId: string) => {
    const ids = await db
      .selectDistinct({ id: pmChainOrders.marketId })
      .from(pmChainOrders)
      .where(and(eq(pmChainOrders.userId, userId), eq(pmChainOrders.status, 'confirmed')));
    return ids.length
      ? db
          .select()
          .from(pmChainMarkets)
          .where(
            inArray(
              pmChainMarkets.id,
              ids.map((x) => x.id),
            ),
          )
          .orderBy(desc(pmChainMarkets.openedAt))
          .limit(25)
      : [];
  };

  /* ---------------- settling ---------------- */

  /** the answer for an ended question, or null to wait */
  async function answerOf(m: Row, now: number): Promise<'yes' | 'no' | null> {
    if (m.decided) return m.decided as 'yes';
    if (m.kind === 'call') {
      const c = await d.callOf(m.callId!);
      return (c && callAnswer(await d.record(m.sym, m.openedAt, m.settlesAt), c, m.openedAt, m.settlesAt)) || 'no';
    }
    const twin = await d.coins.find(m.twin);
    if (twin?.state === 'yes' || twin?.state === 'no') return twin.state;
    /* no price then (the coin question was called off), or none for too long: No */
    return twin?.state === 'void' || now > m.settlesAt + PRICE_WAIT_MS ? 'no' : null;
  }

  async function settle(m: Row) {
    const c = chain();
    const now = clock();
    const on = await c.read(m.address);
    if (!on) throw new ChainError('the market cannot be read');
    let winner = on.winner;
    let signature: string | null = null;
    if (!on.resolved) {
      const answer = await answerOf(m, now);
      if (!answer) return;
      signature = await c.resolve(m.address, answer);
      winner = answer;
    }
    const won = await db
      .update(pmChainMarkets)
      .set({ status: winner!, resolvedAt: now, resolveTx: signature, error: null, yes: winner === 'yes' ? 100 : 0 })
      .where(and(eq(pmChainMarkets.id, m.id), eq(pmChainMarkets.status, 'open')))
      .returning({ id: pmChainMarkets.id });
    kept.delete(m.address);
    if (!won.length) return;
    const people = await db
      .selectDistinct({ u: pmChainOrders.userId })
      .from(pmChainOrders)
      .where(and(eq(pmChainOrders.marketId, m.id), eq(pmChainOrders.status, 'confirmed')));
    if (people.length)
      await d
        .tell(
          people.map((p) => p.u),
          {
            kind: 'prediction',
            title: `USDC prediction settled ${winner!.toUpperCase()}`,
            body: `“${m.question}” If you hold ${winner!.toUpperCase()} shares, claim them from your wallet.`,
            href: '/predict',
          },
        )
        .catch((e) => d.log.warn({ err: String(e), market: m.id }, 'usdc notice'));
  }

  /** every few seconds: finish what a restart left, watch the calls, resolve what ended and take the seed back */
  async function sweep() {
    if (!d.chain) return;
    const now = clock();
    const rows = await db
      .select()
      .from(pmChainMarkets)
      .where(
        or(
          inArray(pmChainMarkets.status, ['creating', 'open']),
          and(
            inArray(pmChainMarkets.status, ['yes', 'no']),
            isNull(pmChainMarkets.recoveredAt),
            lt(pmChainMarkets.tries, 5),
          ),
        ),
      );
    for (const m of rows) {
      try {
        if (m.status === 'creating') {
          if (now - m.openedAt < 3 * MIN) continue;
          const there = await d.chain.read(m.address);
          if (there) {
            await db.update(pmChainMarkets).set({ status: 'open' }).where(eq(pmChainMarkets.id, m.id));
            await d.coins.twin(m.twin, m.id);
          } else
            await db
              .update(pmChainMarkets)
              .set({ status: 'failed', error: 'never reached the chain', key: `${m.key}:failed:${m.id}` })
              .where(eq(pmChainMarkets.id, m.id));
        } else if (m.status === 'open') {
          if (m.kind === 'call' && !m.decided) {
            const c = await d.callOf(m.callId!);
            const hit = c && callAnswer(await d.record(m.sym, m.openedAt, m.settlesAt), c, m.openedAt, m.settlesAt);
            if (hit) {
              await db.update(pmChainMarkets).set({ decided: hit }).where(eq(pmChainMarkets.id, m.id));
              m.decided = hit;
            }
          }
          if (now >= m.settlesAt + SETTLE_GRACE_MS) await settle(m);
          else await refresh(m);
        } else {
          await d.chain.recover(m.address);
          await db.update(pmChainMarkets).set({ recoveredAt: now }).where(eq(pmChainMarkets.id, m.id));
        }
      } catch (e) {
        const why = String((e as Error).message).slice(0, 300);
        d.log.error({ err: why, market: m.id }, 'usdc question');
        await db
          .update(pmChainMarkets)
          .set({ error: why, ...(m.status === 'open' || m.status === 'creating' ? {} : { tries: m.tries + 1 }) })
          .where(eq(pmChainMarkets.id, m.id));
      }
    }
  }

  return {
    openCall,
    openPrice,
    build,
    submit,
    sweep,
    info(): PmChainInfo {
      return d.chain
        ? {
            on: true,
            cluster: d.chain.cluster,
            program: d.chain.program,
            mint: d.chain.mint,
            betCap: usdcText(s.betCap),
            marketCap: usdcText(s.marketCap),
          }
        : { on: false, cluster: null, program: null, mint: null, betCap: null, marketCap: null };
    },
    /** the USDC rows of the Predictions list */
    async list(f: { sym?: string | undefined } = {}): Promise<PmMarket[]> {
      if (!d.chain) return [];
      const rows = await db
        .select()
        .from(pmChainMarkets)
        .where(
          and(
            eq(pmChainMarkets.cluster, d.chain.cluster),
            or(
              eq(pmChainMarkets.status, 'open'),
              and(inArray(pmChainMarkets.status, ['yes', 'no']), gt(pmChainMarkets.resolvedAt, clock() - DAY)),
            ),
            f.sym ? eq(pmChainMarkets.sym, f.sym) : undefined,
          ),
        )
        .orderBy(desc(pmChainMarkets.openedAt))
        .limit(30);
      return views(rows);
    },
    /** one question, or null when the id is not a USDC one */
    async get(id: string): Promise<PmMarket | null> {
      if (!d.chain) return null;
      const [m] = await db.select().from(pmChainMarkets).where(eq(pmChainMarkets.id, id));
      if (!m || m.status === 'failed' || m.status === 'creating') return null;
      return (await views([await refresh(m)]))[0]!;
    },
    async mineOn(userId: string, id: string): Promise<PmChainMine> {
      const m = await rowOf(id);
      return holding(m, await walletOf(userId)).catch((e) => {
        if (isApiError(e)) throw e;
        return fail(502, 'chain_unavailable', 'Solana could not be reached');
      });
    },
    async mine(userId: string) {
      if (!d.chain) return { items: [] };
      const wallet = await d.walletOf(userId);
      if (!wallet) return { items: [] };
      const rows = await tradedBy(userId);
      const all = await views(rows);
      const items = await Promise.all(
        rows.map(async (m, i) => ({ market: all[i]!, mine: await holding(m, wallet).catch(() => null) })),
      );
      return { items };
    },
    /** what a wallet still has here (shown when it is unlinked) */
    async holdings(wallet: string) {
      let positions = 0,
        claimable = 0n;
      if (!d.chain) return { positions, claimableUsd: 0 };
      const ids = await db
        .selectDistinct({ id: pmChainOrders.marketId })
        .from(pmChainOrders)
        .where(and(eq(pmChainOrders.wallet, wallet), eq(pmChainOrders.status, 'confirmed')));
      if (!ids.length) return { positions, claimableUsd: 0 };
      const rows = await db
        .select()
        .from(pmChainMarkets)
        .where(
          inArray(
            pmChainMarkets.id,
            ids.map((x) => x.id),
          ),
        )
        .limit(50);
      for (const m of rows) {
        const [held, now] = await Promise.all([d.chain.holdings(m.address, wallet), read(m.address)]);
        if (now?.resolved) claimable += held[now.winner!];
        else if (held.yes > 0n || held.no > 0n) positions++;
      }
      return { positions, claimableUsd: Number(claimable) / UNIT };
    },
    /** the server wallet, for the operator's vitals */
    async house() {
      if (!d.chain) return null;
      const f = await d.chain.funds().catch(() => null);
      const open = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(pmChainMarkets)
        .where(eq(pmChainMarkets.status, 'open'));
      const stuck = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(pmChainMarkets)
        .where(
          or(
            and(eq(pmChainMarkets.status, 'open'), lt(pmChainMarkets.settlesAt, clock() - 30 * MIN)),
            and(
              inArray(pmChainMarkets.status, ['yes', 'no']),
              isNull(pmChainMarkets.recoveredAt),
              gte(pmChainMarkets.tries, 5),
            ),
          ),
        );
      return {
        cluster: d.chain.cluster,
        address: d.chain.server,
        sol: f?.sol ?? null,
        usdc: f?.usdc ?? null,
        low: [
          ...(f && f.sol < s.warnSol ? [`SOL under ${s.warnSol}`] : []),
          ...(f && f.usdc < s.warnUsdc ? [`USDC under ${s.warnUsdc}`] : []),
          ...(f ? [] : ['the wallet cannot be read']),
        ],
        open: open[0]?.n ?? 0,
        stuck: stuck[0]?.n ?? 0,
      };
    },
  };
}
export type Usdc = ReturnType<typeof createUsdc>;
