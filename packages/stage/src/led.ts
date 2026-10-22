// EarnDuel · LED timer: every countdown on air is drawn in seven-segment digits (the design system's LED digit, colon and
// timer). A digit is 26.8 × 38 and advances 31.8; a colon advances 13; the unlit segments stay faintly visible.
import { alpha, C } from './tokens';

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];

const H: Pt[] = [
  [0, 2],
  [2.2, 0],
  [14.2, 0],
  [16, 2],
  [13.8, 4],
  [1.8, 4],
];
const V: Pt[] = [
  [3.3, 0],
  [5.1, 2],
  [4, 13],
  [1.8, 15],
  [0, 13],
  [1.1, 2],
];
const SEGS: Record<string, readonly [number, number, Pt[]]> = {
  a: [6.6, 0, H],
  b: [20.2, 3, V],
  c: [18.5, 20, V],
  d: [3.2, 34, H],
  e: [0.5, 20, V],
  f: [2.2, 3, V],
  g: [4.9, 17, H],
};
const DIGIT: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};
const ADV = 31.8,
  COLON = 13,
  TAIL = 5;

/** the drawn width of `s` at height `h` */
export function ledWidth(s: string, h: number) {
  let x = 0;
  for (const ch of s) x += ch === ':' ? COLON : ADV;
  return Math.max(0, x - TAIL) * (h / 38);
}

/** `s` (digits and colons) in LED segments, its top left at (x, y), `h` tall; `lit` null draws every segment unlit
 *  (the blink at zero). The lit segments glow in their own colour. */
export function led(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  h: number,
  lit: string | null,
  o: { align?: 'left' | 'center' | 'right'; glow?: boolean } = {},
) {
  const k = h / 38;
  const w = ledWidth(s, h);
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const on = new Shapes(),
    off = new Shapes();
  let cx = 0;
  for (const ch of s) {
    if (ch === ':') {
      (lit ? on : off).rect(cx + 3.3, 11, 4, 4).rect(cx + 2.7, 24, 4, 4);
      cx += COLON;
      continue;
    }
    const segs = (lit && DIGIT[ch]) || '';
    for (const id of 'abcdefg') {
      const [sx, sy, shape] = SEGS[id]!;
      (segs.includes(id) ? on : off).poly(shape, cx + sx, sy);
    }
    cx += ADV;
  }
  ctx.save();
  ctx.translate(x0, y);
  ctx.scale(k, k);
  off.fill(ctx, alpha(C.ink700, 0.28));
  if (lit) {
    if (o.glow !== false) {
      ctx.shadowColor = alpha(lit, 0.4);
      ctx.shadowBlur = Math.max(3, h / 9);
    }
    on.fill(ctx, lit);
  }
  ctx.restore();
  return w;
}

/** one path of polygons and rectangles, filled at once (one glow pass for every lit segment) */
class Shapes {
  private ops: Array<(ctx: Ctx) => void> = [];
  poly(pts: Pt[], dx: number, dy: number) {
    this.ops.push((ctx) => {
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(dx + px, dy + py) : ctx.moveTo(dx + px, dy + py)));
      ctx.closePath();
    });
    return this;
  }
  rect(x: number, y: number, w: number, h: number) {
    this.ops.push((ctx) => ctx.rect(x, y, w, h));
    return this;
  }
  fill(ctx: Ctx, col: string) {
    if (!this.ops.length) return;
    ctx.beginPath();
    for (const op of this.ops) op(ctx);
    ctx.fillStyle = col;
    ctx.fill();
  }
}
