// Analysts' calls on the server (seam 3 of the Callout integration; decided 26 Nov 2026). Only a person an admin gave the
// analyst badge posts a call, from their own open paper trade, with their thesis (the words they typed, or the browser
// heard and they corrected) and an optional voice clip. Every rule his browser ran (core/calls.ts `settleCalls`,
// core/edge.ts `callEdge`, core/coins.ts `callPay` and the back / fade pools) runs here instead:
// - the call settles on the live price: the take (checked first), the stop, the analyst closing it, or 40 candles of its
//   timeframe (his `genPast` rule), at the price then;
// - its Edge is fixed on its line (the trade's own when it had a stop and a take, else from the price at posting) and it
//   takes one of the day's three scored slots shared with trades;
// - the analyst's stake pays `stake + stake × Edge ÷ start`, the pools split the whole pot at f = (Edge + start) ÷ 100,
//   3% of any profit burned, each paid exactly once (a restart finishes what was not paid);
// - followers' copies that close with the analyst are closed through the paper desk.
import { createHash, randomBytes } from 'node:crypto';
import {
  CALLS,
  type AnalystRecord,
  type CallComment,
  type CallAnalyst,
  type CallStatus,
  type CallView,
  type ChartTf,
} from '@earnduel/contract';
import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import {
  blocks,
  callClips,
  callComments,
  callListens,
  callPoolBets,
  calls,
  follows,
  paperTrades,
  profiles,
  userBadges,
  users,
} from '../../db/schema';
import { fail } from '../../core/errors';
import type { Desk } from '../desk/service';
import type { Prices } from '../feeds/prices';
import type { Points } from '../points/service';
import { edgeLine, tfVol, type EdgeLine } from '../points/rules';

type Row = typeof calls.$inferSelect;

const MIN = 60_000;
/** a candle's length on each of his timeframes */
export const TF_MS: Record<ChartTf, number> = {
  '1m': MIN,
  '5m': 5 * MIN,
  '15m': 15 * MIN,
  '30m': 30 * MIN,
  '1H': 60 * MIN,
  '4H': 240 * MIN,
  '1D': 1440 * MIN,
};
/** settled calls listed with the open ones */
const SETTLED_SHOWN = 60;
/** an uploaded clip not attached to a call within this long is dropped */
const CLIP_KEEP_MS = 60 * MIN;
const SWEEP_MS = 60_000;
/** the comments listed under a call (the latest) */
const COMMENTS_SHOWN = 200;
/** a link in a comment (refused: the same rule as everywhere people write) */
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|app|gg|me|co|ly)\b)/i;
/** one comment a person every this long */
const COMMENT_GAP_MS = 2_000;

import type { Transcriber } from './transcribe';

export interface CallsDeps {
  db: Db;
  clock: () => number;
  prices: Prices;
  desk: Desk;
  points: Points;
  /** where this server is reached (pictures and clips are served from here) */
  baseUrl: string;
  tell: (userIds: string[], say: { kind: string; title: string; body: string; href: string }) => Promise<void>;
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
  timers?: boolean;
  /** speech to text for a clip (modules/calls/transcribe.ts); null: not set up */
  transcriber?: Transcriber | null;
  /** a call was posted or settled (the alerts check their `callClose` and `lean` rules) */
  onChange?: (c: { id: string; sym: string; side: string; status: string; name: string }) => void;
  /** seam 7: whether Zuby's forecast at a call's entry pointed the way it went (his "Vs Zuby"); null: too little history */
  rightAt?: (sym: string, tf: ChartTf, t0: number, move: number) => Promise<boolean | null>;
}

const dirOf = (side: string) => (side === 'long' ? 1 : -1);
const ipHash = (ip: string | null) =>
  ip
    ? createHash('sha256')
        .update('call-ip|' + ip)
        .digest('hex')
        .slice(0, 24)
    : null;
/** where a call starts on its line, 0 to 100, never under 5 (his `callStart`: a payout is never divided by almost nothing) */
const startOf = (L: EdgeLine) => Math.max(5, edgeLine(L, L.entry));
/** his settled Edge (`callEdge`): the take's for a target, the stop's for a stop, else at the exit price */
const edgeOfExit = (L: EdgeLine, exit: number) => Math.round(edgeLine(L, exit) - edgeLine(L, L.entry));
/** the first bytes of the browsers' recording formats */
function looksLikeAudio(type: string, b: Buffer) {
  if (type === 'audio/webm') return b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3;
  if (type === 'audio/ogg') return b.subarray(0, 4).toString('latin1') === 'OggS';
  return b.subarray(4, 8).toString('latin1') === 'ftyp';
}

export function createCalls(d: CallsDeps) {
  const { db, clock } = d;
  const base = d.baseUrl.replace(/\/$/, '');
  const timers: NodeJS.Timeout[] = [];
  let off: (() => void) | null = null;
  /* the open calls, by market: the price batches settle them without a query */
  const open = new Map<string, Map<string, Row>>();
  /* settling is one at a time, so a batch and a close never settle the same call twice in this process */
  let chain: Promise<unknown> = Promise.resolve();
  const queue = <T>(f: () => Promise<T>) => {
    const next = chain.then(f);
    chain = next.catch(() => {});
    return next;
  };

  const priceOf = (sym: string) => d.prices.list().find((m) => m.sym === sym)?.price ?? null;
  const keep = (r: Row) => {
    let m = open.get(r.sym);
    if (!m) open.set(r.sym, (m = new Map()));
    m.set(r.id, r);
  };
  const drop = (r: Row) => open.get(r.sym)?.delete(r.id);

  async function isAnalyst(userId: string) {
    const [b] = await db
      .select({ b: userBadges.badge })
      .from(userBadges)
      .where(and(eq(userBadges.userId, userId), eq(userBadges.badge, 'analyst')));
    return !!b;
  }
  async function mustBeAnalyst(userId: string) {
    if (!(await isAnalyst(userId))) fail(403, 'not_analyst', 'Only analysts post calls');
  }

  /** the people behind these calls, as everyone sees them */
  async function analysts(userIds: string[]): Promise<Map<string, CallAnalyst>> {
    const out = new Map<string, CallAnalyst>();
    const ids = [...new Set(userIds)];
    if (!ids.length) return out;
    const rows = await db
      .select({
        id: users.id,
        image: users.image,
        handle: profiles.handle,
        name: profiles.displayName,
        followers: sql<number>`(select count(*)::int from ${follows} where ${follows.followee} = ${users.id})`,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(inArray(users.id, ids));
    for (const r of rows)
      out.set(r.id, {
        handle: r.handle ?? 'analyst',
        name: r.name ?? r.handle ?? 'Analyst',
        /* only a picture served from here (a Google one is not on the page's allow-list) */
        photo: r.image && r.image.startsWith(base + '/v1/avatars/') ? r.image : null,
        followers: r.followers ?? 0,
      });
    return out;
  }

  async function views(rows: Row[], viewer: string | null): Promise<CallView[]> {
    if (!rows.length) return [];
    const who = await analysts(rows.map((r) => r.userId));
    const ids = rows.map((r) => r.id);
    const mine = viewer
      ? await db
          .select()
          .from(callPoolBets)
          .where(and(eq(callPoolBets.userId, viewer), inArray(callPoolBets.callId, ids)))
      : [];
    const clips = await db.select({ callId: callClips.callId }).from(callClips).where(inArray(callClips.callId, ids));
    const hasClip = new Set(clips.map((c) => c.callId));
    return rows.map((r) => {
      const bet = mine.find((b) => b.callId === r.id);
      return {
        id: r.id,
        by: who.get(r.userId) ?? { handle: 'analyst', name: 'Analyst', photo: null, followers: 0 },
        sym: r.sym,
        side: r.side === 'short' ? 'short' : 'long',
        tf: r.tf as ChartTf,
        entry: r.entry,
        tp: r.tp,
        sl: r.sl,
        line: r.line,
        t0: r.t0,
        text: r.text,
        audio: hasClip.has(r.id) ? `${base}/v1/calls/${r.id}/clip` : null,
        dur: r.dur,
        status: r.status as CallStatus,
        result: r.result,
        closedAt: r.closedAt,
        expiresAt: r.expiresAt,
        listens: r.listens,
        copies: r.copies,
        edge: r.edge,
        krRight: r.status === 'open' ? null : (r.krRight ?? null),
        pool: {
          back: r.back,
          fade: r.fade,
          mine: bet ? { side: bet.side === 'fade' ? 'fade' : 'back', amt: bet.amt, paid: bet.paid } : null,
        },
        stake: viewer === r.userId ? { amt: r.stake, paid: r.stakePaid } : null,
        mine: viewer === r.userId,
        trade: viewer === r.userId ? r.tradeId : null,
      };
    });
  }
  async function row(id: string): Promise<Row> {
    const [r] = await db.select().from(calls).where(eq(calls.id, id));
    if (!r) fail(404, 'no_call', 'No such call');
    return r!;
  }
  const one = async (id: string, viewer: string | null) => (await views([await row(id)], viewer))[0]!;

  /* ---------------- settling ---------------- */

  /** where an open call stands at price `px`, or null while it runs on (his `settleCalls`, then the 40-candle expiry) */
  function verdict(r: Row, px: number, now: number): { status: CallStatus; exit: number; result: number } | null {
    const dir = dirOf(r.side);
    if (dir > 0 ? px >= r.tp : px <= r.tp)
      return { status: 'target', exit: r.tp, result: Math.abs(r.tp / r.entry - 1) * 100 };
    if (dir > 0 ? px <= r.sl : px >= r.sl)
      return { status: 'stopped', exit: r.sl, result: -Math.abs(r.sl / r.entry - 1) * 100 };
    if (now >= r.expiresAt) return { status: 'expired', exit: px, result: (px / r.entry - 1) * 100 * dir };
    return null;
  }

  /** Settle one call (once: the row is claimed while it is still open), then pay it. */
  function settle(r: Row, v: { status: CallStatus; exit: number; result: number }) {
    return queue(async () => {
      const at = clock();
      const L = r.line;
      const edge = edgeOfExit(L, v.exit);
      const [won] = await db
        .update(calls)
        .set({ status: v.status, exit: v.exit, result: Math.round(v.result * 100) / 100, edge, closedAt: at })
        .where(and(eq(calls.id, r.id), eq(calls.status, 'open')))
        .returning();
      drop(r);
      if (!won) return null;
      /* his "Vs Zuby": the forecast from the candle it was posted in, against the way the price went */
      const kr = d.rightAt
        ? await d.rightAt(won.sym, won.tf as ChartTf, won.t0, v.exit / won.entry - 1).catch(() => null)
        : null;
      if (kr != null) {
        await db.update(calls).set({ krRight: kr }).where(eq(calls.id, won.id));
        won.krRight = kr;
      }
      await pay(won);
      return won;
    });
  }

  /** Pay what a settled call owes, each move once (the ledger's refs), then mark it paid. */
  async function pay(r: Row) {
    const L = r.line;
    const start = startOf(L);
    const e = r.edge ?? 0;
    const what =
      r.status === 'target'
        ? 'Target hit'
        : r.status === 'stopped'
          ? 'Stopped'
          : r.status === 'expired'
            ? 'Expired'
            : 'Closed early';
    /* the analyst's Edge and season points (his `edgeSettle` for a call) */
    await d.points.callSettled(r.userId, r.id, { exit: r.exit ?? r.entry, sub: what, at: r.closedAt ?? clock() });
    /* the analyst's own stake (his `callPay`): stake + stake × Edge ÷ start, never below zero, 3% of the profit the fee
       (half Treasury, half Burned). The stake sits in the call's account; Play pays a gain or takes a loss */
    const game = 'call:' + r.id;
    if (r.stake > 0 && r.stakePaid == null) {
      const payout = Math.max(0, r.stake + (r.stake * e) / start);
      const profit = payout - r.stake;
      const fee = profit > 0 ? Math.round(profit * 0.03) : 0;
      const paid = Math.round(payout - fee);
      if (paid)
        await d.points.coinMove(r.userId, paid, 'stake', `Your ${r.sym} call settled`, 'cback:' + r.id, { game, fee });
      await db.update(calls).set({ stakePaid: paid }).where(eq(calls.id, r.id));
    }
    /* the pool: backers share f of the whole pot, faders 1 − f, in proportion to their coins; 3% of any profit the fee.
       The pot's seed is the house's: Play covers it when the winners are paid */
    const f = Math.min(1, Math.max(0, (e + start) / 100));
    const pot = r.back + r.fade;
    const bets = await db
      .select()
      .from(callPoolBets)
      .where(and(eq(callPoolBets.callId, r.id), isNull(callPoolBets.paid)));
    const name = (await analysts([r.userId])).get(r.userId)?.name ?? 'Analyst';
    for (const b of bets) {
      const side = b.side === 'fade' ? r.fade : r.back;
      const gross = side > 0 ? Math.round((pot * (b.side === 'fade' ? 1 - f : f) * b.amt) / side) : 0;
      const profit = gross - b.amt;
      const fee = profit > 0 ? Math.round(profit * 0.03) : 0;
      const paid = gross - fee;
      if (paid)
        await d.points.coinMove(
          b.userId,
          paid,
          'pool',
          `${b.side === 'fade' ? 'Fade' : 'Back'} settled · ${name} ${r.sym}`,
          'cpool:' + r.id,
          { game, fee },
        );
      await db
        .update(callPoolBets)
        .set({ paid })
        .where(and(eq(callPoolBets.callId, r.id), eq(callPoolBets.userId, b.userId)));
    }
    /* what the call's account still holds (the losers' coins, a lost stake) goes back to Play */
    await d.points.gameClose(game, `${name} ${r.sym}`);
    /* followers' copies that close with the analyst (his "closes with the analyst") */
    const copies = await db
      .select({ id: paperTrades.id, userId: paperTrades.userId })
      .from(paperTrades)
      .where(
        and(
          isNull(paperTrades.closedAt),
          sql`${paperTrades.meta}->>'call' = ${r.id}`,
          sql`(${paperTrades.meta}->>'followExit')::boolean = true`,
        ),
      );
    /* each close fills on the desk's next heartbeat: not awaited, so one slow fill never holds up the other calls */
    for (const c of copies)
      void d.desk
        .close(c.userId, c.id, 'analyst')
        .catch((err) => d.log.warn({ err: String(err), call: r.id }, 'copy close'));
    await db.update(calls).set({ paidAt: clock() }).where(eq(calls.id, r.id));
    d.onChange?.({ id: r.id, sym: r.sym, side: r.side, status: r.status, name });
    /* the people with coins on it hear how it went (in the app) */
    const told = [...new Set([r.userId, ...bets.map((b) => b.userId)])];
    await d
      .tell(told, {
        kind: 'call.settled',
        title: `${name}’s ${r.sym} ${r.side} call: ${what.toLowerCase()}`,
        body: `Edge ${e > 0 ? '+' : ''}${e}.`,
        href: '/trade',
      })
      .catch(() => {});
  }

  /** a price batch: every open call on a market that moved is checked */
  function onBatch(px: Record<string, number>, now: number) {
    for (const [sym, p] of Object.entries(px)) {
      const m = open.get(sym);
      if (!m) continue;
      for (const r of [...m.values()]) {
        const v = verdict(r, p, now);
        if (v) void settle(r, v).catch((err) => d.log.error({ err: String(err), call: r.id }, 'call settle'));
      }
    }
  }
  /** the minute sweep: calls that expired on a quiet market, calls settled but not paid (a restart), stale clips */
  async function sweep() {
    const now = clock();
    for (const m of open.values())
      for (const r of [...m.values()])
        if (now >= r.expiresAt) {
          const p = priceOf(r.sym);
          if (p != null)
            await settle(
              r,
              verdict(r, p, now) ?? { status: 'expired', exit: p, result: (p / r.entry - 1) * 100 * dirOf(r.side) },
            );
        }
    const unpaid = await db
      .select()
      .from(calls)
      .where(and(ne(calls.status, 'open'), isNull(calls.paidAt)));
    for (const r of unpaid) await queue(() => pay(r));
    await db.delete(callClips).where(and(isNull(callClips.callId), lt(callClips.createdAt, now - CLIP_KEEP_MS)));
  }

  return {
    async start() {
      for (const r of await db.select().from(calls).where(eq(calls.status, 'open'))) keep(r);
      off = d.prices.listen((b) => onBatch(b.px, b.at));
      await sweep().catch((err) => d.log.error({ err: String(err) }, 'calls sweep'));
      if (d.timers ?? true) {
        const t = setInterval(
          () => void sweep().catch((err) => d.log.error({ err: String(err) }, 'calls sweep')),
          SWEEP_MS,
        );
        t.unref();
        timers.push(t);
      }
    },
    isAnalyst,
    /** a call's levels and standing, for a question asked about it */
    async levels(id: string) {
      const [r] = await db.select().from(calls).where(eq(calls.id, id));
      if (!r) return null;
      return {
        userId: r.userId,
        name: (await analysts([r.userId])).get(r.userId)?.name ?? 'Analyst',
        sym: r.sym,
        side: r.side as 'long' | 'short',
        tp: r.tp,
        sl: r.sl,
        status: r.status as CallStatus,
        expiresAt: r.expiresAt,
      };
    },
    async stop() {
      off?.();
      off = null;
      for (const t of timers.splice(0)) clearInterval(t);
      await chain;
    },
    /** for tests: a price batch and the sweep */
    onBatch,
    sweep,

    canPost: (userId: string | null) => (userId ? isAnalyst(userId) : Promise.resolve(false)),

    /** open calls and the latest settled ones, newest first */
    async list(viewer: string | null, sym?: string) {
      const where = sym ? eq(calls.sym, sym) : undefined;
      const openRows = await db
        .select()
        .from(calls)
        .where(and(eq(calls.status, 'open'), where))
        .orderBy(desc(calls.t0));
      const settled = await db
        .select()
        .from(calls)
        .where(and(ne(calls.status, 'open'), where))
        .orderBy(desc(calls.closedAt))
        .limit(SETTLED_SHOWN);
      return views([...openRows, ...settled], viewer);
    },
    get: one,

    /** a voice clip for a call about to be posted (analysts only); checked to be the format it says */
    async uploadClip(userId: string, b: { type: string; audio: string; dur: number }) {
      await mustBeAnalyst(userId);
      const data = Buffer.from(b.audio, 'base64');
      if (data.length > CALLS.clipMaxBytes) fail(413, 'too_big', 'That recording is too long');
      if (!looksLikeAudio(b.type, data)) fail(400, 'not_audio', 'That is not a recording');
      const id = 'cc_' + randomBytes(9).toString('base64url');
      await db.insert(callClips).values({
        id,
        userId,
        callId: null,
        type: b.type,
        dur: Math.min(CALLS.clipMaxSec, b.dur),
        data,
        createdAt: clock(),
      });
      return { clip: id };
    },
    /** the words in a recording, heard by the server; null when none were heard, or no service is set up */
    async transcribe(userId: string, b: { type: string; audio: string; dur: number }) {
      await mustBeAnalyst(userId);
      if (!d.transcriber) return { text: null };
      const data = Buffer.from(b.audio, 'base64');
      if (data.length > CALLS.clipMaxBytes) fail(413, 'too_big', 'That recording is too long');
      if (!looksLikeAudio(b.type, data)) fail(400, 'not_audio', 'That is not a recording');
      try {
        return { text: await d.transcriber.transcribe(data, b.type) };
      } catch (err) {
        d.log.warn({ err: String(err) }, 'transcribe');
        return { text: null };
      }
    },
    async clip(callId: string) {
      const [c] = await db.select().from(callClips).where(eq(callClips.callId, callId));
      if (!c) fail(404, 'no_clip', 'This call has no recording');
      return c!;
    },

    /** Post a call from your open paper trade (his `tkPostCall`, analysts only). */
    async post(userId: string, b: { trade: string; tf: ChartTf; text: string; clip: string | null; stake: number }) {
      await mustBeAnalyst(userId);
      const text = b.text.trim();
      if (text.length < CALLS.textMin) fail(400, 'too_short', 'Say or type a sentence first');
      if (!(CALLS.stakes as readonly number[]).includes(b.stake)) fail(400, 'bad_stake', 'Choose one of the stakes');
      const account = await d.desk.account(userId);
      const q = account.open.find((t) => t.id === b.trade);
      if (!q) fail(404, 'no_trade', 'That trade is not open');
      /* every market takes an analyst's call; one beside Perps (practice) is never scored */
      const market = d.prices.list().find((m) => m.sym === q!.sym);
      if (market?.open === false) fail(409, 'market_closed', 'This market is closed: post the call when it opens');
      const practice = market?.scores === false;
      const [dup] = await db
        .select({ id: calls.id })
        .from(calls)
        .where(and(eq(calls.tradeId, q!.id), eq(calls.userId, userId)));
      if (dup) fail(409, 'already_called', 'You already posted a call on this trade');
      const px = priceOf(q!.sym);
      if (px == null) fail(409, 'no_price', 'This market has no price right now');
      const dir = dirOf(q!.side);
      const now = clock();
      /* the take and the stop: the trade's own, else six and three candle-volatilities from its entry (his defaults) */
      let tp = q!.take;
      let sl = q!.stop;
      if (tp == null || sl == null) {
        const vol = d.prices.volOf(q!.sym);
        if (vol == null) fail(409, 'no_volatility', 'Set a stop and a take on the trade first');
        const sg = tfVol(vol!, TF_MS[b.tf]);
        tp ??= q!.entry * (1 + dir * sg * CALLS.takeSigmas);
        sl ??= q!.entry * (1 - dir * sg * CALLS.stopSigmas);
      }
      /* the line it is scored on (his `edgeCallPosted`): the trade's own when it had both, else from the price now */
      const line: EdgeLine =
        q!.take != null && q!.stop != null ? { entry: q!.entry, tp: tp!, sl: sl! } : { entry: px!, tp: tp!, sl: sl! };
      const s = startOf(line) / 100;
      let clipDur = 0;
      if (b.clip) {
        const [c] = await db
          .select({ id: callClips.id, dur: callClips.dur })
          .from(callClips)
          .where(and(eq(callClips.id, b.clip), eq(callClips.userId, userId), isNull(callClips.callId)));
        if (!c) fail(404, 'no_clip', 'That recording is gone: record it again');
        clipDur = c!.dur;
      }
      const id = 'call_' + randomBytes(9).toString('base64url');
      /* the call is saved first, its stake taken after: a save that fails costs nothing, and the database holds one call
         per trade (two quick posts: the second is refused here) */
      const [saved] = await db
        .insert(calls)
        .values({
          id,
          userId,
          tradeId: q!.id,
          sym: q!.sym,
          side: q!.side,
          tf: b.tf,
          entry: q!.entry,
          tp: tp!,
          sl: sl!,
          line,
          text,
          /* with a clip: its length plus his short tail; without: his reading pace for the captions */
          dur: clipDur ? clipDur + 0.3 : 0,
          status: 'open',
          stake: 0,
          back: Math.round(CALLS.poolSeed * s),
          fade: Math.round(CALLS.poolSeed * (1 - s)),
          t0: now,
          expiresAt: now + CALLS.expiryCandles * TF_MS[b.tf],
        })
        .onConflictDoNothing({ target: calls.tradeId })
        .returning();
      if (!saved) fail(409, 'already_called', 'You already posted a call on this trade');
      let r = saved!;
      /* the stake: at most what you have (his `stakeCall`); none if the coins are gone by now. Taken before the call is
         listed for settling, so its settle always sees it */
      if (b.stake > 0) {
        const w = await d.points.wallet(userId);
        const stake = Math.min(b.stake, w.balance);
        if (
          stake > 0 &&
          (await d.points.coinMove(userId, -stake, 'stake', `Stake · your ${r.sym} call`, 'cstake:' + id, {
            game: 'call:' + id,
          }))
        )
          r = (await db.update(calls).set({ stake }).where(eq(calls.id, id)).returning())[0] ?? { ...r, stake };
      }
      if (b.clip) await db.update(callClips).set({ callId: id }).where(eq(callClips.id, b.clip));
      await d.points.callPosted(userId, {
        callId: id,
        tradeId: q!.id,
        title: `${q!.sym} ${q!.side} call`,
        line,
        t: now,
        practice,
      });
      keep(r!);
      d.onChange?.({
        id,
        sym: r!.sym,
        side: r!.side,
        status: 'open',
        name: (await analysts([userId])).get(userId)?.name ?? 'Analyst',
      });
      /* a price already past a level settles it at once, as his one-second loop would */
      const v = verdict(r!, px!, now);
      if (v) await settle(r!, v);
      return one(id, userId);
    },

    /** The analyst closes their call at the market (his `closeCall`). */
    async close(userId: string, id: string) {
      const r = await row(id);
      if (r.userId !== userId) fail(403, 'not_yours', 'Only the analyst closes a call');
      if (r.status !== 'open') fail(409, 'settled', 'This call has settled');
      const px = priceOf(r.sym);
      if (px == null) fail(409, 'no_price', 'This market has no price right now');
      await settle(r, { status: 'closed', exit: px!, result: (px! / r.entry - 1) * 100 * dirOf(r.side) });
      return one(id, userId);
    },

    /** You played it: counted once per person. */
    async listen(userId: string, id: string) {
      await row(id);
      const ins = await db
        .insert(callListens)
        .values({ callId: id, userId, at: clock() })
        .onConflictDoNothing()
        .returning();
      if (ins.length)
        await db
          .update(calls)
          .set({ listens: sql`${calls.listens} + 1` })
          .where(eq(calls.id, id));
      return { listens: (await row(id)).listens };
    },

    /** A paper trade was copied from a call (the desk tells us). */
    async copied(id: string) {
      await db
        .update(calls)
        .set({ copies: sql`${calls.copies} + 1` })
        .where(eq(calls.id, id));
    },

    /**
     * Back or fade a call (his `poolBet`): not your own, one side, 1,000 a person, never against a linked account.
     * It runs in the same one-at-a-time line as settling: the call is checked open, the coins taken and the bet and the
     * pot written with nothing settling in between. Otherwise a call could settle and pay its pool after the check but
     * before the bet was written, and that bet would never be paid (and two quick bets could pass the 1,000 cap).
     */
    async poolBet(userId: string, id: string, side: 'back' | 'fade', amt: number, ip: string | null) {
      const pre = await row(id);
      if (pre.userId === userId) fail(409, 'own_call', 'Your own call takes a stake, not a side');
      const name = (await analysts([pre.userId])).get(pre.userId)?.name ?? 'Analyst';
      const h = ipHash(ip);
      await queue(async () => {
        const r = await row(id);
        if (r.status !== 'open') fail(409, 'settled', 'This call has settled');
        const [had] = await db
          .select()
          .from(callPoolBets)
          .where(and(eq(callPoolBets.callId, id), eq(callPoolBets.userId, userId)));
        if (had && had.side !== side) fail(409, 'other_side', `You are already on ${had.side}`);
        if (h) {
          const [linked] = await db
            .select({ u: callPoolBets.userId })
            .from(callPoolBets)
            .where(
              and(
                eq(callPoolBets.callId, id),
                eq(callPoolBets.ip, h),
                ne(callPoolBets.userId, userId),
                ne(callPoolBets.side, side),
              ),
            );
          if (linked) fail(409, 'linked', 'A linked account is on the other side of this call');
        }
        const have = had?.amt ?? 0;
        const w = await d.points.wallet(userId);
        const take = Math.min(amt, CALLS.poolCap - have, w.balance);
        if (take <= 0)
          fail(
            409,
            have >= CALLS.poolCap ? 'pool_cap' : 'not_enough',
            have >= CALLS.poolCap ? '1,000 a person per pool' : 'Not enough coins',
          );
        const moved = await d.points.coinMove(
          userId,
          -take,
          'pool',
          `${side === 'back' ? 'Back' : 'Fade'} · ${name} ${r.sym}`,
          `cpbet:${id}:${randomBytes(6).toString('base64url')}`,
          { game: 'call:' + id },
        );
        if (!moved) fail(409, 'not_enough', 'Not enough coins');
        await db
          .insert(callPoolBets)
          .values({ callId: id, userId, side, amt: take, paid: null, ip: h, at: clock() })
          .onConflictDoUpdate({
            target: [callPoolBets.callId, callPoolBets.userId],
            set: { amt: sql`${callPoolBets.amt} + ${take}` },
          });
        const [fresh] = await db
          .update(calls)
          .set(side === 'back' ? { back: sql`${calls.back} + ${take}` } : { fade: sql`${calls.fade} + ${take}` })
          .where(eq(calls.id, id))
          .returning();
        /* the copy the price batches settle from carries the new pot */
        const m = open.get(fresh!.sym);
        if (m?.has(id)) m.set(id, fresh!);
      });
      return one(id, userId);
    },

    /** The comments under a call, oldest first; nothing from people you blocked or who blocked you. */
    async comments(id: string, viewer: string | null): Promise<CallComment[]> {
      await row(id);
      const rows = await db
        .select({
          id: callComments.id,
          userId: callComments.userId,
          text: callComments.text,
          at: callComments.at,
          h: profiles.handle,
        })
        .from(callComments)
        .leftJoin(profiles, eq(profiles.userId, callComments.userId))
        .where(eq(callComments.callId, id))
        .orderBy(desc(callComments.at))
        .limit(COMMENTS_SHOWN);
      let hidden = new Set<string>();
      if (viewer) {
        const bl = await db
          .select({ a: blocks.blocker, b: blocks.blocked })
          .from(blocks)
          .where(or(eq(blocks.blocker, viewer), eq(blocks.blocked, viewer)));
        hidden = new Set(bl.map((x) => (x.a === viewer ? x.b : x.a)));
      }
      return rows
        .filter((r) => !hidden.has(r.userId))
        .reverse()
        .map((r) => ({ id: r.id, h: r.h ?? 'someone', txt: r.text, t: r.at, mine: r.userId === viewer }));
    },
    /** Comment on a call: signed in, a handle chosen, one line every two seconds, no links. */
    async comment(userId: string, id: string, text: string): Promise<CallComment> {
      await row(id);
      const txt = text.trim();
      if (!txt) fail(400, 'empty', 'Say something first');
      if (LINK.test(txt)) fail(400, 'no_links', 'Links are not allowed in comments');
      const [p] = await db.select({ h: profiles.handle }).from(profiles).where(eq(profiles.userId, userId));
      if (!p?.h) fail(403, 'no_handle', 'Choose a handle first');
      const [last] = await db
        .select({ at: callComments.at })
        .from(callComments)
        .where(eq(callComments.userId, userId))
        .orderBy(desc(callComments.at))
        .limit(1);
      const now = clock();
      if (last && now - last.at < COMMENT_GAP_MS) fail(429, 'slow_down', 'One comment at a time');
      const c = { id: 'cm_' + randomBytes(9).toString('base64url'), callId: id, userId, text: txt, at: now };
      await db.insert(callComments).values(c);
      return { id: c.id, h: p!.h!, txt, t: now, mine: true };
    },

    /** An analyst's track record from their real closed calls (his `recOf`). */
    async record(handle: string, viewer: string | null): Promise<AnalystRecord> {
      const [p] = await db
        .select({ userId: profiles.userId })
        .from(profiles)
        .where(eq(profiles.handle, handle.toLowerCase()));
      if (!p) fail(404, 'no_analyst', 'No such analyst');
      const rows = await db
        .select()
        .from(calls)
        .where(and(eq(calls.userId, p!.userId), ne(calls.status, 'open')))
        .orderBy(desc(calls.closedAt));
      const by = (await analysts([p!.userId])).get(p!.userId)!;
      const closed = await views(rows, viewer);
      /* his "Vs Zuby": calls that made money although the forecast was wrong, and that lost although it was right */
      const vsZuby = {
        w: rows.filter((r) => (r.result ?? 0) > 0 && r.krRight === false).length,
        l: rows.filter((r) => (r.result ?? 0) <= 0 && r.krRight === true).length,
      };
      return {
        by,
        ...recordOf(rows.map((r) => r.result ?? 0)),
        vsZuby,
        rating: await d.points.ratingOf(p!.userId),
        closed,
      };
    },

    /** for the alerts: whether a call is open */
    isOpen: async (id: string) => [...open.values()].some((m) => m.has(id)),
    /** the callers' lean on a market (his `consensus`): each open call weighs its analyst's record score (50 with
     *  none, 5 at least); pL is the long share */
    async consensus(sym: string) {
      const cs = await this.openOn(sym);
      if (!cs.length) return null;
      let L = 0;
      let S = 0;
      for (const c of cs) {
        const w = Math.max(5, c.score || 50);
        if (c.side === 'long') L += w;
        else S += w;
      }
      return { n: cs.length, pL: L / (L + S) };
    },
    /** for Zuby's "who is calling": the open calls on a market, each with its analyst's name and percent right */
    async forZuby(sym: string) {
      const rows = [...(open.get(sym)?.values() ?? [])];
      const by = await analysts(rows.map((r) => r.userId));
      const pct = new Map<string, number | null>();
      for (const u of new Set(rows.map((r) => r.userId))) {
        const res = await db
          .select({ result: calls.result })
          .from(calls)
          .where(and(eq(calls.userId, u), ne(calls.status, 'open')))
          .orderBy(desc(calls.closedAt));
        pct.set(u, recordOf(res.map((x) => x.result ?? 0)).pct);
      }
      return rows.map((r) => ({
        id: r.id,
        side: r.side === 'short' ? ('short' as const) : ('long' as const),
        name: by.get(r.userId)?.name ?? 'An analyst',
        pct: pct.get(r.userId) ?? null,
      }));
    },
    /** the open calls on a market, with each analyst's record score */
    async openOn(sym: string) {
      const rows = [...(open.get(sym)?.values() ?? [])];
      const scores = new Map<string, number | null>();
      for (const u of new Set(rows.map((r) => r.userId))) {
        const res = await db
          .select({ result: calls.result })
          .from(calls)
          .where(and(eq(calls.userId, u), ne(calls.status, 'open')))
          .orderBy(desc(calls.closedAt));
        scores.set(u, recordOf(res.map((x) => x.result ?? 0)).score);
      }
      return rows.map((r) => ({ id: r.id, side: r.side, score: scores.get(r.userId) ?? null }));
    },
  };
}
export type Calls = ReturnType<typeof createCalls>;

/** His track record (`recOf`), from results newest first: how many went right, the average, the running total, its
 *  deepest fall from a peak, and the score: return per unit of drawdown (Calmar-style), scaled 1 to 99. */
export function recordOf(results: number[]) {
  const n = results.length;
  if (!n) return { n: 0, pct: null, avg: null, ret: null, dd: null, score: null, right: 0, wrong: 0 };
  const right = results.filter((x) => x > 0).length;
  let run = 0;
  let peak = 0;
  let dd = 0;
  for (const x of results.slice().reverse()) {
    run += x;
    peak = Math.max(peak, run);
    dd = Math.max(dd, peak - run);
  }
  const calmar = run / Math.max(dd, 1);
  const score = Math.round(Math.min(99, Math.max(1, 100 / (1 + Math.exp(-calmar * 0.9)))));
  return {
    n,
    pct: Math.round((right / n) * 100),
    avg: results.reduce((s, x) => s + x, 0) / n,
    ret: run,
    dd,
    score,
    right,
    wrong: n - right,
  };
}
