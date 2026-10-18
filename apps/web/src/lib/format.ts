// How numbers, money and times read on screen. Times are always the room's (its time zone, labelled).
import { FORMAT_NAME, type Play } from '@earnduel/contract';

export const formatName = (p: Play) => FORMAT_NAME[p];
export const fieldText = (size: number) => (size === 1 ? 'Solo' : `${size} traders`);

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** $1,234 or $12.40 (cents under $1,000) */
export const money = (n: number) => (Math.abs(n) >= 1000 ? usd0.format(n) : usd2.format(n));
/** +$12.40 / −$3.10 / $0.00 */
export const signedMoney = (n: number) => (n > 0.004 ? '+' : n < -0.004 ? '−' : '') + money(Math.abs(n));
export const pct = (n: number, d = 2) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d) + '%';
export const price = (n: number | null | undefined) =>
  n == null
    ? '—'
    : n >= 1000
      ? n.toLocaleString('en-US', { maximumFractionDigits: 1 })
      : n >= 10
        ? n.toFixed(2)
        : n >= 1
          ? n.toFixed(4) // a market near $1 moves in the third and fourth decimal
          : n.toPrecision(4);

/** the decimals `price` shows for a price this size (a chart's axis uses the same, so the two always agree) */
export const priceDecimals = (n: number) =>
  n >= 1000 ? 1 : n >= 10 ? 2 : n >= 1 ? 4 : Math.min(8, Math.max(4, 3 - Math.floor(Math.log10(Math.max(n, 1e-8)))));

/** 29:49 · 1:02:03 */
export function clock(ms: number) {
  const t = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    s = t % 60;
  const mm = String(m).padStart(h ? 2 : 2, '0'),
    ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const validTz = (tz?: string | null) => {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};
/** "18:30 GMT+1" in the room's zone (or the viewer's own when the room has none) */
export function timeIn(at: number, tz?: string | null) {
  const o: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
    ...(validTz(tz) ? { timeZone: tz! } : {}),
  };
  return new Intl.DateTimeFormat('en-GB', o).format(new Date(at));
}
/** "Saturday 10 October" in the room's zone */
export function dayIn(at: number, tz?: string | null) {
  const o: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(validTz(tz) ? { timeZone: tz! } : {}),
  };
  return new Intl.DateTimeFormat('en-GB', o).format(new Date(at));
}
/** "in 1 h 20 min" / "in 5 min" / "now" */
export function until(at: number, now = Date.now()) {
  const m = Math.round((at - now) / 60000);
  if (m <= 0) return 'now';
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** "7 Oct, 14:05" in the viewer's zone */
export const shortWhen = (at: number) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(at));

/** the browser's IANA zone, sent when a room is made */
export const localTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

export const greeting = (d = new Date()) =>
  d.getHours() < 12 ? 'Good morning' : d.getHours() < 17 ? 'Good afternoon' : 'Good evening';
