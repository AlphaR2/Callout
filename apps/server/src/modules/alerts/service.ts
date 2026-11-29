// His alerts on the server (seam 8 of the Callout integration; decided 26 Nov 2026: shown in the app only). The rules he
// parses from what a person says (core/alerts.ts `alertParse`) are kept here and checked here: a price level and a move
// on every price batch, a position's profit or its distance to liquidation every two seconds against the paper desk.
// When one comes true it is marked fired with what happened, and the person is told (an in-app notification).
// His saved settings live here too (`prefs`).
import { randomBytes } from 'node:crypto';
import { ALERTS_MAX, type AlertRuleWire, type AlertView } from '@earnduel/contract';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { calloutAlerts, calloutPrefs } from '../../db/schema';
import { fail } from '../../core/errors';
import type { Desk } from '../desk/service';
import type { Prices } from '../feeds/prices';

type Row = typeof calloutAlerts.$inferSelect;
/** what an alert fired from: the latest that happened are listed with the ones watching */
const FIRED_SHOWN = 4;
const POS_MS = 2000;
/** Zuby's read is checked this often (seam 7): it moves with the candles, not with every price */
const ZUBY_MS = 15_000;
/** his saved settings: a small object (settings, a few lists) */
const PREFS_MAX_BYTES = 16 * 1024;

export interface AlertDeps {
  db: Db;
  clock: () => number;
  prices: Prices;
  desk: Desk;
  tell: (userIds: string[], say: { kind: string; title: string; body: string; href: string }) => Promise<void>;
  log: { warn(obj: object, msg?: string): void; error(obj: object, msg?: string): void };
  timers?: boolean;
}

/** a price as his alerts write it: whole thousands with separators, otherwise as is */
const px = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(Number(v.toPrecision(6))));
const pct = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%';
const usd = (v: number) => (v >= 0 ? '+' : '−') + '$' + Math.abs(v).toFixed(2);

export function createAlerts(d: AlertDeps) {
  /* the alerts watching, by market (price and move) and by person (their position) */
  const bySym = new Map<string, Map<string, Row>>();
  const byPos = new Map<string, Row>();
  /* seam 3: alerts on a call closing (by call), and on the callers' lean (by market) */
  const byCall = new Map<string, Map<string, Row>>();
  const byLean = new Map<string, Map<string, Row>>();
  /* the callers' lean on a market (his `consensus`), from the calls service once it exists */
  let leanOf: ((sym: string) => Promise<{ n: number; pL: number } | null>) | null = null;
  let callOpen: ((id: string) => Promise<boolean>) | null = null;
  /* seam 7: alerts on Zuby's read turning, and the read itself (from the Zuby service once it exists) */
  const byZuby = new Map<string, Row>();
  let zubyChg: ((sym: string, tf: string) => Promise<number | null>) | null = null;
  const into = (m: Map<string, Map<string, Row>>, k: string, r: Row) => {
    let x = m.get(k);
    if (!x) m.set(k, (x = new Map()));
    x.set(r.id, r);
  };
  const timers: NodeJS.Timeout[] = [];
  let off: (() => void) | null = null;

  const view = (r: Row): AlertView => ({
    id: r.id,
    text: r.text,
    rule: r.rule as AlertRuleWire,
    status: r.status === 'fired' ? 'fired' : 'on',
    createdAt: r.createdAt,
    firedAt: r.firedAt,
    fact: r.fact,
  });

  function watch(r: Row) {
    const rule = r.rule as AlertRuleWire;
    if (rule.k === 'price' || rule.k === 'move') {
      let m = bySym.get(rule.sym);
      if (!m) bySym.set(rule.sym, (m = new Map()));
      m.set(r.id, r);
    } else if (rule.k === 'callClose') into(byCall, rule.call, r);
    else if (rule.k === 'lean') into(byLean, rule.sym, r);
    else if (rule.k === 'zuby') byZuby.set(r.id, r);
    else byPos.set(r.id, r);
  }
  function unwatch(id: string) {
    for (const m of bySym.values()) m.delete(id);
    for (const m of byCall.values()) m.delete(id);
    for (const m of byLean.values()) m.delete(id);
    byZuby.delete(id);
    byPos.delete(id);
  }
  /** the lean as his words say it: `Callers now lean long on SOL`, when it leans the side wanted */
  const leanHit = (want: string, sym: string, C: { n: number; pL: number } | null) =>
    C && C.n && (C.pL >= 0.5 ? 'long' : 'short') === want ? `Callers now lean ${want} on ${sym}` : null;

  /** his `alertHit` for Zuby: its read points the way wanted, by more than a hair */
  const zubyHit = (want: number, sym: string, z: number | null) =>
    z != null && (z >= 0 ? 1 : -1) === want && Math.abs(z) > 0.005
      ? `Zuby turned ${want > 0 ? 'bullish' : 'bearish'} on ${sym}`
      : null;
  async function checkZuby() {
    if (!zubyChg) return;
    /* one read per market and timeframe */
    const reads = new Map<string, number | null>();
    for (const r of [...byZuby.values()]) {
      const rule = r.rule as AlertRuleWire;
      if (rule.k !== 'zuby') continue;
      const k = rule.sym + '|' + rule.tf;
      if (!reads.has(k)) reads.set(k, await zubyChg(rule.sym, rule.tf).catch(() => null));
      const fact = zubyHit(rule.want, rule.sym, reads.get(k) ?? null);
      if (fact) await fire(r, fact).catch((e) => d.log.warn({ err: String(e) }, 'alert fire'));
    }
  }

  /** his `alertHit` for a market: the fact when it has come true, else null */
  function marketHit(rule: AlertRuleWire, price: number): string | null {
    if (rule.k === 'price')
      return (rule.dir > 0 ? price >= rule.v : price <= rule.v)
        ? `${rule.sym} is ${rule.dir > 0 ? 'above' : 'below'} ${px(rule.v)}`
        : null;
    if (rule.k === 'move') {
      const m = (price / rule.px0 - 1) * 100;
      return (rule.dir > 0 ? m >= rule.pct : rule.dir < 0 ? m <= -rule.pct : Math.abs(m) >= rule.pct)
        ? `${rule.sym} moved ${pct(m)}`
        : null;
    }
    return null;
  }

  async function fire(r: Row, fact: string) {
    unwatch(r.id);
    const done = await d.db
      .update(calloutAlerts)
      .set({ status: 'fired', firedAt: d.clock(), fact })
      .where(and(eq(calloutAlerts.id, r.id), eq(calloutAlerts.status, 'on')))
      .returning({ id: calloutAlerts.id });
    if (!done.length) return;
    await d
      .tell([r.userId], { kind: 'alert', title: fact, body: `“${r.text}”`, href: '/trade' })
      .catch(() => undefined);
  }

  /** the position rules: the person's open paper trades on the market, now */
  async function checkPositions() {
    const users = [...new Set([...byPos.values()].map((r) => r.userId))];
    for (const u of users) {
      const acct = await d.desk.account(u).catch(() => null);
      if (!acct) continue;
      const priceOf = new Map(d.prices.list().map((m) => [m.sym, m.price]));
      for (const r of [...byPos.values()].filter((x) => x.userId === u)) {
        const rule = r.rule as AlertRuleWire;
        const ts = acct.open.filter((t) => t.sym === rule.sym);
        const mark = priceOf.get(rule.sym);
        if (!ts.length || mark == null) continue;
        let fact: string | null = null;
        if (rule.k === 'pnl') {
          const v = ts.reduce((a, t) => a + (t.side === 'long' ? 1 : -1) * t.qty * (mark - t.entry), 0);
          const margin = ts.reduce((a, t) => a + t.margin, 0);
          const q = rule.unit === '$' ? v : (v / margin) * 100;
          if (rule.dir > 0 ? q >= Math.max(rule.v, 1e-9) : q <= -Math.max(rule.v, 1e-9))
            fact = `Your ${rule.sym} position is ${usd(v)}`;
        } else if (rule.k === 'liq') {
          const near = ts
            .filter((t) => t.liq != null && t.liq > 0)
            .map((t) => (Math.abs(mark - t.liq!) / mark) * 100)
            .sort((a, b) => a - b)[0];
          if (near != null && near <= rule.pct)
            fact = `Your ${rule.sym} position is ${near.toFixed(1)}% from liquidation`;
        }
        if (fact) await fire(r, fact).catch((e) => d.log.warn({ err: String(e) }, 'alert fire'));
      }
    }
  }

  async function list(userId: string) {
    const on = await d.db
      .select()
      .from(calloutAlerts)
      .where(and(eq(calloutAlerts.userId, userId), eq(calloutAlerts.status, 'on')))
      .orderBy(desc(calloutAlerts.createdAt));
    const fired = await d.db
      .select()
      .from(calloutAlerts)
      .where(and(eq(calloutAlerts.userId, userId), eq(calloutAlerts.status, 'fired')))
      .orderBy(desc(calloutAlerts.firedAt))
      .limit(FIRED_SHOWN);
    return [...on, ...fired].map(view);
  }

  async function add(userId: string, text: string, rule: AlertRuleWire): Promise<AlertView> {
    const listed = d.prices.list().find((m) => m.sym === rule.sym);
    if (!listed) fail(404, 'no_market', 'no such market: ' + rule.sym);
    const [n] = await d.db
      .select({ n: sql<number>`count(*)::int` })
      .from(calloutAlerts)
      .where(and(eq(calloutAlerts.userId, userId), eq(calloutAlerts.status, 'on')));
    if ((n?.n ?? 0) >= ALERTS_MAX) fail(409, 'too_many', `You have ${ALERTS_MAX} alerts watching: remove one first`);
    /* already true now: nothing to watch (his parser says the same) */
    if (listed!.price != null && marketHit(rule, listed!.price)) fail(400, 'already', 'That has already happened');
    if (rule.k === 'callClose' && callOpen && !(await callOpen(rule.call)))
      fail(400, 'already', 'That call is not open');
    if (rule.k === 'lean' && leanOf && leanHit(rule.want, rule.sym, await leanOf(rule.sym)))
      fail(400, 'already', `Callers already lean ${rule.want} on ${rule.sym}.`);
    if (rule.k === 'zuby' && zubyChg) {
      /* his parser's words */
      const z = await zubyChg(rule.sym, rule.tf);
      if (z == null) fail(400, 'no_read', 'Zuby has no read on that market yet.');
      if ((z! >= 0 ? 1 : -1) === rule.want)
        fail(400, 'already', `Zuby already sees ${rule.sym} going ${rule.want > 0 ? 'up' : 'down'}.`);
    }
    const r: Row = {
      id: 'al_' + randomBytes(8).toString('hex'),
      userId,
      text: text.trim(),
      rule,
      status: 'on',
      createdAt: d.clock(),
      firedAt: null,
      fact: null,
    };
    await d.db.insert(calloutAlerts).values(r);
    watch(r);
    return view(r);
  }

  async function remove(userId: string, id: string) {
    const done = await d.db
      .delete(calloutAlerts)
      .where(and(eq(calloutAlerts.id, id), eq(calloutAlerts.userId, userId)))
      .returning({ id: calloutAlerts.id });
    if (!done.length) fail(404, 'no_alert', 'no such alert');
    unwatch(id);
  }

  /* ---------------- his saved settings ---------------- */

  async function prefs(userId: string) {
    const [r] = await d.db.select().from(calloutPrefs).where(eq(calloutPrefs.userId, userId));
    return r?.data ?? {};
  }
  async function savePrefs(userId: string, saved: Record<string, unknown>) {
    /* merged, never replaced: his store writes what it holds, and EarnDuel's own screens keep a key here too (the bout
       guide's `seenBoutGuide`), which a stale copy must not drop */
    const data = { ...(await prefs(userId)), ...saved };
    if (JSON.stringify(data).length > PREFS_MAX_BYTES) fail(400, 'too_big', 'too much to save');
    await d.db
      .insert(calloutPrefs)
      .values({ userId, data, updatedAt: d.clock() })
      .onConflictDoUpdate({ target: calloutPrefs.userId, set: { data, updatedAt: d.clock() } });
  }

  return {
    async start() {
      const on = await d.db.select().from(calloutAlerts).where(eq(calloutAlerts.status, 'on'));
      for (const r of on) watch(r);
      off = d.prices.listen((b) => {
        for (const [sym, p] of Object.entries(b.px)) {
          const m = bySym.get(sym);
          if (!m) continue;
          for (const r of [...m.values()]) {
            const fact = marketHit(r.rule as AlertRuleWire, p);
            if (fact) void fire(r, fact).catch((e) => d.log.warn({ err: String(e) }, 'alert fire'));
          }
        }
      });
      if (d.timers ?? true) {
        const t = setInterval(
          () => void checkPositions().catch((e) => d.log.warn({ err: String(e) }, 'alert check')),
          POS_MS,
        );
        t.unref();
        timers.push(t);
        const z = setInterval(
          () => void checkZuby().catch((e) => d.log.warn({ err: String(e) }, 'zuby alert check')),
          ZUBY_MS,
        );
        z.unref();
        timers.push(z);
      }
    },
    /** the Zuby service plugs in here (seam 7) */
    linkZuby(chg: (sym: string, tf: string) => Promise<number | null>) {
      zubyChg = chg;
    },
    checkZuby,
    /** the calls service plugs in here (it is made after the alerts) */
    linkCalls(f: {
      lean: (sym: string) => Promise<{ n: number; pL: number } | null>;
      isOpen: (id: string) => Promise<boolean>;
    }) {
      leanOf = f.lean;
      callOpen = f.isOpen;
    },
    /** a call changed (posted or settled): alerts on it closing, and on its market's lean, are checked */
    async callChanged(c: { id: string; sym: string; side: string; status: string; name: string }) {
      if (c.status !== 'open')
        for (const r of [...(byCall.get(c.id)?.values() ?? [])]) {
          const how =
            c.status === 'target'
              ? 'hit its target'
              : c.status === 'stopped'
                ? 'was stopped out'
                : c.status === 'expired'
                  ? 'expired'
                  : 'was closed early';
          await fire(r, `${c.name}’s ${c.sym} ${c.side} ${how}`).catch((e) =>
            d.log.warn({ err: String(e) }, 'alert fire'),
          );
        }
      const lean = byLean.get(c.sym);
      if (lean?.size && leanOf) {
        const C = await leanOf(c.sym);
        for (const r of [...lean.values()]) {
          const rule = r.rule as AlertRuleWire;
          const fact = rule.k === 'lean' ? leanHit(rule.want, c.sym, C) : null;
          if (fact) await fire(r, fact).catch((e) => d.log.warn({ err: String(e) }, 'alert fire'));
        }
      }
    },
    stop() {
      off?.();
      for (const t of timers.splice(0)) clearInterval(t);
    },
    list,
    add,
    remove,
    prefs,
    savePrefs,
    /** for tests: run the position check now */
    checkPositions,
  };
}
export type Alerts = ReturnType<typeof createAlerts>;
