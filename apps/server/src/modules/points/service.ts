// Callout's points on the server (seam 4): the Edge log, Rating, season points, the boards and the coin wallet, by the
// founder's rules (rules.ts). Everything a person earns is written here and nowhere else; the screens only show it.
//
// What feeds it now: paper trades with a stop and a take (the paper desk). Bouts (seam 5) and calls (seam 3) join later
// through the same `start` / `settle`.
import type { Board, PaperTrade, PointsStanding, Wallet } from '@earnduel/contract';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { coinLedger, coinWallets, edgeItems, profiles, userBadges, users } from '../../db/schema';
import { fail } from '../../core/errors';
import { excludedFromBoards } from './exclusions';
import { BOOK, createBooks, type Move, type Tx } from './books';
import {
  COINS,
  DAY_MS,
  EDGE,
  RATE,
  SHOP,
  dailyAmount,
  edgeAt,
  luckOf,
  nextStreak,
  rateOf,
  seasonAt,
  spEdge,
  utcDay,
  type EdgeLine,
  type Rating,
  type ShopItem,
} from './rules';

/** how a trade ended, as his Rating sheet says it */
const WHY: Record<string, string> = {
  tp: 'Target hit',
  sl: 'Stopped',
  analyst: 'Closed with the analyst',
  manual: 'Closed by you',
  liq: 'Liquidated',
};
const LOG = 50;

export type { Tx } from './books';

export interface PointsDeps {
  db: Db;
  clock: () => number;
  /** Callout Season 1's first moment (CALLOUT_SEASON_START); null: pre-season */
  seasonStart: number | null;
  /** Play's weekly budget (ED_PM_WEEKLY_BUDGET): the Monday top-up fills it to this; default 100,000 */
  playWeekly?: number;
}

/** A coin move from another part, as before: a positive amount to the person, a negative one from them. Without `game`
 *  the other side is Play. With `game` (`call:<id>`) the coins go into or come out of that game's account, and `fee`
 *  (paid out of the game beside the person's share) follows the fee rule. */
export interface CoinMoveOpts {
  game?: string;
  fee?: number;
}

export function createPoints(d: PointsDeps) {
  const books = createBooks(d.clock);
  const playWeekly = d.playWeekly ?? BOOK.playWeekly;
  const season = (t = d.clock()) => seasonAt(t, d.seasonStart ?? Number.POSITIVE_INFINITY);
  /* one person's slot decisions and coin moves happen one at a time (two orders at once cannot both take the third slot) */
  const chains = new Map<string, Promise<unknown>>();
  function serial<T>(userId: string, f: () => Promise<T>): Promise<T> {
    const prev = chains.get(userId) ?? Promise.resolve();
    const next = prev.then(f, f);
    const tail = next.catch(() => undefined);
    chains.set(userId, tail);
    void tail.then(() => {
      if (chains.get(userId) === tail) chains.delete(userId);
    });
    return next;
  }

  /** scored slots of `kind` used on the UTC day of `t` (trades and calls share the three) */
  async function slotsUsed(userId: string, kinds: string[], t: number) {
    const day0 = utcDay(t) * DAY_MS;
    const [r] = await d.db
      .select({ n: sql<number>`count(*)::int` })
      .from(edgeItems)
      .where(
        and(
          eq(edgeItems.userId, userId),
          inArray(edgeItems.kind, kinds),
          eq(edgeItems.scored, true),
          gte(edgeItems.startedAt, day0),
          lt(edgeItems.startedAt, day0 + DAY_MS),
        ),
      );
    return r?.n ?? 0;
  }

  /* ---------------- the Edge log ---------------- */

  /** A paper trade opened: with a stop and a take (and not a copy of someone's call) it is scored on its line, taking one
   *  of the day's three slots if one is free (his `edgeTag`). Returns how it is scored, or null. */
  function tradeOpened(userId: string, x: PaperTrade): Promise<PaperTrade['eg']> {
    if (x.meta.call || x.take == null || x.stop == null) return Promise.resolve(null);
    const line: EdgeLine = { entry: x.entry, tp: x.take, sl: x.stop };
    return serial(userId, async () => {
      const scored = (await slotsUsed(userId, ['trade', 'call'], x.openedAt)) < EDGE.cap;
      await d.db
        .insert(edgeItems)
        .values({
          ref: 'trade:' + x.id,
          userId,
          kind: 'trade',
          title: `${x.sym} ${x.side}`,
          sub: null,
          line,
          scored,
          startedAt: x.openedAt,
          lk: luckOf(line),
        })
        .onConflictDoNothing();
      return { scored, edge: null, line };
    });
  }

  /** A paper trade closed: its Edge at the exit (his `edgeSettle`). */
  async function tradeClosed(userId: string, x: PaperTrade): Promise<PaperTrade['eg']> {
    const [it] = await d.db
      .select()
      .from(edgeItems)
      .where(eq(edgeItems.ref, 'trade:' + x.id));
    if (!it || it.userId !== userId || x.exit == null) return null;
    if (it.edge != null) return { scored: it.scored, edge: it.edge, line: it.line as EdgeLine };
    const edge = edgeAt(it.line as EdgeLine, x.exit);
    await d.db
      .update(edgeItems)
      .set({ edge, sub: WHY[x.why ?? 'manual'] ?? 'Closed', settledAt: x.closedAt ?? d.clock() })
      .where(eq(edgeItems.ref, it.ref));
    return { scored: it.scored, edge, line: it.line as EdgeLine };
  }

  /** how the trades of a person are scored, for their account view */
  async function tradeEdges(userId: string, ids: string[]) {
    if (!ids.length) return new Map<string, NonNullable<PaperTrade['eg']>>();
    const rows = await d.db
      .select({ ref: edgeItems.ref, scored: edgeItems.scored, edge: edgeItems.edge, line: edgeItems.line })
      .from(edgeItems)
      .where(
        and(
          eq(edgeItems.userId, userId),
          inArray(
            edgeItems.ref,
            ids.map((i) => 'trade:' + i),
          ),
        ),
      );
    return new Map(rows.map((r) => [r.ref.slice(6), { scored: r.scored, edge: r.edge, line: r.line as EdgeLine }]));
  }

  /* ---------------- Rating, season points, boards ---------------- */

  /** everyone's settled, scored items of the last 180 days, by person */
  async function scoredItems(userId?: string) {
    const rows = await d.db
      .select({
        userId: edgeItems.userId,
        edge: edgeItems.edge,
        lk: edgeItems.lk,
        sp: edgeItems.sp,
        t: edgeItems.settledAt,
      })
      .from(edgeItems)
      .where(
        and(
          eq(edgeItems.scored, true),
          isNotNull(edgeItems.settledAt),
          gte(edgeItems.settledAt, d.clock() - RATE.window * DAY_MS),
          ...(userId ? [eq(edgeItems.userId, userId)] : []),
        ),
      );
    const by = new Map<string, Array<{ edge: number | null; lk: number; sp: number | null; t: number }>>();
    for (const r of rows) {
      const list = by.get(r.userId) ?? [];
      list.push({ edge: r.edge, lk: r.lk ?? 0, sp: r.sp, t: r.t! });
      by.set(r.userId, list);
    }
    return by;
  }

  /** season points: every scored item settled this season, at its fixed points or by its Edge (nothing before Season 1) */
  function pointsOf(items: Array<{ edge: number | null; sp: number | null; t: number }>, s: ReturnType<typeof season>) {
    if (s.n === 0) return 0;
    return items.filter((x) => x.t >= s.t0 && x.t < s.t1).reduce((a, x) => a + (x.sp ?? spEdge(x.edge)), 0);
  }

  async function people() {
    const now = d.clock(),
      s = season(now);
    const by = await scoredItems();
    const ids = [...by.keys()];
    const prof = ids.length
      ? await d.db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            name: profiles.displayName,
            privacy: profiles.privacy,
          })
          .from(profiles)
          .where(inArray(profiles.userId, ids))
      : [];
    const pm = new Map(prof.map((p) => [p.userId, p]));
    return ids
      .filter((id) => pm.get(id)?.handle) // a person on a board has a handle
      .map((id) => {
        const p = pm.get(id)!;
        const items = by.get(id)!;
        return {
          userId: id,
          handle: p.handle,
          name: p.privacy === 'private' ? null : p.name,
          rating: rateOf(items, now) as Rating,
          points: pointsOf(items, s),
          /* the last seven days alone, rated the same way (his best-week card) */
          week: rateOf(
            items.filter((x) => x.t >= now - 7 * DAY_MS),
            now,
            EDGE.cap,
          ) as Rating,
        };
      });
  }

  /** his best-week card: among ranked analysts (the badge), the best average day Edge over the last seven days, with at
   *  least four active days in them; null when nobody qualifies */
  async function bestWeek(P: Person[]) {
    const ranked = P.filter((x) => x.rating.ranked && x.handle && x.week.days >= 4 && x.week.avg != null);
    if (!ranked.length) return null;
    const badged = new Set(
      (
        await d.db
          .select({ u: userBadges.userId })
          .from(userBadges)
          .where(
            and(
              eq(userBadges.badge, 'analyst'),
              inArray(
                userBadges.userId,
                ranked.map((x) => x.userId),
              ),
            ),
          )
      ).map((r) => r.u),
    );
    let best: Person | null = null;
    for (const x of ranked) if (badged.has(x.userId) && (!best || x.week.avg! > best.week.avg!)) best = x;
    return best ? { handle: best.handle!, name: best.name, avg: best.week.avg!, days: best.week.days } : null;
  }
  type Person = Awaited<ReturnType<typeof people>>[number];

  const sorts: Record<Board['tab'], (P: Person[]) => Person[]> = {
    skill: (P) => P.filter((x) => x.rating.ranked).sort((a, b) => b.rating.r! - a.rating.r!),
    season: (P) => P.filter((x) => x.points > 0).sort((a, b) => b.points - a.points),
    rising: (P) =>
      P.filter((x) => !x.rating.ranked).sort(
        (a, b) =>
          Math.min(b.rating.days, RATE.minDays) - Math.min(a.rating.days, RATE.minDays) ||
          (b.rating.r ?? -999) - (a.rating.r ?? -999),
      ),
  };

  /** everyone who may be shown on a board: all of them but the people an admin took off */
  async function onBoards(P: Person[]) {
    const off = await excludedFromBoards(d.db);
    return off.size ? P.filter((x) => !off.has(x.userId)) : P;
  }

  /** a person's season points, and their place on the season board (null: no points, or taken off the boards) */
  async function seasonStanding(userId: string) {
    const P = await people();
    const at = sorts.season(await onBoards(P)).findIndex((x) => x.userId === userId);
    return { points: P.find((x) => x.userId === userId)?.points ?? 0, rank: at >= 0 ? at + 1 : null };
  }

  async function boards(tab: Board['tab'], limit: number, offset: number, viewer: string | null): Promise<Board> {
    const all = await onBoards(await people());
    const list = sorts[tab](all);
    const row = (x: Person, i: number) => ({
      rank: tab === 'rising' ? null : i + 1,
      handle: x.handle,
      name: x.name,
      rating: x.rating,
      points: x.points,
      you: x.userId === viewer,
    });
    const mine = viewer ? list.findIndex((x) => x.userId === viewer) : -1;
    return {
      tab,
      season: season(),
      rows: list.slice(offset, offset + limit).map((x, i) => row(x, offset + i)),
      you: mine >= 0 ? row(list[mine]!, mine) : null,
      total: list.length,
      bestWeek: tab === 'skill' ? await bestWeek(all) : null,
    };
  }

  async function standing(userId: string): Promise<PointsStanding> {
    const now = d.clock(),
      s = season(now);
    const P = await people();
    const me = P.find((x) => x.userId === userId);
    const mine = (await scoredItems(userId)).get(userId) ?? [];
    const rating = rateOf(mine, now);
    const shown = await onBoards(P);
    const skill = sorts.skill(shown).findIndex((x) => x.userId === userId);
    const seasonList = sorts.season(shown).findIndex((x) => x.userId === userId);
    const log = await d.db
      .select()
      .from(edgeItems)
      .where(and(eq(edgeItems.userId, userId), isNotNull(edgeItems.settledAt), isNotNull(edgeItems.edge)))
      .orderBy(desc(edgeItems.settledAt))
      .limit(LOG);
    return {
      rating,
      skillRank: skill >= 0 ? skill + 1 : null,
      season: s,
      points: me ? me.points : pointsOf(mine, s),
      seasonRank: seasonList >= 0 ? seasonList + 1 : null,
      today: {
        calls: await slotsUsed(userId, ['trade', 'call'], now),
        bouts: await slotsUsed(userId, ['bout'], now),
        cap: EDGE.cap,
      },
      log: log.map((x) => ({
        kind: x.kind as 'trade' | 'call' | 'bout',
        title: x.title,
        sub: x.sub,
        edge: x.edge ?? 0,
        lk: x.lk,
        scored: x.scored,
        sp: x.sp,
        t: x.settledAt!,
      })),
      at: now,
    };
  }

  /* ---------------- coins ---------------- */

  /** the wallet, made on first sight; the sign-up coins from Rewards once the email is verified (coin rule 5) */
  async function ensureWallet(userId: string) {
    await d.db.insert(coinWallets).values({ userId }).onConflictDoNothing();
    const [u] = await d.db.select({ ok: users.emailVerified }).from(users).where(eq(users.id, userId));
    if (u?.ok)
      await post({
        from: 'rewards',
        to: userId,
        amt: COINS.signup,
        kind: 'tap',
        flow: 'source',
        label: 'Welcome coins',
        of: 'signup',
        ref: 'signup',
      }).catch(
        /* Rewards short: no welcome coins yet; asked again on the next look */
        () => false,
      );
  }

  /** one move in a transaction of its own (books.ts): whether it moved now ('done': its ref had moved already) */
  async function post(m: Move) {
    return (await d.db.transaction((tx) => books.post(tx, m))) === 'moved';
  }

  /** where a plain move from another part comes from or goes to: a game's account, or Play */
  function plain(
    userId: string,
    amt: number,
    kind: string,
    label: string,
    ref: string | null,
    o: CoinMoveOpts = {},
  ): Move {
    const other = o.game ?? 'play';
    return amt < 0
      ? { from: userId, to: other, amt: -amt, kind, flow: o.game ? 'transfer' : 'sink', label, ref, of: o.game ?? null }
      : { from: other, to: userId, amt, kind, flow: o.game ? 'transfer' : 'source', label, ref, of: o.game ?? null };
  }
  /** a plain move and, from a game, its fee, in the caller's transaction ('short': the person had too few coins) */
  async function plainIn(
    tx: Tx,
    userId: string,
    amt: number,
    kind: string,
    label: string,
    ref: string | null,
    o: CoinMoveOpts = {},
  ) {
    const r = await books.post(tx, plain(userId, amt, kind, label, ref, o));
    if (r === 'moved' && o.game && o.fee && o.fee > 0)
      await books.fee(tx, o.game, o.fee, {
        label: 'Fee · ' + label,
        of: o.game,
        ref: ref ? `fee:${userId}:${ref}` : null,
      });
    return r;
  }

  /** the wallet as it is now: the queue's own steps read it without queuing again */
  async function wallet(userId: string): Promise<Wallet> {
    await serial(userId, () => ensureWallet(userId));
    return readWallet(userId);
  }
  async function readWallet(userId: string): Promise<Wallet> {
    const now = d.clock();
    const [w] = await d.db.select().from(coinWallets).where(eq(coinWallets.userId, userId));
    const log = await d.db
      .select({ amt: coinLedger.amt, kind: coinLedger.kind, label: coinLedger.label, at: coinLedger.at })
      .from(coinLedger)
      .where(eq(coinLedger.userId, userId))
      .orderBy(desc(coinLedger.at), desc(coinLedger.id))
      .limit(LOG);
    const today = utcDay(now);
    const done = w!.lastDay === today;
    return {
      balance: w!.balance,
      streak: w!.streak,
      dailyDone: done,
      dailyNext: await dailyNow(dailyAmount(done ? w!.streak : nextStreak(w!.lastDay, w!.streak, today)), now),
      ceil: COINS.ceil,
      owned: w!.owned,
      log,
      at: now,
    };
  }

  /** a daily bonus as Rewards can pay it now: all of it, unless Rewards runs low mid-week (then in proportion) */
  async function dailyNow(amt: number, t: number) {
    const r = await books.rewardsShare(d.db, t);
    return Math.max(0, Math.min(r.balance, Math.floor(amt * r.factor)));
  }

  /** the daily bonus, from Rewards: once a UTC day; none at or above 20,000 (the day is used up); a missed day restarts
   *  the streak */
  function claimDaily(userId: string) {
    return serial(userId, async () => {
      await ensureWallet(userId);
      const day = utcDay(d.clock());
      const [w] = await d.db.select().from(coinWallets).where(eq(coinWallets.userId, userId));
      if (w!.lastDay === day) fail(409, 'daily_taken', 'Daily bonus already taken today');
      if (w!.balance >= COINS.ceil) {
        await d.db.update(coinWallets).set({ lastDay: day }).where(eq(coinWallets.userId, userId));
        return { paid: 0, wallet: await readWallet(userId) };
      }
      const streak = nextStreak(w!.lastDay, w!.streak, day);
      const amt = await dailyNow(dailyAmount(streak), d.clock());
      await post({
        from: 'rewards',
        to: userId,
        amt,
        kind: 'tap',
        flow: 'source',
        label: `Daily bonus · day ${streak}`,
        of: 'daily',
        ref: 'daily:' + day,
      });
      await d.db.update(coinWallets).set({ lastDay: day, streak }).where(eq(coinWallets.userId, userId));
      return { paid: amt, wallet: await readWallet(userId) };
    });
  }

  /** buy from his shop: the price comes off in one checked update (never below zero); the whole price is a fee (half
   *  Treasury, half Burned) */
  function buy(userId: string, item: ShopItem) {
    return serial(userId, async () => {
      await ensureWallet(userId);
      if (!Object.hasOwn(SHOP, item)) fail(400, 'no_item', 'no such item');
      const it = SHOP[item];
      const done = await d.db.transaction(async (tx) => {
        const paid = await books.fee(tx, userId, it.price, {
          label: `Spent · ${it.name}`,
          of: 'shop:' + item,
          kind: 'spend',
        });
        if (paid !== 'moved') return false;
        await tx
          .update(coinWallets)
          .set({
            /* `item` is one of the shop's four keys (checked by the contract and SHOP), so it is safe as a literal path */
            owned: sql`jsonb_set(${coinWallets.owned}, ${sql.raw(`'{${item}}'`)}, (coalesce(${coinWallets.owned}->>${item}, '0')::int + 1)::text::jsonb)`,
          })
          .where(eq(coinWallets.userId, userId));
        return true;
      });
      if (!done) fail(409, 'not_enough', 'Not enough coins');
      return readWallet(userId);
    });
  }

  /* ---------------- analysts' calls (seam 3) ---------------- */

  /** one person's Rating now (an analyst's, shown on their calls) */
  async function ratingOf(userId: string): Promise<Rating> {
    const items = (await scoredItems(userId)).get(userId) ?? [];
    return rateOf(items, d.clock()) as Rating;
  }

  /** You said why: the call is now the thing that is scored (his `edgeCallPosted`). A trade that already had a line hands
   *  its Edge item over, slot and all, so a loss so far is not wiped; a trade with no line starts the call at the price
   *  now and takes one of the day's three slots (shared with trades) if one is free. Returns whether it counts. */
  function callPosted(
    userId: string,
    o: { callId: string; tradeId: string; title: string; line: EdgeLine; t: number; practice?: boolean },
  ) {
    return serial(userId, async () => {
      const ref = 'call:' + o.callId;
      /* a call on a practice market (equities, commodities, RWA and the rest beside Perps): posted and settled like any
         other, but never scored: no slot, no Edge in the Rating, no season points */
      if (o.practice) {
        await d.db
          .insert(edgeItems)
          .values({
            ref,
            userId,
            kind: 'call',
            title: o.title,
            sub: null,
            line: o.line,
            scored: false,
            startedAt: o.t,
            lk: luckOf(o.line),
          })
          .onConflictDoNothing();
        return false;
      }
      const [had] = await d.db
        .select()
        .from(edgeItems)
        .where(eq(edgeItems.ref, 'trade:' + o.tradeId));
      if (had && had.userId === userId && had.settledAt == null) {
        await d.db.update(edgeItems).set({ ref, kind: 'call', title: o.title }).where(eq(edgeItems.ref, had.ref));
        return had.scored;
      }
      const scored = (await slotsUsed(userId, ['trade', 'call'], o.t)) < EDGE.cap;
      await d.db
        .insert(edgeItems)
        .values({
          ref,
          userId,
          kind: 'call',
          title: o.title,
          sub: null,
          line: o.line,
          scored,
          startedAt: o.t,
          lk: luckOf(o.line),
        })
        .onConflictDoNothing();
      return scored;
    });
  }
  /** A call settled: its Edge at the exit price on its line, fixed once. Returns the Edge (null: not ours to score). */
  async function callSettled(userId: string, callId: string, o: { exit: number; sub: string; at: number }) {
    const [it] = await d.db
      .select()
      .from(edgeItems)
      .where(eq(edgeItems.ref, 'call:' + callId));
    if (!it || it.userId !== userId) return null;
    if (it.edge != null) return it.edge;
    const edge = edgeAt(it.line as EdgeLine, o.exit);
    await d.db.update(edgeItems).set({ edge, sub: o.sub, settledAt: o.at }).where(eq(edgeItems.ref, it.ref));
    return edge;
  }

  /* ---------------- bouts (seam 5) ---------------- */

  /** one row per player per bout: the ref carries the player (it is the table's key, so a bare bout id kept only the first
   *  player's row and left everyone else with no Edge and no season points) */
  const boutRef = (boutId: string, userId: string) => `bout:${boutId}:${userId}`;
  /** what each of these players got from a bout, once it is placed: season points, and whether it was a scored slot
   *  (false: practice, which pays nothing) */
  async function boutPoints(boutId: string, userIds: string[]) {
    const out = new Map<string, { sp: number; scored: boolean }>();
    if (!userIds.length) return out;
    const rows = await d.db
      .select()
      .from(edgeItems)
      .where(
        inArray(
          edgeItems.ref,
          userIds.map((u) => boutRef(boutId, u)),
        ),
      );
    for (const r of rows) if (r.settledAt != null) out.set(r.userId, { sp: r.sp ?? 0, scored: r.scored });
    return out;
  }

  /** A bout starts with you seated: it takes one of the day's three bout slots if one is free (his `edgeBoutStart`). */
  function boutStarted(userId: string, boutId: string, title: string, t: number) {
    return serial(userId, async () => {
      const scored = (await slotsUsed(userId, ['bout'], t)) < EDGE.cap;
      await d.db
        .insert(edgeItems)
        .values({
          ref: boutRef(boutId, userId),
          userId,
          kind: 'bout',
          title,
          sub: null,
          line: null,
          scored,
          startedAt: t,
        })
        .onConflictDoNothing();
      return scored;
    });
  }
  /** A bout is placed: its Edge (null: no round counted), its luck and its season points, fixed now (his
   *  `edgeBoutDone`: a solo session pays 0 to 10 by Edge, a bout by place plus 5; practice pays nothing). */
  async function boutSettled(userId: string, boutId: string, o: { edge: number | null; counted: number; sp: number }) {
    const [it] = await d.db
      .select()
      .from(edgeItems)

      .where(eq(edgeItems.ref, boutRef(boutId, userId)));
    if (!it || it.userId !== userId || it.settledAt != null) return it?.scored ?? false;
    await d.db
      .update(edgeItems)
      .set({
        edge: o.edge,
        lk: o.counted ? 2500 / o.counted : null,
        sp: it.scored && o.edge != null ? o.sp : 0,
        sub: o.counted ? `${o.counted} round${o.counted > 1 ? 's' : ''} scored` : 'No round counted',
        settledAt: d.clock(),
      })
      .where(eq(edgeItems.ref, it.ref));
    return it.scored;
  }

  /** A bout stopped before its last bell, for someone who did not cause it: it leaves no Edge entry and uses no day's
   *  slot. Nothing once the bout has been placed. */
  function boutCancelled(userId: string, boutId: string) {
    return serial(userId, () =>
      d.db.delete(edgeItems).where(and(eq(edgeItems.ref, boutRef(boutId, userId)), isNull(edgeItems.settledAt))),
    );
  }

  /** A bout's coins (his `coinsBoutStart` / `coinsBoutEnd`, coin rules 1 to 14; docs/COINS.md section 4). The stakes
   *  sit in the bout's own account (`bout:<id>`) while it runs. Every move happens once (its ref). */
  const boutCoins = {
    /** take the stake (at most what you have) into the bout; null when you have less than the minimum */
    hold(userId: string, boutId: string, title: string, stake: number) {
      return serial(userId, async () => {
        await ensureWallet(userId);
        const [w] = await d.db.select().from(coinWallets).where(eq(coinWallets.userId, userId));
        if (!w || w.balance < Math.min(stake, 100)) return null;
        const s = Math.min(stake, w.balance);
        const r = await d.db.transaction((tx) =>
          books.post(tx, {
            from: userId,
            to: 'bout:' + boutId,
            amt: s,
            kind: 'stake',
            flow: 'transfer',
            label: `Stake · ${title}`,
            of: 'bout:' + boutId,
            ref: 'stake:' + boutId,
          }),
        );
        return r === 'short' ? null : s;
      });
    },
    /** the bout ended: the 2% fee (half Treasury, half Burned), then the stake less the fee moved by stake × Edge ÷ 100
     *  when it counted (never below zero); left early with no Edge: lost; no Edge: the stake less the fee back. The
     *  difference comes from or goes to Play; the prize is from Play. All in one transaction. Returns the net. */
    settle(
      userId: string,
      boutId: string,
      title: string,
      o: { staked: number; edge: number | null; left: boolean; prize: number },
    ) {
      return serial(userId, async () => {
        const fee = Math.round(o.staked * COINS.burnEntry);
        const net0 = o.staked - fee;
        const back = o.edge != null ? Math.max(0, net0 + Math.round((o.staked * o.edge) / 100)) : o.left ? 0 : net0;
        const game = 'bout:' + boutId,
          of = game;
        await d.db.transaction(async (tx) => {
          if (o.staked > 0) {
            const first = await books.fee(tx, game, fee, {
              label: `Stake fee · ${title}`,
              of,
              ref: `bfee:${boutId}:${userId}`,
            });
            if (first === 'done') return;
            /* the result: the player's own stake less the fee is in the bout; Play adds a gain or takes a loss */
            if (back > net0)
              await books.post(tx, {
                from: 'play',
                to: game,
                amt: back - net0,
                kind: 'result',
                flow: 'source',
                label: `Result · ${title}`,
                of,
                ref: `bwin:${boutId}:${userId}`,
              });
            else if (net0 > back)
              await books.post(tx, {
                from: game,
                to: 'play',
                amt: net0 - back,
                kind: 'result',
                flow: 'sink',
                label: `Result · ${title}`,
                of,
                ref: `bloss:${boutId}:${userId}`,
              });
            if (back)
              await books.post(tx, {
                from: game,
                to: userId,
                amt: back,
                kind: 'stake',
                flow: 'transfer',
                label: `Stake back · ${title}`,
                of,
                ref: 'back:' + boutId,
              });
          }
          if (o.prize)
            await books.post(tx, {
              from: 'play',
              to: userId,
              amt: o.prize,
              kind: 'prize',
              flow: 'source',
              label: `Prize · ${title}`,
              of,
              ref: 'prize:' + boutId,
            });
        });
        return back + o.prize - o.staked;
      });
    },
    /** a cancelled bout: the whole stake back, the fee included (coin rule 11) */
    refund(userId: string, boutId: string, title: string, staked: number) {
      return serial(
        userId,
        async () =>
          (await d.db.transaction((tx) =>
            books.post(tx, {
              from: 'bout:' + boutId,
              to: userId,
              amt: staked,
              kind: 'stake',
              flow: 'transfer',
              label: `Refund · ${title}`,
              of: 'bout:' + boutId,
              ref: 'refund:' + boutId,
            }),
          )) === 'moved',
      );
    },
    /** a room's prize pool: 60% of last week's destroyed coins shared over last week's bouts, rounded to 10, never under
     *  100 (his `roomPool`), from the ledger's real figures */
    async pool() {
      const since = d.clock() - 7 * DAY_MS;
      const [r] = await d.db
        .select({
          removed: sql<number>`coalesce(-sum(case when ${coinLedger.kind} in ('stake', 'spend') then ${coinLedger.amt} else 0 end), 0)::int`,
          bouts: sql<number>`count(distinct case when ${coinLedger.ref} like 'back:%' then ${coinLedger.ref} end)::int`,
        })
        .from(coinLedger)
        .where(gte(coinLedger.at, since));
      const removed = Math.max(0, r?.removed ?? 0),
        rooms = Math.max(1, r?.bouts ?? 0);
      return Math.max(100, Math.round((removed * 0.6) / rooms / 10) * 10);
    },
  };

  return {
    tradeOpened,
    tradeClosed,
    tradeEdges,
    standing,
    boards,
    seasonStanding,
    /** every person with a scored item, excluded or not (the admin area's season view) */
    people,
    wallet,
    claimDaily,
    buy,
    season,
    ratingOf,
    callPosted,
    callSettled,
    boutStarted,
    boutSettled,
    boutCancelled,
    boutPoints,
    boutCoins,
    /** For a part whose coin move must happen inside its own transaction (coin predictions: the market, the position and
     *  the ledger together). Run the whole transaction in the person's turn, so no other move of theirs runs beside it. */
    coinTurn: <T>(userId: string, f: () => Promise<T>) =>
      serial(userId, async () => {
        await ensureWallet(userId);
        return f();
      }),
    /** one move inside the caller's transaction, once per ref; a spend never goes below zero (false: nothing moved) */
    async coinMoveIn(tx: Tx, userId: string, amt: number, kind: string, label: string, ref: string, o?: CoinMoveOpts) {
      return (await plainIn(tx, userId, amt, kind, label, ref, o)) !== 'short';
    },
    /** a coin move from another part (calls): the ledger row and the balance together, once per ref; a spend never goes
     *  below zero. Returns whether it moved. */
    coinMove: (userId: string, amt: number, kind: string, label: string, ref: string | null = null, o?: CoinMoveOpts) =>
      serial(userId, async () => {
        await ensureWallet(userId);
        return (await d.db.transaction((tx) => plainIn(tx, userId, amt, kind, label, ref, o))) === 'moved';
      }),
    /** a finished game (a call): what its account still holds goes back to Play */
    gameClose: (game: string, label: string) => d.db.transaction((tx) => books.close(tx, game, label)),
    /** the books themselves (books.ts): the house's moves, the jobs, the admin's figures */
    books,
    /** the Monday top-up (Play to its weekly budget) */
    topUp: () => books.topUp(d.db, playWeekly),
    /** the snapshot of yesterday (UTC) */
    snapshot: () => books.snapshot(d.db, utcDay(d.clock()) - 1),
    /** Play is too low to seed a new prediction market of `seed` coins */
    playLow: (seed: number) => books.playLow(d.db, seed, playWeekly),
  };
}
export type Points = ReturnType<typeof createPoints>;
