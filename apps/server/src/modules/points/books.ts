// The coin books (docs/COINS.md): 10,000,000,000 coins made once, every one always in exactly one account. A person's
// wallet (coin_wallets), a system account (Treasury, Rewards, Play, Burned) or a game's own account while it holds
// stakes or a pool (`bout:<id>`, `call:<id>`, `market:<id>`), all in coin_accounts. Every move is one ledger row between
// two accounts, written with both balances in the caller's transaction: this file is the only place that does it.
//
//   post      one move; a person who is short moves nothing (false); a system account that is short refuses (503);
//             a game that is short is covered by Play first (a game pays what its rules say, the house funds the rest)
//   fee       the fee rule: the whole fee to the Treasury, then half of it (rounded down) on to Burned
//   close     what a finished game still holds, back to Play
//   openIn    the opening entry, once: the four accounts, and the coins already in wallets paid out of Rewards
//   topUp     the Monday job: the Treasury tops Rewards and Play up, within their caps
//   snapshot  the daily figures and the coin index (admin only)
import { and, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { fail } from '../../core/errors';
import { coinAccounts, coinDays, coinLedger, coinWallets, coinWeeks } from '../../db/schema';
import { DAY_MS, utcDay } from './rules';

/** a database transaction */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Exec = Db | Tx;

/** every coin there will ever be */
export const SUPPLY = 10_000_000_000;
/** what each system account starts with */
export const OPENING = { treasury: 7_000_000_000, rewards: 2_000_000_000, play: 1_000_000_000, burned: 0 } as const;
export type SystemAccount = keyof typeof OPENING;
export const SYSTEM = Object.keys(OPENING) as SystemAccount[];

/** The books' settings (docs/COINS.md sections 2 and 5). */
export const BOOK = {
  /** Rewards is topped up to its last four weeks' average payout × this, at most this share of the Treasury */
  rewardsNeed: 1.2,
  rewardsCap: 0.002,
  /** Play is topped up to its weekly budget (a server setting), at most this share of the Treasury */
  playCap: 0.001,
  playWeekly: 100_000,
  /** below this share of its weekly budget Play opens no new prediction market until Monday */
  playLow: 0.1,
  /** book value, for reports only: this many coins to the dollar */
  coinsPerDollar: 1000,
  /** a balance not moved for this many days is dormant */
  dormantDays: 30,
  /** a normal day's velocity: the coin index moves at its plain rate here (half as fast at none, twice at double) */
  velocityNormal: 0.1,
} as const;

export type Flow = 'source' | 'sink' | 'transfer' | 'fee';
export interface Move {
  from: string;
  to: string;
  amt: number;
  kind: string;
  flow: Flow;
  label: string;
  /** what it belongs to: `bout:<id>`, `call:<id>`, `market:<id>`, `shop:<item>`, `daily`, `signup` */
  of?: string | null;
  /** makes it happen once (a person's own refs; between accounts, unique on its own) */
  ref?: string | null;
}

export const isSystem = (a: string): a is SystemAccount => Object.hasOwn(OPENING, a);
/** a game's own account: a bout's stakes, a call's stake and pool, a prediction market's pot */
export const isGame = (a: string) => /^(?:bout|call|market):/.test(a);
/** where coins come from only once (`genesis`) and the people's side of the opening entry (`wallets`) */
const OUTSIDE = new Set(['genesis', 'wallets']);
const isAccount = (a: string) => isSystem(a) || isGame(a) || OUTSIDE.has(a);

/** the Monday (UTC day number) of the week a day falls in; 1 January 1970 was a Thursday */
export const mondayOf = (day: number) => day - ((day + 3) % 7);

/** PGlite answers { rows }, postgres-js the rows themselves */
const rowsOf = <T>(r: unknown) => ((r as { rows?: T[] }).rows ?? r) as T[];
const n = (x: unknown) => Number(x ?? 0);

export function createBooks(clock: () => number) {
  let opened = false;

  /** the opening entry, once (its first row is the gate): the four accounts made, and every coin already in a wallet
   *  paid out of Rewards in one entry. Coins a game held then (a stake taken before the switch-over) are not counted:
   *  when that game pays, Play covers it, so the books still balance. Returns whether it opened the books now. */
  async function openIn(tx: Exec): Promise<boolean> {
    if (opened) return false;
    const [has] = await tx
      .select({ name: coinAccounts.name })
      .from(coinAccounts)
      .where(eq(coinAccounts.name, 'treasury'));
    if (has) {
      opened = true;
      return false;
    }
    const at = clock();
    const gate = await tx
      .insert(coinLedger)
      .values({
        userId: null,
        amt: OPENING.treasury,
        kind: 'genesis',
        flow: 'transfer',
        from: 'genesis',
        to: 'treasury',
        label: 'Coins made once · Treasury',
        ref: 'genesis:treasury',
        at,
      })
      .onConflictDoNothing()
      .returning({ id: coinLedger.id });
    if (!gate.length) return false;
    for (const a of ['rewards', 'play'] as const)
      await tx.insert(coinLedger).values({
        userId: null,
        amt: OPENING[a],
        kind: 'genesis',
        flow: 'transfer',
        from: 'genesis',
        to: a,
        label: `Coins made once · ${a === 'rewards' ? 'Rewards' : 'Play'}`,
        ref: 'genesis:' + a,
        at,
      });
    const [w] = await tx.select({ sum: sql<string>`coalesce(sum(${coinWallets.balance}), 0)` }).from(coinWallets);
    const held = n(w?.sum);
    if (held > OPENING.rewards) throw new Error('more coins in wallets than Rewards holds: the books cannot open');
    await tx
      .insert(coinAccounts)
      .values(
        SYSTEM.map((name) => ({ name, kind: 'system', balance: OPENING[name] - (name === 'rewards' ? held : 0), at })),
      )
      .onConflictDoNothing();
    if (held)
      await tx.insert(coinLedger).values({
        userId: null,
        amt: held,
        kind: 'opening',
        flow: 'source',
        from: 'rewards',
        to: 'wallets',
        label: 'Opening entry · the coins already in wallets',
        ref: 'opening',
        at,
      });
    return true;
  }

  async function balanceIn(tx: Exec, name: string, lock = false) {
    const q = tx.select({ b: coinAccounts.balance }).from(coinAccounts).where(eq(coinAccounts.name, name));
    const [r] = lock ? await q.for('update') : await q;
    return r?.b ?? 0;
  }

  /** One move between two accounts in the caller's transaction, once per ref. 'done': the ref had moved already;
   *  'short': the person paying has too few coins (nothing moved). A system account that cannot pay refuses (503). */
  async function post(tx: Tx, m: Move): Promise<'moved' | 'done' | 'short'> {
    if (!Number.isSafeInteger(m.amt) || m.amt < 0) throw new Error('a move is a whole, positive number of coins');
    if (m.from === m.to) throw new Error('a move needs two accounts');
    if (m.from === 'burned') throw new Error('burned coins never move again');
    if (!m.amt) return 'moved';
    await openIn(tx);
    const person = !isAccount(m.from) ? m.from : !isAccount(m.to) ? m.to : null;
    if (person && person === m.from && !isAccount(m.to) && m.to !== person) throw new Error('people never pay people');
    if (person) await tx.insert(coinWallets).values({ userId: person }).onConflictDoNothing();
    const at = clock();
    const ins = await tx
      .insert(coinLedger)
      .values({
        userId: person,
        amt: person === null ? m.amt : person === m.from ? -m.amt : m.amt,
        kind: m.kind,
        label: m.label,
        ref: m.ref ?? null,
        at,
        from: m.from,
        to: m.to,
        flow: m.flow,
        of: m.of ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: coinLedger.id });
    if (!ins.length) return 'done';
    /* (after the once-only check, so a repeat covers nothing) a game pays what its rules say; when it holds less (the house's side of a pool, or a stake taken before the books
       opened), Play puts in the difference first */
    if (isGame(m.from)) {
      const has = await balanceIn(tx, m.from, true);
      if (has < m.amt)
        await post(tx, {
          from: 'play',
          to: m.from,
          amt: m.amt - has,
          kind: 'cover',
          flow: 'source',
          label: 'From the house · ' + m.label,
          of: m.of ?? null,
          ref: null,
        });
    }
    /* the paying side, checked: never below zero */
    if (person === m.from) {
      const paid = await tx
        .update(coinWallets)
        .set({ balance: sql`${coinWallets.balance} - ${m.amt}` })
        .where(and(eq(coinWallets.userId, person), gte(coinWallets.balance, m.amt)))
        .returning({ u: coinWallets.userId });
      if (!paid.length) {
        await tx.delete(coinLedger).where(eq(coinLedger.id, ins[0]!.id));
        return 'short';
      }
    } else if (m.from !== 'genesis') {
      const paid = await tx
        .update(coinAccounts)
        .set({ balance: sql`${coinAccounts.balance} - ${m.amt}`, at })
        .where(and(eq(coinAccounts.name, m.from), gte(coinAccounts.balance, m.amt)))
        .returning({ b: coinAccounts.balance });
      if (!paid.length) fail(503, 'house_short', `The ${m.from} account is short: try again later`);
    }
    /* the receiving side */
    if (person === m.to)
      await tx
        .update(coinWallets)
        .set({ balance: sql`${coinWallets.balance} + ${m.amt}` })
        .where(eq(coinWallets.userId, person));
    else if (m.to !== 'wallets')
      await tx
        .insert(coinAccounts)
        .values({ name: m.to, kind: isSystem(m.to) ? 'system' : 'game', balance: m.amt, at })
        .onConflictDoUpdate({
          target: coinAccounts.name,
          set: { balance: sql`${coinAccounts.balance} + ${m.amt}`, at },
        });
    return 'moved';
  }

  /** The fee rule (docs/COINS.md section 3): the whole fee to the Treasury, then half of it, rounded down, on to Burned
   *  (an odd coin stays with the Treasury). `kind` is the payer's row's kind (the shop's `spend`). */
  async function fee(
    tx: Tx,
    from: string,
    amt: number,
    o: { label: string; of?: string | null; ref?: string | null; kind?: string },
  ) {
    const r = await post(tx, {
      from,
      to: 'treasury',
      amt,
      kind: o.kind ?? 'fee',
      flow: 'fee',
      label: o.label,
      of: o.of ?? null,
      ref: o.ref ?? null,
    });
    if (r === 'moved' && Math.floor(amt / 2) > 0)
      await post(tx, {
        from: 'treasury',
        to: 'burned',
        amt: Math.floor(amt / 2),
        kind: 'burn',
        flow: 'fee',
        label: 'Burned · half the fee · ' + o.label,
        of: o.of ?? null,
        ref: o.ref ? 'burn:' + o.ref : null,
      });
    return r;
  }

  /** a finished game: whatever it still holds goes back to Play */
  async function close(tx: Tx, game: string, label: string) {
    const left = await balanceIn(tx, game, true);
    if (left > 0)
      await post(tx, {
        from: game,
        to: 'play',
        amt: left,
        kind: 'close',
        flow: 'sink',
        label: 'Back to the house · ' + label,
        of: game,
      });
    return left;
  }

  /* ---------------- reading ---------------- */

  async function accounts(db: Exec) {
    return db.select().from(coinAccounts).where(eq(coinAccounts.kind, 'system'));
  }

  /** what Rewards paid people in [from, until) */
  async function rewardsPaid(db: Exec, from: number, until: number) {
    const [r] = await db
      .select({ s: sql<string>`coalesce(sum(${coinLedger.amt}), 0)` })
      .from(coinLedger)
      .where(
        and(
          eq(coinLedger.from, 'rewards'),
          isNotNull(coinLedger.userId),
          gte(coinLedger.at, from),
          lt(coinLedger.at, until),
        ),
      );
    return n(r?.s);
  }
  /** Rewards' weekly need at a moment: the last four whole weeks' average payout × 1.2 */
  async function rewardsNeed(db: Exec, t: number) {
    const monday = mondayOf(utcDay(t)) * DAY_MS;
    return Math.ceil(((await rewardsPaid(db, monday - 28 * DAY_MS, monday)) / 4) * BOOK.rewardsNeed);
  }

  /** How much of a daily bonus Rewards can pay now (docs/COINS.md section 2): all of it while Rewards holds what the rest
   *  of the week needs; less, in proportion, when it runs low (and never more than it holds). */
  async function rewardsShare(db: Exec, t: number) {
    const bal = await balanceIn(db, 'rewards');
    const [has] = await db.select({ n: coinAccounts.name }).from(coinAccounts).where(eq(coinAccounts.name, 'rewards'));
    if (!has) return { factor: 1, balance: Number.POSITIVE_INFINITY };
    const need = await rewardsNeed(db, t);
    const day = utcDay(t);
    const left = need * ((mondayOf(day) + 7 - day) / 7);
    return { factor: left > 0 ? Math.min(1, bal / left) : bal > 0 ? 1 : 0, balance: bal };
  }

  /** Play is low: below its share of the weekly budget, or than the seed asked for. No new prediction market opens. */
  async function playLow(db: Exec, seed: number, weekly: number) {
    const [has] = await db.select({ b: coinAccounts.balance }).from(coinAccounts).where(eq(coinAccounts.name, 'play'));
    if (!has) return false;
    return has.b - seed < weekly * BOOK.playLow;
  }

  /* ---------------- the Monday top-up ---------------- */

  /** This week's top-ups, once (the week's row is the gate): Rewards up to its need, at most 0.2% of the Treasury; Play
   *  up to its weekly budget, at most 0.1% of the Treasury (both caps on the Treasury as it stood before either). */
  async function topUp(db: Db, weekly: number) {
    return db.transaction(async (tx) => {
      await openIn(tx);
      const now = clock();
      const monday = mondayOf(utcDay(now));
      const treasury = await balanceIn(tx, 'treasury', true);
      const need = await rewardsNeed(tx, now);
      const rewardsTop = Math.max(
        0,
        Math.min(need - (await balanceIn(tx, 'rewards')), Math.floor(treasury * BOOK.rewardsCap)),
      );
      const playTop = Math.max(
        0,
        Math.min(weekly - (await balanceIn(tx, 'play')), Math.floor(treasury * BOOK.playCap)),
      );
      const made = await tx
        .insert(coinWeeks)
        .values({ monday, at: now, treasury, rewardsNeed: need, rewardsTop, playBudget: weekly, playTop })
        .onConflictDoNothing()
        .returning({ m: coinWeeks.monday });
      if (!made.length) return null;
      const week = new Date(monday * DAY_MS).toISOString().slice(0, 10);
      for (const [to, amt] of [
        ['rewards', rewardsTop],
        ['play', playTop],
      ] as const)
        await post(tx, {
          from: 'treasury',
          to,
          amt,
          kind: 'topup',
          flow: 'transfer',
          label: `Weekly top-up · week of ${week}`,
          ref: `topup:${to}:${monday}`,
        });
      return { monday, treasury, rewardsNeed: need, rewardsTop, playBudget: weekly, playTop };
    });
  }

  /* ---------------- totals, the daily snapshot and the coin index ---------------- */

  /** wallets + every account: always 10B once the books are open */
  async function supply(db: Exec) {
    const [[w], acc, games] = await Promise.all([
      db
        .select({ s: sql<string>`coalesce(sum(${coinWallets.balance}), 0)`, n: sql<string>`count(*)` })
        .from(coinWallets),
      accounts(db),
      db
        .select({ s: sql<string>`coalesce(sum(${coinAccounts.balance}), 0)` })
        .from(coinAccounts)
        .where(eq(coinAccounts.kind, 'game')),
    ]);
    const by = Object.fromEntries(SYSTEM.map((a) => [a, acc.find((x) => x.name === a)?.balance ?? 0])) as Record<
      SystemAccount,
      number
    >;
    const circulating = n(w?.s),
      held = n(games[0]?.s);
    const total = circulating + held + SYSTEM.reduce((s, a) => s + by[a], 0);
    return { opened: acc.length > 0, ...by, games: held, circulating, wallets: n(w?.n), total, ok: total === SUPPLY };
  }

  /** each account's balance against its ledger (genesis + in − out), and the people's side against their wallets */
  async function checkAccounts(db: Exec) {
    const found = rowsOf<{ name: string; balance: string; ledger: string }>(
      await db.execute(sql`
        select a.name, a.balance, coalesce(l.net, 0) as ledger
        from ${coinAccounts} a
        left join (
          select acct, sum(v) as net from (
            select to_acct as acct, abs(amt) as v from ${coinLedger} where to_acct is not null
            union all
            select from_acct as acct, -abs(amt) as v from ${coinLedger} where from_acct is not null
          ) m group by acct
        ) l on l.acct = a.name
        where a.kind = 'system' or a.balance <> coalesce(l.net, 0)
        order by a.kind desc, a.name
        limit 100`),
    );
    return found.map((r) => ({
      name: r.name,
      balance: n(r.balance),
      ledger: n(r.ledger),
      diff: n(r.balance) - n(r.ledger),
    }));
  }

  /** how evenly coins are spread: the Gini coefficient of positive balances (0 even, 1 one holder), top 10 and top 100 */
  async function spread(db: Exec) {
    const [r] = rowsOf<{ holders: string; total: string; ranked: string; top10: string; top100: string }>(
      await db.execute(sql`
        select count(*) as holders, coalesce(sum(b), 0) as total, coalesce(sum(up * b), 0) as ranked,
               coalesce(sum(b) filter (where down <= 10), 0) as top10, coalesce(sum(b) filter (where down <= 100), 0) as top100
        from (select balance as b, row_number() over (order by balance, user_id) as up,
                     row_number() over (order by balance desc, user_id) as down
              from ${coinWallets} where balance > 0) w`),
    );
    const holders = n(r?.holders),
      total = n(r?.total);
    const gini = holders && total ? (2 * n(r?.ranked)) / (holders * total) - (holders + 1) / holders : 0;
    return {
      holders,
      top10: total ? n(r?.top10) / total : 0,
      top100: total ? n(r?.top100) / total : 0,
      gini: Math.max(0, gini),
    };
  }

  /** What moved between [from, until): paid out of Rewards and Play (net of what came back to Play), fees kept by the
   *  Treasury and burned, by what they belong to; and how much of people's coins moved. */
  async function moved(db: Exec, from: number, until: number) {
    const rows = rowsOf<{ what: string; paid: string; back: string; fees: string; burned: string; volume: string }>(
      await db.execute(sql`
        select coalesce(nullif(split_part(of, ':', 1), ''), 'other') as what,
          coalesce(sum(abs(amt)) filter (where from_acct in ('rewards', 'play') and to_acct not in ('treasury', 'rewards', 'play', 'burned')), 0) as paid,
          coalesce(sum(abs(amt)) filter (where to_acct = 'play' and from_acct not in ('treasury', 'rewards', 'play', 'burned')), 0) as back,
          coalesce(sum(abs(amt)) filter (where flow = 'fee' and to_acct = 'treasury'), 0) as fees,
          coalesce(sum(abs(amt)) filter (where to_acct = 'burned'), 0) as burned,
          coalesce(sum(abs(amt)) filter (where user_id is not null), 0) as volume
        from ${coinLedger}
        where at >= ${from} and at < ${until} and from_acct is not null and kind not in ('genesis', 'opening')
        group by 1 order by 1`),
    );
    const by = rows.map((r) => ({
      what: r.what,
      paid: n(r.paid) - n(r.back),
      fees: n(r.fees),
      burned: n(r.burned),
    }));
    const sum = (k: 'paid' | 'fees' | 'burned') => by.reduce((s, x) => s + x[k], 0);
    return {
      paid: sum('paid'),
      /* the Treasury's half: what came in as fees less what it passed on to Burned */
      fees: sum('fees') - sum('burned'),
      burned: sum('burned'),
      volume: rows.reduce((s, r) => s + n(r.volume), 0),
      by,
    };
  }

  /** what people staked, spent and won in [from, until), by the size of their balance and by account age */
  async function people(db: Exec, from: number, until: number) {
    const rows = rowsOf<{ band: string; age: string; who: string; staked: string; spent: string; won: string }>(
      await db.execute(sql`
        select
          case when w.balance < 1000 then 'under 1k' when w.balance < 10000 then '1k–10k'
               when w.balance < 20000 then '10k–20k' else '20k and up' end as band,
          case when u.created_at > to_timestamp(${until} / 1000.0) - interval '7 days' then 'under a week'
               when u.created_at > to_timestamp(${until} / 1000.0) - interval '30 days' then 'a week to a month'
               else 'over a month' end as age,
          count(distinct l.user_id) as who,
          coalesce(-sum(l.amt) filter (where l.amt < 0 and l.kind in ('stake', 'pool')), 0) as staked,
          coalesce(-sum(l.amt) filter (where l.amt < 0 and l.kind = 'spend'), 0) as spent,
          coalesce(sum(l.amt) filter (where l.amt > 0 and l.kind in ('stake', 'pool', 'prize')), 0) as won
        from ${coinLedger} l
        join ${coinWallets} w on w.user_id = l.user_id
        join users u on u.id = l.user_id
        where l.at >= ${from} and l.at < ${until}
        group by 1, 2`),
    );
    const group = (key: 'band' | 'age') => {
      const m = new Map<string, { people: number; staked: number; spent: number; won: number }>();
      for (const r of rows) {
        const x = m.get(r[key]) ?? { people: 0, staked: 0, spent: 0, won: 0 };
        x.people += n(r.who);
        x.staked += n(r.staked);
        x.spent += n(r.spent);
        x.won += n(r.won);
        m.set(r[key], x);
      }
      return [...m].map(([k, v]) => ({ [key]: k, ...v }));
    };
    return { byBalance: group('band'), byAge: group('age') };
  }

  /** the next coin index from the last (docs/COINS.md section 5): more coins coming back than going out lifts it */
  function nextIndex(
    prev: number,
    m: { burned: number; fees: number; paid: number },
    circulating: number,
    velocity: number,
  ) {
    if (circulating <= 0) return prev;
    const pace = Math.min(2, Math.max(0.5, velocity / BOOK.velocityNormal));
    return Math.max(0.01, prev * (1 + (0.5 * (m.burned + m.fees - m.paid) * pace) / circulating));
  }

  /** The snapshot of one UTC day (taken just after it ends: wallets as they stand then), once. */
  async function snapshot(db: Db, day: number) {
    const [had] = await db.select({ d: coinDays.day }).from(coinDays).where(eq(coinDays.day, day));
    if (had) return null;
    const from = day * DAY_MS,
      until = from + DAY_MS;
    const [s, sp, m, ppl, prev, fresh, dormant] = await Promise.all([
      supply(db),
      spread(db),
      moved(db, from, until),
      people(db, from, until),
      db
        .select({ index: coinDays.index })
        .from(coinDays)
        .where(lt(coinDays.day, day))
        .orderBy(sql`${coinDays.day} desc`)
        .limit(1),
      db.execute(sql`
        select count(*) as n from (select user_id, min(at) as first from ${coinLedger} where user_id is not null group by user_id) f
        where f.first >= ${from} and f.first < ${until}`),
      db.execute(sql`
        select coalesce(sum(w.balance), 0) as s from ${coinWallets} w
        where w.balance > 0 and not exists (
          select 1 from ${coinLedger} l where l.user_id = w.user_id and l.at >= ${until - BOOK.dormantDays * DAY_MS})`),
    ]);
    const velocity = s.circulating > 0 ? m.volume / s.circulating : 0;
    const index = nextIndex(prev[0]?.index ?? 1, m, s.circulating, velocity);
    const data = {
      supply: {
        treasury: s.treasury,
        rewards: s.rewards,
        play: s.play,
        burned: s.burned,
        games: s.games,
        circulating: s.circulating,
        total: s.total,
      },
      holders: sp.holders,
      newHolders: n(rowsOf<{ n: string }>(fresh)[0]?.n),
      top10: sp.top10,
      top100: sp.top100,
      gini: sp.gini,
      paid: m.paid,
      fees: m.fees,
      burned: m.burned,
      by: m.by,
      velocity,
      dormant: n(rowsOf<{ s: string }>(dormant)[0]?.s),
      people: ppl,
      bookUsd: s.circulating / BOOK.coinsPerDollar,
    };
    const made = await db
      .insert(coinDays)
      .values({ day, at: clock(), index, data })
      .onConflictDoNothing()
      .returning({ d: coinDays.day });
    return made.length ? { day, index, data } : null;
  }

  return {
    openIn,
    open: (db: Db) => db.transaction((tx) => openIn(tx)),
    post,
    fee,
    close,
    balance: (db: Exec, name: string) => balanceIn(db, name),
    rewardsShare,
    rewardsNeed,
    playLow,
    topUp,
    snapshot,
    nextIndex,
    supply,
    checkAccounts,
    spread,
    moved,
  };
}
export type Books = ReturnType<typeof createBooks>;
