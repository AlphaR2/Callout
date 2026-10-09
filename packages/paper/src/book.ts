// Order-book arithmetic and small pure helpers, ported from the V7 Paper core (work/v5/ed-paper-core.js at v7-final).

/** [price, size] */
export type Level = [number, number];
export interface Book {
  /** best first: highest bid first */
  bids: Level[];
  /** best first: lowest ask first */
  asks: Level[];
  /** when the book was received (ms) */
  t: number;
}

export const num = (v: unknown): number => {
  if (v == null || v === '') return NaN;
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : NaN;
};
export const round = (v: number, d = 2): number => {
  const k = 10 ** d;
  return Math.round(v * k) / k;
};

/** Walk one side of a book for a base quantity: the average price a taker would really get. */
export function walk(levels: Level[], qty: number): { filled: number; avg: number | null; short: boolean } {
  let rem = qty,
    cost = 0,
    got = 0;
  for (let i = 0; i < levels.length && rem > 1e-12; i++) {
    const [p, q] = levels[i]!;
    const take = Math.min(rem, q);
    cost += take * p;
    got += take;
    rem -= take;
  }
  return { filled: got, avg: got > 0 ? cost / got : null, short: rem > 1e-9 };
}

export const depth = (levels: Level[]): number => levels.reduce((a, l) => a + l[1], 0);
export const midOf = (b: Pick<Book, 'bids' | 'asks'> | null | undefined): number | null =>
  b && b.bids.length && b.asks.length ? (b.bids[0]![0] + b.asks[0]![0]) / 2 : null;

/** Levels kept per side: a taker's walk and the book on screen never need more, and every room keeps a history of books. */
export const MAX_LEVELS = 50;

/** Normalise one side of a feed's book: numbers, positive sizes, best first, at most MAX_LEVELS. A feed that sends
 *  something that is not a list of pairs gives an empty side instead of an exception. */
export function side(levels: ReadonlyArray<readonly [unknown, unknown]> | null | undefined, bids: boolean): Level[] {
  const out: Level[] = [];
  if (!Array.isArray(levels)) return out;
  for (const l of levels) {
    if (!Array.isArray(l)) continue;
    const p = num(l[0]),
      q = num(l[1]);
    if (Number.isFinite(p) && q > 0) out.push([p, q]);
  }
  out.sort((a, b) => (bids ? b[0] - a[0] : a[0] - b[0]));
  return out.length > MAX_LEVELS ? out.slice(0, MAX_LEVELS) : out;
}

/** FNV-1a, two seeds: a 64-bit hex fingerprint (the V7 fill chain's hash; portable, no crypto needed). */
function fnv(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
export const hash64 = (s: string): string =>
  fnv(s, 2166136261).toString(16).padStart(8, '0') + fnv(s, 3166136261).toString(16).padStart(8, '0');

/** A seeded random number generator (mulberry32): the same seed gives the same numbers. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
