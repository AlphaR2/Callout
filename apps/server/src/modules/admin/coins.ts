// The admin area's coin books, read only: what moved, what is in circulation, who holds most, whether every wallet equals
// its ledger and all accounts together hold the 10B, who claims the daily bonus in a way worth a look, one person's
// ledger, the ledger as CSV, and the Token view (docs/COINS.md sections 5 and 6: the supply split, paid out against
// burned, the coin index, the holders' spread, the pools and this week's top-ups). Nothing here moves a coin or makes a
// wallet (modules/points/books.ts is the only writer). None of this is ever shown to users.
import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import {
  COIN_FLOWS,
  EXPORT_CAP,
  type AdminCoinToken,
  type AdminCoins,
  type AdminExportQuery,
  type AdminPersonCoins,
} from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { bouts, coinDays, coinLedger, coinWallets, coinWeeks, profiles, users } from '../../db/schema';
import { BOOK, SUPPLY, createBooks, mondayOf } from '../points/books';
import { COINS, DAY_MS, utcDay } from '../points/rules';
import { csvStream, dayRange } from './csv';
import { sharedAddresses } from './shared-address';

const PAGE = 20;
const TOP = 10;
const LIST = 100;
/** a daily bonus within this many days counts as a recent claim */
const RECENT_DAYS = 7;
/** a ledger ref that names the bout it belongs to */
const BOUT_REF = /^(?:stake|back|prize|refund):(.+)$/;

const dayText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const monday = mondayOf;
/** days of the coin index the Token view shows */
const INDEX_DAYS = 30;

/** which part of the books a ledger row is in */
const flow = sql<string>`case
  when ${coinLedger.ref} = 'signup' then 'welcome'
  when ${coinLedger.ref} like 'daily:%' then 'daily'
  when ${coinLedger.kind} in ('stake', 'pool') then (case when ${coinLedger.amt} < 0 then 'staked' else 'returned' end)
  when ${coinLedger.kind} = 'prize' then 'prizes'
  when ${coinLedger.kind} = 'spend' then 'shop'
  else 'other' end`;
const OUT = new Set(['staked', 'shop']);

export function adminCoinBooks(db: Db, clock: () => number) {
  const ledger = createBooks(clock);
  async function handles(ids: string[]) {
    const uniq = [...new Set(ids)];
    if (!uniq.length) return new Map<string, string | null>();
    const rows = await db
      .select({ id: profiles.userId, handle: profiles.handle })
      .from(profiles)
      .where(inArray(profiles.userId, uniq));
    return new Map(rows.map((r) => [r.id, r.handle]));
  }

  async function flows(now: number): Promise<AdminCoins['flows']> {
    const today = utcDay(now);
    const since = (day: number) =>
      sql<string>`coalesce(sum(${coinLedger.amt}) filter (where ${coinLedger.at} >= ${day * DAY_MS}), 0)`;
    const rows = await db
      .select({
        flow,
        today: since(today),
        week: since(monday(today)),
        all: sql<string>`coalesce(sum(${coinLedger.amt}), 0)`,
      })
      .from(coinLedger)
      /* people's rows only: the rows between accounts are the Token view's */
      .where(isNotNull(coinLedger.userId))
      .groupBy(sql`1`);
    const by = new Map(rows.map((r) => [r.flow, r]));
    return COIN_FLOWS.map((f) => {
      const r = by.get(f);
      const v = (x: string | undefined) => (OUT.has(f) ? 0 - Number(x ?? 0) : Number(x ?? 0));
      return { flow: f, today: v(r?.today), week: v(r?.week), all: v(r?.all) };
    });
  }

  /** wallets that are not the sum of their ledger, either way round (a ledger with no wallet counts too) */
  async function reconcile(): Promise<AdminCoins['reconcile']> {
    const found = await db.execute(sql`
      select coalesce(w.user_id, l.user_id) as id, coalesce(w.balance, 0) as balance, coalesce(l.total, 0) as ledger,
             count(*) over () as n
      from ${coinWallets} w
      full outer join (select user_id, sum(amt) as total from ${coinLedger} where user_id is not null group by user_id) l
        on l.user_id = w.user_id
      where coalesce(w.balance, 0) <> coalesce(l.total, 0)
      order by abs(coalesce(w.balance, 0) - coalesce(l.total, 0)) desc, 1
      limit ${LIST}`);
    /* PGlite answers { rows }, postgres-js the rows themselves */
    const rows = ((found as unknown as { rows?: unknown[] }).rows ?? found) as Array<{
      id: string;
      balance: number | string;
      ledger: number | string;
      n: number | string;
    }>;
    const at = await handles(rows.map((r) => r.id));
    return {
      mismatched: Number(rows[0]?.n ?? 0),
      rows: rows.map((r) => ({
        id: r.id,
        handle: at.get(r.id) ?? null,
        balance: Number(r.balance),
        ledger: Number(r.ledger),
        diff: Number(r.balance) - Number(r.ledger),
      })),
    };
  }

  async function dailyWatch(now: number): Promise<AdminCoins['daily']> {
    const today = utcDay(now);
    const recent = await db
      .select()
      .from(coinWallets)
      .where(gte(coinWallets.lastDay, today - RECENT_DAYS + 1));
    const claimers = new Set(recent.map((w) => w.userId));
    const others = new Map<string, Set<string>>();
    for (const a of await sharedAddresses(db)) {
      const here = a.users.filter((u) => claimers.has(u));
      for (const u of here) {
        const set = others.get(u) ?? new Set<string>();
        for (const v of here) if (v !== u) set.add(v);
        others.set(u, set);
      }
    }
    const rows = recent
      .map((w) => ({
        w,
        /* the longest streak, still unbroken: claimed today or yesterday */
        fullStreak: w.streak >= COINS.streakMax && w.lastDay! >= today - 1,
        shared: others.get(w.userId)?.size ?? 0,
      }))
      .filter((x) => x.fullStreak || x.shared)
      .sort((a, b) => b.shared - a.shared || b.w.balance - a.w.balance)
      .slice(0, LIST);
    const at = await handles(rows.map((x) => x.w.userId));
    return rows.map((x) => ({
      id: x.w.userId,
      handle: at.get(x.w.userId) ?? null,
      balance: x.w.balance,
      streak: x.w.streak,
      lastDay: dayText(x.w.lastDay!),
      fullStreak: x.fullStreak,
      shared: x.shared,
    }));
  }

  /** all accounts together against the 10B, and each system account against its ledger */
  async function supply(): Promise<AdminCoins['supply']> {
    const [s, accounts] = await Promise.all([ledger.supply(db), ledger.checkAccounts(db)]);
    return {
      opened: s.opened,
      expected: SUPPLY,
      total: s.total,
      ok: s.opened && s.ok && accounts.every((a) => a.diff === 0),
      accounts,
    };
  }

  /** the Token view (admin only): `budget` is Play's weekly budget (a server setting) */
  async function token(budget: number): Promise<AdminCoinToken> {
    const now = clock();
    const today = utcDay(now),
      mon = monday(today);
    const [s, sp, week, all, days, [topped]] = await Promise.all([
      ledger.supply(db),
      ledger.spread(db),
      ledger.moved(db, mon * DAY_MS, now + 1),
      ledger.moved(db, 0, now + 1),
      db
        .select({ day: coinDays.day, index: coinDays.index, data: coinDays.data })
        .from(coinDays)
        .orderBy(desc(coinDays.day))
        .limit(INDEX_DAYS),
      db.select().from(coinWeeks).where(eq(coinWeeks.monday, mon)),
    ]);
    const last = days[0];
    const lastData = (last?.data ?? null) as { velocity?: number; dormant?: number } | null;
    return {
      at: now,
      opened: s.opened,
      supply: {
        total: s.total,
        expected: SUPPLY,
        treasury: s.treasury,
        rewards: s.rewards,
        play: s.play,
        burned: s.burned,
        games: s.games,
        circulating: s.circulating,
      },
      coinsPerDollar: BOOK.coinsPerDollar,
      moved: {
        week: { paid: week.paid, fees: week.fees, burned: week.burned },
        all: { paid: all.paid, fees: all.fees, burned: all.burned },
        by: all.by,
      },
      index: {
        now: last?.index ?? 1,
        day: last ? dayText(last.day) : null,
        series: days
          .slice()
          .reverse()
          .map((x) => ({ day: dayText(x.day), index: x.index })),
        velocity: lastData?.velocity ?? null,
        dormant: lastData?.dormant ?? null,
      },
      holders: { count: sp.holders, top10: sp.top10, top100: sp.top100, gini: sp.gini },
      week: {
        monday: dayText(mon),
        done: !!topped,
        treasury: topped?.treasury ?? null,
        rewards: { balance: s.rewards, need: topped?.rewardsNeed ?? null, top: topped?.rewardsTop ?? 0 },
        play: { balance: s.play, budget: topped?.playBudget ?? budget, top: topped?.playTop ?? 0 },
      },
    };
  }

  return {
    token,
    async books(): Promise<Omit<AdminCoins, 'predictions' | 'token'>> {
      const now = clock();
      const [[total], top, moved, books, daily, sum] = await Promise.all([
        db.select({ n: count(), sum: sql<string>`coalesce(sum(${coinWallets.balance}), 0)` }).from(coinWallets),
        db
          .select({ id: coinWallets.userId, balance: coinWallets.balance, handle: profiles.handle })
          .from(coinWallets)
          .leftJoin(profiles, eq(profiles.userId, coinWallets.userId))
          .orderBy(desc(coinWallets.balance), asc(coinWallets.userId))
          .limit(TOP),
        flows(now),
        reconcile(),
        dailyWatch(now),
        supply(),
      ]);
      return {
        at: now,
        circulation: Number(total?.sum ?? 0),
        wallets: total?.n ?? 0,
        flows: moved,
        top: top.map((t) => ({ id: t.id, handle: t.handle ?? null, balance: t.balance })),
        reconcile: books,
        supply: sum,
        daily,
      };
    },

    async person(id: string, before?: number): Promise<AdminPersonCoins> {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
      if (!u) fail(404, 'no_person', 'no one has that id');
      const [w] = await db.select().from(coinWallets).where(eq(coinWallets.userId, id));
      const found = await db
        .select()
        .from(coinLedger)
        .where(and(eq(coinLedger.userId, id), before ? lt(coinLedger.id, before) : undefined))
        .orderBy(desc(coinLedger.id))
        .limit(PAGE + 1);
      const page = found.slice(0, PAGE);
      const boutOf = (ref: string | null) => BOUT_REF.exec(ref ?? '')?.[1];
      const ids = [...new Set(page.flatMap((r) => boutOf(r.ref) ?? []))];
      const named = new Map(
        ids.length
          ? (
              await db
                .select({ id: bouts.id, title: bouts.title, room: bouts.roomId })
                .from(bouts)
                .where(inArray(bouts.id, ids))
            ).map((b) => [b.id, b])
          : [],
      );
      return {
        balance: w?.balance ?? 0,
        streak: w?.streak ?? 0,
        lastDay: w?.lastDay != null ? dayText(w.lastDay) : null,
        entries: page.map((r) => ({
          id: r.id,
          at: r.at,
          kind: r.kind,
          amt: r.amt,
          label: r.label,
          bout: named.get(boutOf(r.ref) ?? '') ?? null,
        })),
        next: found.length > PAGE ? page[page.length - 1]!.id : null,
      };
    },

    /** the ledger between two days as CSV, oldest first: how many rows it holds, and the stream of them */
    async export(q: AdminExportQuery, cap = EXPORT_CAP) {
      const range = dayRange(q);
      const within = and(
        range.from !== undefined ? gte(coinLedger.at, range.from) : undefined,
        range.until !== undefined ? lt(coinLedger.at, range.until) : undefined,
      );
      const [all] = await db.select({ n: count() }).from(coinLedger).where(within);
      const total = all?.n ?? 0;
      const stream = csvStream({
        header: ['id', 'at', 'user', 'handle', 'kind', 'amount', 'label', 'ref'],
        cap,
        next: (after: number | undefined, n) =>
          db
            .select({
              id: coinLedger.id,
              at: coinLedger.at,
              user: coinLedger.userId,
              handle: profiles.handle,
              kind: coinLedger.kind,
              amt: coinLedger.amt,
              label: coinLedger.label,
              ref: coinLedger.ref,
            })
            .from(coinLedger)
            .leftJoin(profiles, eq(profiles.userId, coinLedger.userId))
            .where(and(within, after !== undefined ? gt(coinLedger.id, after) : undefined))
            .orderBy(asc(coinLedger.id))
            .limit(n),
        cursor: (r) => r.id,
        cells: (r) => [r.id, new Date(r.at).toISOString(), r.user, r.handle, r.kind, r.amt, r.label, r.ref],
      });
      return { stream, rows: Math.min(total, cap), capped: total > cap };
    },
  };
}
export type AdminCoinBooks = ReturnType<typeof adminCoinBooks>;
