// Callout's points on the server (seam 4): the Edge log, Rating, season points, the boards and the coin wallet, by the
// founder's rules (rules.ts). Everything a person earns is written here and nowhere else; the screens only show it.
//
// What feeds it now: paper trades with a stop and a take (the paper desk). Bouts (seam 5) and calls (seam 3) join later
// through the same `start` / `settle`.
import type { Board, PaperTrade, PointsStanding, Wallet } from '@earnduel/contract';
import { and, desc, eq, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { coinLedger, coinWallets, edgeItems, profiles, userBadges, users } from '../../db/schema';
import { fail } from '../../core/errors';
import { excludedFromBoards } from './exclusions';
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

export interface PointsDeps {
  db: Db;
  clock: () => number;
  /** Callout Season 1's first moment (CALLOUT_SEASON_START); null: pre-season */
  seasonStart: number | null;
}

export function createPoints(d: PointsDeps) {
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

  /** the wallet, made on first sight; the sign-up coins once the email is verified (coin rule 5) */
  async function ensureWallet(userId: string) {
    await d.db.insert(coinWallets).values({ userId }).onConflictDoNothing();
    const [u] = await d.db.select({ ok: users.emailVerified }).from(users).where(eq(users.id, userId));
    if (u?.ok) await move(userId, COINS.signup, 'tap', 'Welcome coins', 'signup');
  }

  /** one coin move: the ledger row and the balance together; a `ref` makes it happen once. Returns whether it moved. */
  async function move(userId: string, amt: number, kind: string, label: string, ref: string | null = null) {
    return d.db.transaction(async (tx) => {
      const ins = await tx
        .insert(coinLedger)
        .values({ userId, amt, kind, label, ref, at: d.clock() })
        .onConflictDoNothing()
        .returning({ id: coinLedger.id });
      if (!ins.length) return false;
      await tx
        .update(coinWallets)
        .set({ balance: sql`${coinWallets.balance} + ${amt}` })
        .where(eq(coinWallets.userId, userId));
      return true;
    });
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
      dailyNext: dailyAmount(done ? w!.streak : nextStreak(w!.lastDay, w!.streak, today)),
      ceil: COINS.ceil,
      owned: w!.owned,
      log,
      at: now,
    };
  }

  /** the daily bonus: once a UTC day; none at or above 20,000 (the day is used up); a missed day restarts the streak */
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
      const amt = dailyAmount(streak);
      await move(userId, amt, 'tap', `Daily bonus · day ${streak}`, 'daily:' + day);
      await d.db.update(coinWallets).set({ lastDay: day, streak }).where(eq(coinWallets.userId, userId));
      return { paid: amt, wallet: await readWallet(userId) };
    });
  }

  /** buy from his shop: the price comes off in one checked update (never below zero) */
  function buy(userId: string, item: ShopItem) {
    return serial(userId, async () => {
      await ensureWallet(userId);
      if (!Object.hasOwn(SHOP, item)) fail(400, 'no_item', 'no such item');
      const it = SHOP[item];
      const done = await d.db.transaction(async (tx) => {
        const up = await tx
          .update(coinWallets)
          .set({
            balance: sql`${coinWallets.balance} - ${it.price}`,
            /* `item` is one of the shop's four keys (checked by the contract and SHOP), so it is safe as a literal path */
            owned: sql`jsonb_set(${coinWallets.owned}, ${sql.raw(`'{${item}}'`)}, (coalesce(${coinWallets.owned}->>${item}, '0')::int + 1)::text::jsonb)`,
          })
          .where(and(eq(coinWallets.userId, userId), gte(coinWallets.balance, it.price)))
          .returning({ b: coinWallets.balance });
        if (!up.length) return false;
        await tx
          .insert(coinLedger)
          .values({ userId, amt: -it.price, kind: 'spend', label: `Spent · ${it.name}`, at: d.clock() });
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
    o: { callId: string; tradeId: string; title: string; line: EdgeLine; t: number },
  ) {
    return serial(userId, async () => {
      const ref = 'call:' + o.callId;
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

  /** A bout's coins (his `coinsBoutStart` / `coinsBoutEnd`, coin rules 1 to 14). Every move happens once (its ref). */
  const boutCoins = {
    /** take the stake (at most what you have); null when you have less than the minimum */
    hold(userId: string, boutId: string, title: string, stake: number) {
      return serial(userId, async () => {
        await ensureWallet(userId);
        const [w] = await d.db.select().from(coinWallets).where(eq(coinWallets.userId, userId));
        if (!w || w.balance < Math.min(stake, 100)) return null;
        const s = Math.min(stake, w.balance);
        await move(userId, -s, 'stake', `Stake · ${title}`, 'stake:' + boutId);
        return s;
      });
    },
    /** the bout ended: the stake after the 2% burn, moved by stake × Edge ÷ 100 when it counted (never below zero); left
     *  early with no Edge: lost; no Edge: the stake after the burn back. Then the prize. Returns the net. */
    settle(
      userId: string,
      boutId: string,
      title: string,
      o: { staked: number; edge: number | null; left: boolean; prize: number },
    ) {
      return serial(userId, async () => {
        const net0 = o.staked - Math.round(o.staked * COINS.burnEntry);
        const back = o.edge != null ? Math.max(0, net0 + Math.round((o.staked * o.edge) / 100)) : o.left ? 0 : net0;
        if (back) await move(userId, back, 'stake', `Stake back · ${title}`, 'back:' + boutId);
        if (o.prize) await move(userId, o.prize, 'prize', `Prize · ${title}`, 'prize:' + boutId);
        return back + o.prize - o.staked;
      });
    },
    /** a cancelled bout: the whole stake back, the burn included (coin rule 11) */
    refund(userId: string, boutId: string, title: string, staked: number) {
      return serial(userId, () => move(userId, staked, 'stake', `Refund · ${title}`, 'refund:' + boutId));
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
    boutPoints,
    boutCoins,
    /** a coin move from another part (Live predictions): the ledger row and the balance together, once per ref; a spend
     *  never goes below zero. Returns whether it moved. */
    coinMove: (userId: string, amt: number, kind: string, label: string, ref: string | null = null) =>
      serial(userId, async () => {
        await ensureWallet(userId);
        if (amt < 0) {
          const [w] = await d.db.select().from(coinWallets).where(eq(coinWallets.userId, userId));
          if (!w || w.balance < -amt) return false;
        }
        return move(userId, amt, kind, label, ref);
      }),
  };
}
export type Points = ReturnType<typeof createPoints>;
