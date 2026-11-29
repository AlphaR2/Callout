/**
 * Zuby's price forecast and the record of how its forecasts turned out.
 * (Prototype: the "Kronos stand-in" section of engine.js.)
 *
 * Same contract as a hosted forecasting endpoint: recent candles in, a predicted path with a range out.
 * In production this is a server call; here a statistical stand-in keeps the library self-contained.
 */
import type { Candle, Forecast, ForecastStep, ZubyRecordKeeper } from '../types/market';
import { emit } from './bus';
import { clamp } from './format';
import { PAIRS } from './market';
import { every } from './timers';
import { SEAMS } from '../seams';

/** How many candles ahead a forecast looks, and how many must pass before it is graded. */
export const KSTEPS = 24;

/**
 * Forecast `steps` candles ahead from candle index `t` of `cs`, looking only at candles up to `t`.
 * Returns null when `t` is below 5 (too little history). The result depends only on the candles and on the
 * id of candle `t`, so asking again for the same candle gives the same forecast.
 */
export function forecast(cs: Candle[], t: number, steps: number = KSTEPS): Forecast | null {
  const w = Math.min(64, t);
  if (w < 5) return null;
  const base = cs[t].c, rets: number[] = [];
  for (let i = t - w + 1; i <= t; i++) rets.push(Math.log(cs[i].c / cs[i - 1].c));
  const mu = rets.reduce((a, b) => a + b, 0) / rets.length,
    sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / rets.length) || .0005;
  const m = Math.min(20, t);
  let sx = 0,
    sy = 0,
    sxy = 0,
    sxx = 0;
  for (let j = 0; j < m; j++) {
    const y = Math.log(cs[t - m + 1 + j].c);
    sx += j;
    sy += y;
    sxy += j * y;
    sxx += j * j;
  }
  const slope = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1),
    drift = clamp(0.55 * slope + 0.45 * mu, -0.1 * sd, 0.1 * sd);
  /* with a server: seeded by the candle's start time in minutes, so the server and every viewer see one forecast (seams.ts) */
  let seed = ((SEAMS.zuby ? Math.floor(cs[t].t / 6e4) : cs[t].id) * 7919 + 13) % 233280;
  const rnd = (): number => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const path: ForecastStep[] = [];
  let p = base, s = base;
  for (let j = 1; j <= steps; j++) {
    const d = drift * Math.exp(-j / 28);
    p *= Math.exp(d);
    const g = (rnd() + rnd() + rnd() - 1.5) * sd * 1.15, o = s;
    s = s * Math.exp(d + g);
    path.push({ m: p, lo: p * Math.exp(-.6 * sd * Math.sqrt(j)), hi: p * Math.exp(.6 * sd * Math.sqrt(j)), o, c: s });
  }
  return { tId: cs[t].id, steps, path, chg: (path[steps - 1].m / base - 1) * 100 };
}

/** Zuby's forecast record and your record against it. See `ZubyRecordKeeper` for every field and method. */
export const KR: ZubyRecordKeeper = {
  hist: [], live: {}, you: { w: 0, l: 0 }, streak: 0,
  gradeAt(pair, tf, cs, t) {
    const K = forecast(cs, t);
    if (!K || !cs[t + KSTEPS]) return null;
    const act = (cs[t + KSTEPS].c / cs[t].c - 1) * 100;
    return { pair, tf, pred: K.chg, act, hit: Math.sign(act) === Math.sign(K.chg), at: Date.now() };
  },
  seed() {
    if (SEAMS.zuby) return; /* with a server, the record is the server's: nothing back-dated (seams.ts) */
    PAIRS.forEach((p) => {
      const s = p.get('1m'), cs = s.c, n = cs.length;
      for (let k = 0; k < 7; k++) {
        const t = n - 1 - KSTEPS - k * 14;
        if (t < 70) break;
        const g = this.gradeAt(p, '1m', cs, t);
        if (g) { g.at = Date.now() - (k * 14 + KSTEPS) * 6e4; this.hist.push(g); }
      }
    });
    this.hist.sort((a, b) => b.at - a.at);
  },
  track(pair, tf, K) {
    const key = pair.s + '|' + tf;
    if (this.live[key] && this.live[key].tId === K.tId) return;
    this.live[key] = { pair, tf, tId: K.tId };
  },
  record(n = 50) {
    if (SEAMS.zuby) return SEAMS.zuby.record(); /* graded on the server (seams.ts) */
    const h = this.hist.slice(0, n),
      hits = h.filter((x) => x.hit).length;
    return { n: h.length, hits, pct: h.length ? Math.round((hits / h.length) * 100) : 0 };
  },
  poll() {
    if (SEAMS.zuby) return; /* the server grades (seams.ts) */
    for (const key in this.live) {
      const L = this.live[key], cs = L.pair.get(L.tf).c, i = cs.findIndex((c) => c.id === L.tId);
      if (i < 0) { delete this.live[key]; continue; }
      if (cs.length - 1 < i + KSTEPS + 1) continue;
      const g = this.gradeAt(L.pair, L.tf, cs, i);
      delete this.live[key];
      if (g) { this.hist.unshift(g); emit('krGraded', g); }
    }
  },
};

let started = false;
/**
 * Seed Zuby's record from 1-minute history (the prototype did this from core.js once the pairs existed) and
 * start checking every 2 seconds for tracked forecasts that are ready to grade.
 * Safe to call more than once; only the first call counts.
 */
export function init(): void {
  if (started) return;
  started = true;
  KR.seed();
  every(2000, () => KR.poll());
}
