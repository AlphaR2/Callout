// Prediction markets on a duel, on Panta. A spectator (an account that is not in the duel) makes a market from a template, pays
// Panta's creation fee in USDC from a wallet registered to their account, and earns the creator fees; anyone not in the duel
// may then bet YES or NO. Panta holds the money and settles the market from the duel's public result (results.ts).
//
// Who signs what: the server asks Panta for each transaction, checks it (the wallet pays and is the only signer, only the
// listed programs, nothing that hands tokens to someone else), and passes it on UNSIGNED; the browser checks it again with
// its own pinned rules, simulates it, and only then asks the wallet to sign. Panta never holds a key, and neither do we.
//
// Phases of a market on Panta: `primary` (a bonding curve; the only phase EarnDuel can buy in), `secondary` (traded on
// panta.market, which the API does not reach), `resolved` or `cancelled`. EarnDuel stops offering a buy when the primary
// phase ends or the show's scheduled start, whichever is first.
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import {
  SOLANA,
  modeOf,
  type MarketActivity,
  type MarketAsk,
  type MarketSeat,
  type MarketView,
  type OpenMarkets,
  type Room,
  type ShowMarkets,
} from '@earnduel/contract';
import { COMMON_PROGRAMS, TxError, checkTx, compileV0, parseTx, type Instruction } from '@earnduel/solana';
import type { Db } from '../../db/client';
import sharp from 'sharp';
import { appSettings, avatars, blocks, predictionMarkets, predictionOrders } from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail } from '../../core/errors';
import { involved, listable } from '../rooms/involved';
import { publicPeople, type PublicPerson } from '../social/people';
import { coverPNG, plainCoverPNG, uploadCover, type CoverPerson } from './cover';
import { PantaError, startDelayOf, outcomeOf, type Panta, type PantaMarket } from './panta';
import { type Lead, fieldOf, make, optionsOf, scheduleOf, type Made } from './templates';
import type { Wallets } from './wallets';

type Row = typeof predictionMarkets.$inferSelect;
const PROGRAMS = [...COMMON_PROGRAMS, SOLANA.pantaProgram];
/** a transaction's blockhash lives about 60 s: the browser signs and sends within this */
const TX_LIVES_MS = 55_000;
const STALE_MS = 20_000;

/** dollars as text ("2.04", 3) to USDC base units */
export function toBase(dollars: string | number): bigint {
  const [w = '0', f = ''] = String(dollars).trim().split('.');
  return BigInt(w || '0') * 1_000_000n + BigInt((f + '000000').slice(0, 6));
}
/** USDC base units to dollars as text, two to six decimals ("20.00", "0.045") */
export function fromBase(b: bigint): string {
  const w = b / 1_000_000n;
  const f = (b % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '').padEnd(2, '0');
  return `${w}.${f}`;
}

export interface PredictionsDeps {
  db: Db;
  clock: () => number;
  /** null: no Panta key, so nothing can be made or bought */
  panta: Panta | null;
  /** switched on by the operator (ED_PREDICTIONS) */
  enabled: boolean;
  wallets: Wallets;
  room: (id: string) => Promise<Room>;
  notify: {
    tell(ids: string[], say: { kind: string; title: string; body?: string; href: string }): Promise<void>;
  };
  /** the public addresses a market names as its sources: the result page and the signed JSON */
  urls: { page: (roomId: string) => string; json: (roomId: string) => string };
  /** let a market name sources the public cannot open (localhost): for tests and Panta test keys only. A real market whose
   *  sources nobody can read cannot be settled, and the money in it is stuck until Panta cancels it. */
  privateSources?: boolean;
  fetch?: typeof fetch;
  /** how long before a start a market must be made: Panta's delay until it tells us otherwise, and our margin (ms) */
  lead?: Lead;
  /** bouts take markets once this sentence is written: what happens to one if the bout does not take place */
  boutNoShow?: string;
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
}

export interface Viewer {
  id: string;
  handle: string;
}

export function createPredictions(d: PredictionsDeps) {
  const lead: Lead = { ...(d.lead ?? { panta: 60 * 60_000, margin: 10 * 60_000 }) };
  const { db, clock } = d;

  /** the sources must be public https addresses the resolver can open */
  function publicSources(sources: string[]) {
    if (d.privateSources) return;
    const local = sources.find((u) => {
      try {
        const h = new URL(u);
        return (
          h.protocol !== 'https:' ||
          /^(localhost|127\.|10\.|192\.168\.|\[::1\]|.*\.localhost$|.*\.test$)/.test(h.hostname)
        );
      } catch {
        return true;
      }
    });
    if (local)
      fail(
        409,
        'private_sources',
        `This server's result page (${local}) is not public, so Panta could never settle the market. Run it on a public https address to make markets.`,
      );
  }

  const panta = (): Panta =>
    d.panta ?? fail(503, 'predictions_off', 'prediction markets are not set up on this server');

  /* ---------- who is who ---------- */
  async function seatsOf(room: Room): Promise<MarketSeat[]> {
    const field = fieldOf(room);
    const people = await publicPeople(db, field.map((s) => s.person ?? '').filter(Boolean));
    return field.map((s) => {
      const p = s.person ? people.get(s.person) : undefined;
      return { seat: s.code, name: s.name, handle: p?.handle ?? null, image: p?.image ?? null };
    });
  }

  /* ---------- the cover ---------- */
  /** a trader on the cover: their handle, and their uploaded picture as PNG (a Google picture is a link, so initials) */
  async function coverPerson(room: Room, seat: MarketSeat): Promise<CoverPerson> {
    const person = fieldOf(room).find((x) => x.code === seat.seat)?.person;
    const [a] = person ? await db.select().from(avatars).where(eq(avatars.userId, person)) : [];
    const png = a
      ? await sharp(a.data)
          .resize(256, 256)
          .png()
          .toBuffer()
          .catch(() => null)
      : null;
    return { handle: seat.handle ? '@' + seat.handle : seat.name, png };
  }
  const FALLBACK_KEY = 'panta.plainCover';
  /** the plain market pass's address: uploaded the first time it is needed, then kept */
  async function fallbackCover(p: Panta): Promise<string> {
    const [have] = await db.select().from(appSettings).where(eq(appSettings.key, FALLBACK_KEY));
    if (have) return have.value;
    const url = await uploadCover(p, plainCoverPNG(), d.fetch);
    await db
      .insert(appSettings)
      .values({ key: FALLBACK_KEY, value: url, updatedAt: clock() })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: url, updatedAt: clock() } });
    return url;
  }
  /** The market pass for this market, uploaded; if that fails, the plain one. Only when both fail is the market held up. */
  async function coverFor(p: Panta, room: Room, made: Made, s: { startTime: number }): Promise<string> {
    try {
      const seats = await seatsOf(room);
      /* the other face: the second trader of a "beats" question, or the opponent in a two-seat duel; else the field */
      const other =
        made.other ?? (fieldOf(room).length === 2 ? (seats.find((x) => x.seat !== made.subject.seat) ?? null) : null);
      const at = new Date(s.startTime * 1000);
      const png = coverPNG({
        question: made.question,
        contest: room.name,
        when:
          at.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) +
          ' · ' +
          at.toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }) +
          ' UTC',
        mode: modeOf(room),
        roundMin: room.drum.roundMin,
        link: made.sources[0]!.replace('/r/', '/s/'),
        subject: await coverPerson(room, made.subject),
        other: other ? await coverPerson(room, other) : null,
      });
      return await uploadCover(p, png, d.fetch);
    } catch (e) {
      d.log.warn({ err: String(e) }, 'market cover: using the plain one');
      return fallbackCover(p).catch((e2: Error) => {
        d.log.error({ err: e2.message }, 'market cover');
        return fail(502, 'cover_failed', 'The market’s picture could not be uploaded: try again in a moment.');
      });
    }
  }

  /* ---------- the view of a market ---------- */
  function viewOf(
    row: Row,
    room: Room,
    seats: MarketSeat[],
    creators: Map<string, PublicPerson>,
    viewer: string | null,
  ): MarketView {
    const seat = (code: string): MarketSeat =>
      seats.find((x) => x.seat === code) ?? { seat: code, name: code, handle: null, image: null };
    const registered = row.state === 'registered';
    const outcome = (row.outcome as MarketView['outcome']) ?? null;
    const at = room.timing.mode === 'at' ? room.timing.at : undefined;
    const primary = registered && row.phase === 'primary' && !outcome;
    const buyUntil = primary
      ? Math.min(row.primaryEndsAt ?? Number.MAX_SAFE_INTEGER, at ?? Number.MAX_SAFE_INTEGER)
      : null;
    const creator = row.creatorId ? creators.get(row.creatorId) : undefined;
    return {
      id: row.id,
      room: row.roomId,
      template: row.template as MarketView['template'],
      subject: seat(row.subject),
      other: row.other ? seat(row.other) : null,
      n: row.n,
      title: row.title,
      question: row.question,
      rule: row.rule,
      marketType: row.marketType as MarketView['marketType'],
      state: !registered ? 'pending' : outcome === 'cancelled' ? 'cancelled' : outcome ? 'resolved' : 'open',
      phase: (['primary', 'secondary', 'resolved', 'cancelled'] as const).find((p) => p === row.phase) ?? null,
      yesPrice: row.yesPrice,
      noPrice: row.noPrice,
      volumeUsd: row.volumeUsdc,
      startsAt: row.startTime * 1000,
      endsAt: row.endTime * 1000,
      resolvesAt: row.resolutionTime * 1000,
      buyUntil: buyUntil === Number.MAX_SAFE_INTEGER ? null : buyUntil,
      outcome,
      creator: creator ? { handle: creator.handle, image: creator.image } : null,
      mine: !!viewer && row.creatorId === viewer,
      sources: row.sources,
      image: row.imageUrl ?? null,
    };
  }
  async function viewsOf(rows: Row[], viewer: string | null): Promise<MarketView[]> {
    const out: MarketView[] = [];
    const creators = await publicPeople(db, [...new Set(rows.map((r) => r.creatorId ?? '').filter(Boolean))]);
    const rooms = new Map<string, { room: Room; seats: MarketSeat[] }>();
    for (const r of rows) {
      if (!rooms.has(r.roomId)) {
        const room = await d.room(r.roomId);
        rooms.set(r.roomId, { room, seats: await seatsOf(room) });
      }
      const x = rooms.get(r.roomId)!;
      out.push(viewOf(r, x.room, x.seats, creators, viewer));
    }
    return out;
  }
  const rowById = async (id: string): Promise<Row> => {
    const [r] = await db.select().from(predictionMarkets).where(eq(predictionMarkets.id, id));
    return r ?? fail(404, 'no_market', 'no such market');
  };

  /* ---------- who may do what ---------- */
  async function blockedBetween(a: string, b: string): Promise<boolean> {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(blocks)
      .where(or(and(eq(blocks.blocker, a), eq(blocks.blocked, b)), and(eq(blocks.blocker, b), eq(blocks.blocked, a))));
    return (r?.n ?? 0) > 0;
  }
  /** Why this viewer may not take part in this show's markets (making or betting), or null. */
  async function whyNotYou(room: Room, viewer: Viewer | null): Promise<string | null> {
    if (!d.enabled) return 'Prediction markets are not on yet.';
    if (!viewer) return 'Sign in to take part.';
    if (involved(room, viewer.id)) return 'You are in this show, so you cannot make or bet on a market on it.';
    if (await blockedBetween(room.host, viewer.id)) return 'You cannot take part in this show’s markets.';
    return null;
  }
  async function whyNotCreate(room: Room, viewer: Viewer | null, now: number): Promise<string | null> {
    if (!listable(room)) return 'Only listed shows, listed bouts and callouts have markets.';
    if (room.origin?.kind === 'bout') {
      if (!d.boutNoShow) return 'Markets on bouts are not open yet.';
      if (fieldOf(room).length < 2) return 'A bout takes markets once two players are in it.';
    }
    if (room.timing.mode !== 'at' || !room.timing.at) return 'Markets are made on shows with a set start time.';
    if (room.state !== 'draft' && room.state !== 'doors') return 'This show has started, so no new market can be made.';
    if (now > room.timing.at - lead.panta - lead.margin)
      return `New markets close ${Math.round((lead.panta + lead.margin) / 60_000)} minutes before the start.`;
    return whyNotYou(room, viewer);
  }

  /* ---------- reading Panta ---------- */
  /** Read the market's detail from Panta into the row (phase, prices, volume, outcome). Tells people when it resolves. */
  async function refresh(row: Row): Promise<Row> {
    if (!row.pantaId || !d.panta) return row;
    const m: PantaMarket = await d.panta.market(row.pantaId);
    const phase = (['primary', 'secondary', 'resolved', 'cancelled'] as const).find((p) => p === m.phase) ?? row.phase;
    const outcome = outcomeOf(m) ?? row.outcome;
    const now = clock();
    const [updated] = await db
      .update(predictionMarkets)
      .set({
        phase,
        yesPrice: m.yesPrice != null ? String(m.yesPrice) : row.yesPrice,
        noPrice: m.noPrice != null ? String(m.noPrice) : row.noPrice,
        volumeUsdc: m.volumeUsdc != null ? String(m.volumeUsdc) : row.volumeUsdc,
        primaryEndsAt: m.primaryPhaseEndTime ? m.primaryPhaseEndTime * 1000 : row.primaryEndsAt,
        syncedAt: now,
        updatedAt: now,
      })
      .where(eq(predictionMarkets.id, row.id))
      .returning();
    if (!outcome || updated!.outcome) return updated!;
    /* the outcome is written once: a page read and the sweep can both see it at the same moment, and only the one whose
       write lands tells people (a conditional update, so nobody is told twice) */
    const [won] = await db
      .update(predictionMarkets)
      .set({ outcome, updatedAt: now })
      .where(and(eq(predictionMarkets.id, row.id), isNull(predictionMarkets.outcome)))
      .returning();
    if (!won) return (await rowById(row.id)) ?? updated!;
    void resolved(won).catch((e) => d.log.error({ err: e, market: row.id }, 'market resolved'));
    return won;
  }
  const fresh = async (row: Row) =>
    row.state === 'registered' && !row.outcome && (!row.syncedAt || clock() - row.syncedAt > STALE_MS)
      ? refresh(row).catch((e) => (d.log.warn({ err: String(e), market: row.id }, 'market read'), row))
      : row;

  /** the people who bet, and the maker, are told when a market resolves */
  async function resolved(row: Row) {
    const href = '/predict';
    const bets = await db
      .select({ userId: predictionOrders.userId, side: predictionOrders.side })
      .from(predictionOrders)
      .where(and(eq(predictionOrders.marketId, row.id), inArray(predictionOrders.status, ['submitted', 'confirmed'])));
    const said = new Set<string>();
    for (const b of bets) {
      const key = b.userId + b.side;
      if (said.has(key)) continue;
      said.add(key);
      const won = row.outcome === b.side;
      await d.notify.tell([b.userId], {
        kind: 'market.resolved',
        title:
          row.outcome === 'cancelled'
            ? 'A market was cancelled: claim your money back'
            : won
              ? `Your ${b.side.toUpperCase()} won: claim it`
              : `Your ${b.side.toUpperCase()} did not win`,
        body: row.title,
        href,
      });
    }
    if (row.creatorId)
      await d.notify.tell([row.creatorId], {
        kind: 'market.resolved',
        title:
          row.outcome === 'cancelled'
            ? 'Your market was cancelled'
            : `Your market resolved ${row.outcome?.toUpperCase()}`,
        body: row.title,
        href,
      });
  }

  /* ---------- building a transaction people can trust ---------- */
  function tx(
    wallet: string,
    blockhash: string,
    instructions: Instruction[],
    maxTokenOut: bigint | null,
    label: string,
  ) {
    let bytes: Uint8Array;
    try {
      bytes = compileV0({ payer: wallet, blockhash, instructions, allowed: PROGRAMS });
    } catch (e) {
      d.log.error({ err: String(e), label }, 'panta transaction refused');
      return fail(502, 'unsafe_tx', e instanceof TxError ? e.message : 'the transaction could not be built');
    }
    return finish(wallet, bytes, maxTokenOut, label);
  }
  /** A create transaction does one thing: one Panta instruction, which names the market the quote promised and the person's
   *  wallet (as the Nectar server checks it). Anything else is refused before the wallet sees it. */
  function bindsMarket(bytes: Uint8Array, wallet: string, market: string | undefined) {
    const tx = parseTx(bytes);
    const ours = tx.instructions.filter((i) => i.programId === SOLANA.pantaProgram);
    const why =
      ours.length !== 1
        ? `it has ${ours.length} Panta instructions`
        : market && !ours[0]!.accounts.some((a) => a.pubkey === market)
          ? 'its Panta instruction does not name the quoted market'
          : !ours[0]!.accounts.some((a) => a.pubkey === wallet && a.isSigner)
            ? 'its Panta instruction is not signed by your wallet'
            : null;
    if (why) {
      d.log.error({ why }, 'panta create transaction refused');
      fail(502, 'unsafe_tx', `Panta’s transaction was not passed on: ${why}`);
    }
  }

  /** check finished bytes (ours, or a create transaction Panta built whole) and wrap them for the browser */
  function finish(wallet: string, bytes: Uint8Array, maxTokenOut: bigint | null, label: string) {
    const { problems } = checkTx(bytes, {
      wallet,
      programs: PROGRAMS,
      usdcMint: SOLANA.usdcMint,
      ...(maxTokenOut !== null ? { maxTokenOut } : {}),
    });
    if (problems.length) {
      /* what the transaction is made of (no secrets: a transaction is public once sent), so a refusal can be understood
         from the log alone: its format, signers, accounts, and each instruction's program and size */
      let shape: unknown;
      try {
        const t = parseTx(bytes);
        shape = {
          version: t.version,
          size: t.size,
          signers: t.numRequiredSignatures,
          accounts: t.accountKeys.length,
          lookups: t.lookups,
          instructions: t.instructions.map((i) => ({
            program: i.programId,
            accounts: i.accounts.length,
            data: i.data.length,
          })),
        };
      } catch (e) {
        shape = { unreadable: (e as Error).message, size: bytes.length, first: bytes[0] };
      }
      d.log.error({ label, problems, shape }, 'panta transaction failed the checks');
      fail(502, 'unsafe_tx', `Panta’s transaction was not passed on: ${problems[0]}`);
    }
    return {
      transaction: Buffer.from(bytes).toString('base64'),
      wallet,
      maxTokenOut: maxTokenOut === null ? null : maxTokenOut.toString(),
      expiresAt: clock() + TX_LIVES_MS,
    };
  }
  const ixOf = (i: { programId: string; data: string; accounts: Instruction['accounts'] }): Instruction => ({
    programId: i.programId,
    accounts: i.accounts,
    data: Uint8Array.from(Buffer.from(i.data, 'base64')),
  });
  /** a failure from Panta, said to the person */
  function pantaFail(e: unknown, what: string): never {
    if (e instanceof PantaError) {
      d.log.warn({ code: e.code, status: e.status, what }, 'panta refused');
      const known: Record<string, [number, string]> = {
        DUPLICATE_MARKET: [409, 'Panta already has a market with this question from this wallet.'],
        CREATE_NOT_PERMITTED: [403, 'Panta has not allowed this server to create markets.'],
        INVALID_MARKET_PARAMS: [400, e.message || 'Panta did not accept these details.'],
        QUOTE_EXPIRED: [409, 'That quote ran out: try again.'],
        QUOTE_STALE: [409, 'The price moved while you were deciding: try again.'],
        AMOUNT_TOO_SMALL: [400, 'That is below the smallest amount Panta takes.'],
        MARKET_NOT_IN_PRIMARY: [409, 'This market is no longer in its first phase. Trading continues on panta.market.'],
        NOT_CLAIMABLE: [409, 'There is nothing to claim yet.'],
        NOT_MARKET_CREATOR: [403, 'Only the wallet that made the market can claim its fees.'],
        MARKET_NOT_GRADUATED: [409, 'Creator fees can be claimed once the market has graduated.'],
        NO_CREATOR_FEES: [409, 'No creator fees have built up yet.'],
        TX_NOT_FOUND: [409, 'The transaction has not landed yet: wait a few seconds and try again.'],
        CREATE_EXPIRED: [409, 'That request ran out: start again.'],
        RATE_LIMITED: [429, 'Panta is busy: try again in a moment.'],
      };
      const [status, msg] = known[e.code] ?? [502, `Panta could not do that (${e.code}).`];
      fail(status, e.code.toLowerCase(), msg);
    }
    d.log.error({ err: String(e), what }, 'panta call failed');
    return fail(502, 'panta_unavailable', 'Panta could not be reached: try again in a moment.');
  }

  /** Where a buy stands (asks Panta while it is not final). */
  async function orderStatus(orderId: string, viewer: Viewer) {
    const [o] = await db.select().from(predictionOrders).where(eq(predictionOrders.id, orderId));
    if (!o || o.userId !== viewer.id) fail(404, 'no_order', 'no such order');
    let status = o.status as 'built' | 'submitted' | 'confirmed' | 'failed' | 'expired';
    if ((status === 'submitted' || status === 'built') && o.pantaOrderId && d.panta) {
      const v = await d.panta
        .orderVerify({ orderId: o.pantaOrderId, ...(o.signature ? { signature: o.signature } : {}), wallet: o.wallet })
        .catch(() => null);
      if (v && v.status !== status) {
        status = v.status;
        await db.update(predictionOrders).set({ status, updatedAt: clock() }).where(eq(predictionOrders.id, o.id));
      }
    }
    return { order: o.id, status };
  }

  /** Tell Panta the create transaction landed: it checks the chain and the market is ours to read from then on. */
  async function register(row: Row): Promise<Row> {
    const reg = await panta().register({ createId: row.pantaCreateId!, signature: row.signature! });
    const [r] = await db
      .update(predictionMarkets)
      .set({ state: 'registered', pantaId: reg.marketId, phase: 'primary', updatedAt: clock() })
      .where(eq(predictionMarkets.id, row.id))
      .returning();
    return r!;
  }

  return {
    /** the markets on a show, what can be asked, and whether this viewer may make one */
    async forShow(room: Room, viewer: Viewer | null): Promise<ShowMarkets> {
      const now = clock();
      const rows = await db
        .select()
        .from(predictionMarkets)
        .where(eq(predictionMarkets.roomId, room.id))
        .orderBy(asc(predictionMarkets.createdAt));
      const visible = rows.filter(
        /* a market someone only got a quote for (never signed) is nothing yet: it is not shown, and they can start again.
           One whose transaction was sent is shown to its maker while Panta finishes it. */
        (r) =>
          r.state === 'registered' || (!!viewer && r.creatorId === viewer.id && r.state === 'built' && !!r.signature),
      );
      const refreshed = await Promise.all(visible.map(fresh));
      const why = d.enabled ? await whyNotCreate(room, viewer, now) : 'Prediction markets are not on yet.';
      const betWhy = d.enabled ? await whyNotYou(room, viewer) : 'Prediction markets are not on yet.';
      return {
        enabled: d.enabled && listable(room),
        canCreate: why === null,
        why,
        canBet: betWhy === null,
        betWhy,
        createUntil: room.timing.mode === 'at' && room.timing.at ? room.timing.at - lead.panta - lead.margin : null,
        seats: await seatsOf(room),
        templates: d.enabled && listable(room) ? optionsOf(room) : [],
        markets: await viewsOf(refreshed, viewer?.id ?? null),
        wallet: viewer ? await d.wallets.of(viewer.id) : null,
      };
    },

    /** Every market open to bets, across the upcoming duels, the soonest to close first (the Predictions tab). */
    async openMarkets(viewer: Viewer | null): Promise<OpenMarkets> {
      const now = clock();
      if (!d.enabled) return { enabled: false, markets: [], wallet: null };
      const rows = await db
        .select()
        .from(predictionMarkets)
        .where(
          and(
            eq(predictionMarkets.state, 'registered'),
            isNull(predictionMarkets.outcome),
            gt(predictionMarkets.startTime, Math.floor((now - 6 * 3600_000) / 1000)),
          ),
        )
        .orderBy(asc(predictionMarkets.startTime))
        .limit(100);
      const views = await viewsOf(await Promise.all(rows.map(fresh)), viewer?.id ?? null);
      const out: OpenMarkets['markets'] = [];
      const why = new Map<string, string | null>();
      for (const m of views) {
        if (m.state !== 'open' || m.buyUntil == null || m.buyUntil <= now) continue;
        const room = await d.room(m.room).catch(() => null);
        if (!room || !listable(room)) continue;
        if (!why.has(room.id)) why.set(room.id, await whyNotYou(room, viewer));
        const callout = room.origin?.kind === 'callout' ? room.origin.id : null;
        out.push({
          market: m,
          show: {
            id: room.id,
            name: room.name,
            href: callout ? `/x/${callout}` : `/s/${room.id}`,
            startAt: room.timing.mode === 'at' ? (room.timing.at ?? null) : null,
          },
          canBet: why.get(room.id) === null,
          betWhy: why.get(room.id) ?? null,
        });
      }
      out.sort((a, b) => a.market.buyUntil! - b.market.buyUntil!);
      return { enabled: true, markets: out.slice(0, 50), wallet: viewer ? await d.wallets.of(viewer.id) : null };
    },

    /** The latest on the markets: made, bet on (who, never how much or which side), resolved. Newest first. */
    async activity(): Promise<MarketActivity[]> {
      const markets = await db
        .select()
        .from(predictionMarkets)
        .where(eq(predictionMarkets.state, 'registered'))
        .orderBy(desc(predictionMarkets.updatedAt))
        .limit(40);
      const bets = await db
        .select({
          userId: predictionOrders.userId,
          marketId: predictionOrders.marketId,
          at: predictionOrders.createdAt,
        })
        .from(predictionOrders)
        .where(inArray(predictionOrders.status, ['submitted', 'confirmed']))
        .orderBy(desc(predictionOrders.createdAt))
        .limit(40);
      const byId = new Map(markets.map((m) => [m.id, m]));
      for (const id of new Set(bets.map((b) => b.marketId).filter((id) => !byId.has(id)))) {
        const [m] = await db.select().from(predictionMarkets).where(eq(predictionMarkets.id, id));
        if (m) byId.set(m.id, m);
      }
      const people = await publicPeople(db, [
        ...new Set([...markets.map((m) => m.creatorId ?? ''), ...bets.map((b) => b.userId)].filter(Boolean)),
      ]);
      const hrefs = new Map<string, string | null>();
      const href = async (roomId: string) => {
        if (!hrefs.has(roomId)) {
          const room = await d.room(roomId).catch(() => null);
          const callout = room?.origin?.kind === 'callout' ? room.origin.id : null;
          hrefs.set(roomId, !room || !listable(room) ? null : callout ? `/x/${callout}` : `/s/${room.id}`);
        }
        return hrefs.get(roomId)!;
      };
      const items: MarketActivity[] = [];
      const add = async (m: Row, kind: MarketActivity['kind'], at: number, handle: string | null) => {
        const h = await href(m.roomId);
        if (h)
          items.push({
            kind,
            at,
            handle,
            outcome: kind === 'resolved' ? ((m.outcome as MarketActivity['outcome']) ?? null) : null,
            market: { id: m.id, question: m.question, href: h },
          });
      };
      for (const m of markets) {
        await add(m, 'market', m.createdAt, m.creatorId ? (people.get(m.creatorId)?.handle ?? null) : null);
        if (m.outcome) await add(m, 'resolved', m.updatedAt, null);
      }
      for (const b of bets) {
        const m = byId.get(b.marketId);
        const who = people.get(b.userId)?.handle;
        if (m && who) await add(m, 'bet', b.at, who);
      }
      return items.sort((a, b) => b.at - a.at).slice(0, 40);
    },

    /** whether money is riding on this room: a market made on it (or being made) that has not settled */
    async liveOn(roomId: string): Promise<boolean> {
      const rows = await db
        .select({ state: predictionMarkets.state, signature: predictionMarkets.signature })
        .from(predictionMarkets)
        .where(and(eq(predictionMarkets.roomId, roomId), isNull(predictionMarkets.outcome)));
      return rows.some((m) => m.state === 'registered' || !!m.signature);
    },

    /** the question, rule and times an ask would have: from the show's facts only, nothing asked of Panta */
    async preview(room: Room, viewer: Viewer, ask: MarketAsk) {
      const why = await whyNotCreate(room, viewer, clock());
      if (why) fail(403, 'cannot_create', why);
      const s = scheduleOf(room, clock(), lead);
      const made = make(
        room,
        ask,
        await seatsOf(room),
        s,
        { page: d.urls.page(room.id), json: d.urls.json(room.id) },
        d.boutNoShow,
      );
      publicSources(made.sources);
      const [existing] = await db.select().from(predictionMarkets).where(eq(predictionMarkets.key, made.key));
      const live = existing?.state === 'registered' ? (await viewsOf([await fresh(existing)], viewer.id))[0]! : null;
      return {
        title: made.title,
        question: made.question,
        rule: made.rule,
        marketType: s.marketType,
        startsAt: s.startTime * 1000,
        endsAt: s.endTime * 1000,
        resolvesAt: s.resolutionTime * 1000,
        sources: made.sources,
        existing: live,
      };
    },

    /** Start a market: Panta's quote and the unsigned create transaction. It is open once the signed transaction is confirmed. */
    async create(room: Room, viewer: Viewer, ask: MarketAsk) {
      const p = panta();
      const now = clock();
      const why = await whyNotCreate(room, viewer, now);
      if (why) fail(403, 'cannot_create', why);
      const wallet = await d.wallets.of(viewer.id);
      if (!wallet) fail(409, 'wallet_needed', 'register a Solana wallet to make a market');
      const s = scheduleOf(room, now, lead);
      const seats = await seatsOf(room);
      const made: Made = make(
        room,
        ask,
        seats,
        s,
        { page: d.urls.page(room.id), json: d.urls.json(room.id) },
        d.boutNoShow,
      );
      publicSources(made.sources);
      const [have] = await db.select().from(predictionMarkets).where(eq(predictionMarkets.key, made.key));
      if (have?.state === 'registered') fail(409, 'exists', 'someone already made this market: bet on it');
      /* someone else is making it: hold it while their transaction could still land (a sent one: until Panta registers it
         or the sweep gives up; an unsigned one: its blockhash lasts about a minute) */
      if (have && have.creatorId !== viewer.id && now - have.updatedAt < (have.signature ? 10 : 3) * 60_000)
        fail(409, 'being_made', 'someone is making this market right now: try again in a few minutes');
      /* the maker's own earlier transaction was sent and is still being registered: a second one would pay twice */
      if (have?.signature && have.state === 'built' && now - have.updatedAt < 10 * 60_000)
        fail(409, 'being_made', 'your market is still being registered: give it a minute');

      let created;
      try {
        const imageUrl = await coverFor(p, room, made, s);
        const quote = await p.createQuote({
          wallet,
          question: made.question,
          resolutionRule: made.rule,
          /* the result page: it carries the rules, the result and a link to the same data as signed JSON */
          sourcesOfTruth: made.sources.slice(0, 1),
          category: 'finance',
          startTime: s.startTime,
          endTime: s.endTime,
          resolutionTime: s.resolutionTime,
          imageUrl,
          marketType: s.marketType,
          region: 'Global',
        });
        const built = await p.createBuild({ createId: quote.createId, wallet });
        const fee = BigInt(quote.paymentUsdc);
        /* the build is the quote the person saw: the same market and the same price */
        if (built.expectedEventPda && quote.expectedEventPda && built.expectedEventPda !== quote.expectedEventPda)
          fail(502, 'unsafe_tx', 'Panta changed the market’s address between the quote and the transaction');
        if (built.paymentUsdc && BigInt(built.paymentUsdc) !== fee)
          fail(502, 'unsafe_tx', 'Panta changed the creation fee between the quote and the transaction');
        bindsMarket(Uint8Array.from(Buffer.from(built.transaction, 'base64')), wallet, quote.expectedEventPda);
        /* a create transaction is built whole by Panta: it is read back and held to the same rules as one of ours */
        const unsigned = finish(
          wallet,
          Uint8Array.from(Buffer.from(built.transaction, 'base64')),
          fee + fee / 50n + 50_000n,
          'create',
        );
        created = { quote, unsigned, fee, imageUrl };
      } catch (e) {
        if (e instanceof PantaError) {
          const delay = startDelayOf(e);
          if (delay != null) {
            /* Panta's own figure: used from now on, and said to the person */
            lead.panta = delay * 1000;
            fail(
              409,
              'too_late',
              `Panta wants a market made at least ${Math.ceil(delay / 60)} minutes before the start.`,
            );
          }
          pantaFail(e, 'create');
        }
        throw e;
      }
      const base = {
        roomId: room.id,
        key: made.key,
        template: ask.template,
        subject: made.subject.seat,
        other: made.other?.seat ?? null,
        n: made.n,
        creatorId: viewer.id,
        creatorWallet: wallet,
        title: made.title,
        question: made.question,
        rule: made.rule,
        sources: made.sources,
        marketType: s.marketType,
        startTime: s.startTime,
        endTime: s.endTime,
        resolutionTime: s.resolutionTime,
        imageUrl: created.imageUrl,
        state: 'built',
        /* a fresh start: an earlier attempt's signature (if any) is not this one's */
        signature: null,
        pantaCreateId: created.quote.createId,
        feeUsdc: created.quote.paymentUsdc,
        updatedAt: now,
      };
      const [row] = have
        ? await db.update(predictionMarkets).set(base).where(eq(predictionMarkets.id, have.id)).returning()
        : await db
            .insert(predictionMarkets)
            .values({ id: newId('pm', 12), ...base, createdAt: now })
            .returning();
      const [market] = await viewsOf([row!], viewer.id);
      return { market: market!, feeUsd: fromBase(created.fee), tx: created.unsigned };
    },

    /** The wallet signed and the transaction was sent: Panta checks the chain and registers the market. */
    async confirm(marketId: string, viewer: Viewer, signature: string): Promise<MarketView> {
      panta();
      let row = await rowById(marketId);
      if (row.creatorId !== viewer.id) fail(403, 'not_yours', 'this is not your market');
      if (row.state !== 'registered') {
        if (row.state !== 'built' || !row.pantaCreateId) fail(409, 'not_started', 'start the market again');
        /* kept first: if the tab closes before Panta has seen the transaction, the sweep finishes the job */
        await db
          .update(predictionMarkets)
          .set({ signature, updatedAt: clock() })
          .where(eq(predictionMarkets.id, row.id));
        try {
          row = await register({ ...row, signature });
        } catch (e) {
          pantaFail(e, 'register');
        }
        row = await refresh(row).catch(() => row);
      }
      return (await viewsOf([row], viewer.id))[0]!;
    },

    async market(id: string, viewer: Viewer | null): Promise<MarketView> {
      const row = await fresh(await rowById(id));
      if (row.state !== 'registered' && (row.creatorId !== viewer?.id || !row.signature))
        fail(404, 'no_market', 'no such market');
      return (await viewsOf([row], viewer?.id ?? null))[0]!;
    },

    /** Buy: Panta's quote and the unsigned transaction. */
    async order(marketId: string, viewer: Viewer, side: 'yes' | 'no', amountUsd: number) {
      const p = panta();
      let row = await rowById(marketId);
      if (row.state !== 'registered' || !row.pantaId) fail(409, 'not_open', 'this market is not open yet');
      const room = await d.room(row.roomId);
      const why = await whyNotYou(room, viewer);
      if (why) fail(403, 'cannot_bet', why);
      const wallet = await d.wallets.of(viewer.id);
      if (!wallet) fail(409, 'wallet_needed', 'register a Solana wallet to bet');
      row = await refresh(row).catch(() => row);
      const view = (await viewsOf([row], viewer.id))[0]!;
      if (view.state !== 'open' || view.phase !== 'primary')
        fail(409, 'not_in_primary', 'This market is past its first phase. Trading continues on panta.market.');
      if (view.buyUntil !== null && clock() >= view.buyUntil)
        fail(409, 'closed', 'Buying closes when the show is about to start.');
      const amount = amountUsd.toFixed(2);
      try {
        const q = await p.orderQuote({ wallet, marketId: row.pantaId!, side, amountUsdc: amount }, viewer.id);
        const b = await p.orderBuild({ quoteId: q.quoteId, wallet, maxSlippageBps: 100 }, viewer.id);
        /* Panta takes its fee in a separate transfer on top of the amount: what may leave is both, with a little room */
        const fee = toBase(b.feeUsdc ?? q.feeUsdc ?? 0);
        const total = toBase(amount) + fee;
        const unsigned = tx(
          wallet,
          b.recentBlockhash,
          b.instructions.map(ixOf),
          total + total / 50n + 50_000n,
          'order',
        );
        const id = newId('po', 12);
        const now = clock();
        await db.insert(predictionOrders).values({
          id,
          marketId: row.id,
          userId: viewer.id,
          wallet,
          side,
          amountUsdc: amount,
          pantaOrderId: b.orderId,
          expectedShares: String(b.expectedShares ?? q.shares),
          feeUsdc: fromBase(fee),
          status: 'built',
          createdAt: now,
          updatedAt: now,
        });
        return {
          order: id,
          market: view,
          shares: String(b.expectedShares ?? q.shares),
          feeUsd: fromBase(fee),
          totalUsd: fromBase(total),
          tx: unsigned,
        };
      } catch (e) {
        if (e instanceof PantaError) pantaFail(e, 'order');
        throw e;
      }
    },

    /** The wallet signed and the buy was sent: tell Panta the signature. */
    orderStatus,

    async confirmOrder(orderId: string, viewer: Viewer, signature: string) {
      const p = panta();
      const [o] = await db.select().from(predictionOrders).where(eq(predictionOrders.id, orderId));
      if (!o || o.userId !== viewer.id) fail(404, 'no_order', 'no such order');
      if (o.status === 'built' && o.pantaOrderId) {
        try {
          await p.orderSubmit({ orderId: o.pantaOrderId, signature, wallet: o.wallet });
        } catch (e) {
          pantaFail(e, 'submit');
        }
        await db
          .update(predictionOrders)
          .set({ status: 'submitted', signature, updatedAt: clock() })
          .where(eq(predictionOrders.id, o.id));
      }
      return orderStatus(orderId, viewer);
    },

    /** This person's bets (from Panta, for their wallet; only markets made here) and the markets they made. */
    async mine(viewer: Viewer) {
      const wallet = await d.wallets.of(viewer.id);
      const created = await db
        .select()
        .from(predictionMarkets)
        .where(and(eq(predictionMarkets.creatorId, viewer.id), eq(predictionMarkets.state, 'registered')))
        .orderBy(asc(predictionMarkets.createdAt));
      const createdViews = await viewsOf(await Promise.all(created.map(fresh)), viewer.id);
      let positions: Array<{
        market: MarketView;
        side: 'yes' | 'no';
        shares: string;
        claimable: boolean;
        claimed: boolean;
      }> = [];
      if (wallet && d.panta) {
        const held = await d.panta.positions(wallet).catch((e) => {
          d.log.warn({ err: String(e) }, 'positions');
          return [];
        });
        const ids = [...new Set(held.map((h) => h.marketId))];
        const rows = ids.length
          ? await db.select().from(predictionMarkets).where(inArray(predictionMarkets.pantaId, ids))
          : [];
        const byPanta = new Map(rows.map((r) => [r.pantaId!, r]));
        const refreshed = await Promise.all(rows.map(fresh));
        const views = new Map(
          (await viewsOf(refreshed, viewer.id)).map((v) => [refreshed.find((r) => r.id === v.id)!.pantaId!, v]),
        );
        positions = held
          .filter((h) => byPanta.has(h.marketId))
          .map((h) => ({
            market: views.get(h.marketId)!,
            side: h.side,
            shares: String(h.shares),
            claimable: h.claimable,
            claimed: h.claimed,
          }));
      }
      return {
        wallet,
        positions,
        created: createdViews.map((market) => ({ market, feesUsd: null as string | null })),
      };
    },

    /** Claim winnings: the unsigned transaction (it takes nothing out of the wallet). */
    async claim(marketId: string, viewer: Viewer) {
      const p = panta();
      const row = await rowById(marketId);
      if (!row.pantaId) fail(409, 'not_open', 'this market is not open yet');
      const wallet = await d.wallets.of(viewer.id);
      if (!wallet) fail(409, 'wallet_needed', 'register the Solana wallet you bet from');
      try {
        const b = await p.claimBuild({ wallet: wallet!, marketId: row.pantaId });
        return {
          shares: String(b.winningShares ?? '0'),
          tx: tx(wallet!, b.recentBlockhash, b.instructions.map(ixOf), 0n, 'claim'),
        };
      } catch (e) {
        if (e instanceof PantaError) pantaFail(e, 'claim');
        throw e;
      }
    },

    /** Claim the creator fees of a market this person made: the unsigned transaction. */
    async claimFees(marketId: string, viewer: Viewer) {
      const p = panta();
      const row = await rowById(marketId);
      if (!row.pantaId || row.creatorId !== viewer.id)
        fail(403, 'not_yours', 'only the person who made a market claims its fees');
      const wallet = await d.wallets.of(viewer.id);
      if (!wallet || wallet !== row.creatorWallet)
        fail(409, 'wallet_needed', 'claim from the wallet that made the market');
      try {
        const b = await p.creatorFeesBuild({ wallet: wallet!, marketId: row.pantaId });
        return {
          feesUsd: fromBase(BigInt(b.claimableFeesUsdc ?? '0')),
          tx: tx(wallet!, b.recentBlockhash, b.instructions.map(ixOf), 0n, 'fees'),
        };
      } catch (e) {
        if (e instanceof PantaError) pantaFail(e, 'fees');
        throw e;
      }
    },

    /** after a claim was sent: read the market again (the prices and the position follow the chain) */
    async claimed(marketId: string): Promise<void> {
      await refresh(await rowById(marketId)).catch(() => undefined);
    },

    /** Once a minute: keep open markets fresh, tell people when one resolves, and drop attempts that never landed. */
    async sweep(): Promise<{ read: number; dropped: number }> {
      if (!d.panta) return { read: 0, dropped: 0 };
      const now = clock();
      const rows = await db
        .select()
        .from(predictionMarkets)
        .where(
          and(
            eq(predictionMarkets.state, 'registered'),
            isNull(predictionMarkets.outcome),
            or(isNull(predictionMarkets.syncedAt), lt(predictionMarkets.syncedAt, now - 60_000)),
          ),
        )
        .orderBy(asc(predictionMarkets.syncedAt))
        .limit(40);
      let read = 0;
      for (const r of rows) {
        await refresh(r)
          .then(() => read++)
          .catch((e) => d.log.warn({ err: String(e), market: r.id }, 'market sync'));
      }
      /* a create whose browser went away after sending: tell Panta now, while its session lasts (about 5 minutes) */
      const stranded = await db
        .select()
        .from(predictionMarkets)
        .where(
          and(
            eq(predictionMarkets.state, 'built'),
            isNotNull(predictionMarkets.signature),
            gt(predictionMarkets.updatedAt, now - 10 * 60_000),
          ),
        )
        .limit(20);
      for (const r of stranded)
        await register(r)
          .then((x) => refresh(x))
          .then(() => read++)
          .catch(async (e) => {
            /* not seen yet: try again next minute; anything else will not get better */
            if (e instanceof PantaError && e.code === 'TX_NOT_FOUND') return;
            d.log.warn({ err: String(e), market: r.id }, 'market recovery');
            await db
              .update(predictionMarkets)
              .set({ state: 'failed', updatedAt: now })
              .where(eq(predictionMarkets.id, r.id));
          });
      const dropped = await db
        .update(predictionMarkets)
        .set({ state: 'failed', updatedAt: now })
        .where(
          and(
            inArray(predictionMarkets.state, ['quoted', 'built']),
            lt(predictionMarkets.updatedAt, now - 60 * 60_000),
          ),
        )
        .returning({ id: predictionMarkets.id });
      return { read, dropped: dropped.length };
    },
  };
}
export type Predictions = ReturnType<typeof createPredictions>;
