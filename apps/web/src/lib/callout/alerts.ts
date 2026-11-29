// Seam 8 of the Callout integration: his alerts and his saved settings on our server.
// - Alerts (`SEAMS.alerts`): his own sheet parses what you say into a rule; the server keeps it and checks it (a price
//   level, a move, your position's profit or its distance to liquidation); when one fires the server says what happened
//   and his `alertFire` shows it (his note, toast and buttons). His browser check is off.
// - Saved settings (`SEAMS.store`): his `store` (settings, followed coins and analysts, what was seen) reads from and
//   writes to your profile instead of this browser. Plug in before his app starts: his state reads the store at start.
import { alertView, type AlertRuleWire, type AlertView } from '@earnduel/contract';
import { z } from 'zod';
import { alertFire } from '@/callout/core/alerts';
import { callBySid, sidOfCall } from './calls';
import { emit } from '@/callout/core/bus';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { toast } from '@/callout/core/ui';
import { SEAMS, type AlertsSeam, type StoreSeam } from '@/callout/seams';
import type { Alert, AlertRule } from '@/callout/types/alerts';

const POLL_MS = 5000;
/** settings are written together, a moment after the last change */
const SAVE_MS = 800;
const listSchema = z.object({ alerts: z.array(alertView) });
const prefsSchema = z.object({ prefs: z.record(z.string(), z.unknown()) });
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export interface AlertsDeps {
  api: string;
  fetch?: typeof fetch;
}

/** his rule to the server's (every kind is checked there); null when a call it names is not the server's */
function wire(rule: AlertRule): AlertRuleWire | null {
  const base = { sym: rule.pair.s, tf: rule.tf, px0: rule.px0 };
  switch (rule.k) {
    case 'price':
      return { k: 'price', ...base, v: rule.v, dir: rule.dir };
    case 'move':
      return { k: 'move', ...base, pct: rule.pct, dir: rule.dir };
    case 'pnl':
      return { k: 'pnl', ...base, v: rule.v, unit: rule.unit, dir: rule.dir };
    case 'liq':
      return { k: 'liq', ...base, pct: rule.pct };
    case 'callClose': {
      const call = sidOfCall(rule.call);
      return call ? { k: 'callClose', ...base, call } : null;
    }
    case 'lean':
      return { k: 'lean', ...base, want: rule.want };
    case 'zuby':
      return { k: 'zuby', ...base, want: rule.want > 0 ? 1 : -1 };
    default:
      return null;
  }
}

export function connectAlerts(d: AlertsDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  /* his alerts have number ids: the server's ids, numbered here */
  const numOf = new Map<string, number>(),
    idOf = new Map<number, string>();
  let n = 1000;
  const num = (id: string) => {
    let k = numOf.get(id);
    if (k == null) {
      k = ++n;
      numOf.set(id, k);
      idOf.set(k, id);
    }
    return k;
  };
  const told = new Set<string>();
  let prefs: Record<string, unknown> = {};
  let saveT: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  async function call<T>(method: string, path: string, body: unknown, parse: z.ZodType<T>): Promise<T | string> {
    try {
      const r = await doFetch(api + path, {
        method,
        credentials: 'include',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const json: unknown = await r.json().catch(() => null);
      if (r.ok) return parse.parse(json);
      if (r.status === 401) return 'Sign in first';
      const e = apiError.safeParse(json);
      return e.success ? e.data.error.message : 'Something went wrong: try again';
    } catch {
      return 'No connection: try again';
    }
  }

  /** a server alert as his */
  function his(v: AlertView): Alert | null {
    const pair = pairOf(v.rule.sym);
    if (!pair) return null;
    /* a call's alert holds his call itself: unknown until the calls adapter has it */
    const callObj = v.rule.k === 'callClose' ? callBySid(v.rule.call) : null;
    if (v.rule.k === 'callClose' && !callObj) return null;
    const rule = {
      ok: true,
      ...v.rule,
      pair,
      tf: v.rule.tf,
      ...(callObj ? { call: callObj } : {}),
    } as unknown as AlertRule;
    return { id: num(v.id), text: v.text, rule, t0: v.createdAt, px0: v.rule.px0, status: 'on' };
  }

  async function refresh() {
    const r = await call('GET', '/v1/me/alerts', undefined, listSchema);
    if (typeof r === 'string' || stopped) return;
    const list: Alert[] = [];
    for (const v of r.alerts) {
      const prev = ST.alerts.find((a) => a.id === numOf.get(v.id));
      const a = prev ?? his(v);
      if (!a) continue;
      list.push(a);
      /* fired on the server: shown once, through his own alertFire (his note, toast and buttons) */
      if (v.status === 'fired' && v.fact && !told.has(v.id)) {
        told.add(v.id);
        if (a.status === 'on') alertFire(a, v.fact);
      }
    }
    ST.alerts = list;
    emit('alerts');
  }

  const alertsSeam: AlertsSeam = {
    async add(a: Alert, rule: AlertRule) {
      const w = wire(rule);
      if (!w) {
        toast('That kind of alert is not watched yet');
        return false;
      }
      const r = await call('POST', '/v1/me/alerts', { text: a.text, rule: w }, alertView);
      if (typeof r === 'string') {
        toast(r);
        return false;
      }
      /* his alert keeps its place in the list, under the server's id from now on */
      const k = a.id;
      numOf.set(r.id, k);
      idOf.set(k, r.id);
      return true;
    },
    remove(id: number) {
      const sid = idOf.get(id);
      if (sid)
        void call('POST', `/v1/me/alerts/${encodeURIComponent(sid)}/remove`, {}, z.object({ ok: z.literal(true) }));
    },
  };

  const storeSeam: StoreSeam = {
    get: (k) => prefs[k],
    set(k, v) {
      prefs = { ...prefs, [k]: v };
      if (saveT) clearTimeout(saveT);
      saveT = setTimeout(() => void call('PUT', '/v1/me/prefs', { prefs }, z.object({ ok: z.literal(true) })), SAVE_MS);
    },
  };

  const ready = (async () => {
    const p = await call('GET', '/v1/me/prefs', undefined, prefsSchema);
    if (typeof p !== 'string') prefs = p.prefs;
    SEAMS.store = storeSeam;
    SEAMS.alerts = alertsSeam;
    await refresh();
  })();
  const timer = setInterval(() => void refresh(), POLL_MS);

  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      clearInterval(timer);
      if (saveT) clearTimeout(saveT);
      if (SEAMS.alerts === alertsSeam) SEAMS.alerts = null;
      if (SEAMS.store === storeSeam) SEAMS.store = null;
    },
  };
}
