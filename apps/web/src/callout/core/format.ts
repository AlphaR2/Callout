/**
 * Small pure helpers: number and time formatting, colours for canvas drawing.
 * (Prototype: the helpers at the top of engine.js, plus `countdown` from ui1.js.)
 * Negative amounts use the real minus sign U+2212 '−', not a hyphen.
 */

/** Keep `v` between `a` (lowest) and `b` (highest). */
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Escape text for use inside an HTML string (& < > "). */
export const esc = (t: unknown): string => String(t).replace(/[&<>"]/g, (c) => ESC[c]);

/** A random number from the standard normal distribution (mean 0, standard deviation 1). */
export function gauss(): number {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Two digits with a leading zero: 7 → '07'. */
export const pad2 = (n: number | string): string => String(n).padStart(2, '0');

/** How many decimals a price of this size is shown with: 2 from $10, 3 from $1, 4 from 1¢, 6 from 0.0001, else 8. */
export const dec = (p: number): number => (p >= 10 ? 2 : p >= 1 ? 3 : p >= .01 ? 4 : p >= .0001 ? 6 : 8);

/** A price in full, with thousands separators and `dec(p)` decimals: 98420.5 → '98,420.50'. */
export const fmt = (p: number): string => p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) });

/** A price in short: whole dollars from $1,000 up ('98,421'), otherwise the same as `fmt`. */
export const short = (p: number): string => (p >= 1000 ? Math.round(p).toLocaleString('en-US') : fmt(p));

/** A dollar amount without its sign: -12.5 → '$12.50'. */
export const money = (v: number): string => '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A signed dollar amount: '+$12.50' or '−$12.50'. Zero is '+$0.00'. */
export const sgnUsd = (v: number): string => (v >= 0 ? '+' : '−') + money(v);

/** A signed percentage with `d` decimals (default 2): '+1.50%' or '−0.25%'. */
export const sgnPct = (v: number, d = 2): string => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + '%';

/** Seconds as minutes:seconds, e.g. 75.9 → '1:15'. Minutes are not capped at 59. */
export const mmss = (t: number): string => Math.floor(t / 60) + ':' + pad2(Math.floor(t % 60));

/** How long ago, from a duration in ms: 'just now', '5m ago', '3h ago', '2d ago'. */
export const agoTxt = (ms: number): string => {
  const m = Math.round(ms / 6e4);
  return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago';
};

/** A quantity of an asset with its symbol: whole units from 1,000 up, otherwise 4 significant digits. */
export const qtyFmt = (q: number, s: string): string => (q >= 1000 ? Math.round(q).toLocaleString() : q.toPrecision(4)) + ' ' + s;

/** A round grid step (1, 2, 5 or 10 times a power of ten) near `r`, for axis lines. */
export function niceStep(r: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(r))), n = r / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}

/** The palette for canvas drawing, as hex strings. Mirrors the CSS colour tokens of the stylesheet. */
export const C = {
  ink: '#0B0C0E', ink2: '#16181D', ink3: '#20232A', line: '#2F333B', bone: '#F3F3EE', mut: '#A2A6B0', dim: '#5C606B',
  up: '#3DDC84', dn: '#F0445A', ai: '#8E7CF8', live: '#F0445A', signal: '#F3F3EE', amber: '#A2A6B0', volt: '#D7F04A',
} as const;

/** A '#RRGGBB' colour with alpha `a` (0 to 1) as a CSS `rgba(...)` string. */
export const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`;
};

/** Time left, from ms: 'm:ss' under an hour ('4:05'), 'Hh MMm' from an hour up ('1h 02m'). Never below '0:00'. */
export const countdown = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s >= 3600 ? Math.floor(s / 3600) + 'h ' + pad2(Math.floor(s % 3600 / 60)) + 'm' : Math.floor(s / 60) + ':' + pad2(s % 60);
};
