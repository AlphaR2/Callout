// The champion's confetti: two cannons from the bottom corners and a rain from the top, in the kit's colours, for five
// seconds. The pieces come from a fixed seed and every position is computed from the start time, so any frame can be
// drawn again exactly (the same rule as every other move on the stage).
import { C } from './tokens';

export const CONFETTI_MS = 5_000;
/** when the rest of the field comes in under the champion (the crowd's boo is timed to it) */
export const CHAMP_REST_MS = 2_000;

const COLOURS = [C.volt, C.signal, C.long, C.paper, C.violet, C.amber, C.volt] as const;
/** px a second: how fast a strip of paper falls once the air has it */
const FALL = 260;

interface Piece {
  /** 0 left cannon, 1 right cannon, 2 rain */
  from: 0 | 1 | 2;
  x: number;
  delay: number;
  vx: number;
  vy: number;
  spin: number;
  wobble: number;
  w: number;
  h: number;
  colour: string;
}

/* mulberry32: a small seeded generator, so the pieces are the same on every frame and every machine */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const PIECES: Piece[] = (() => {
  const r = seeded(20261016);
  const out: Piece[] = [];
  for (let i = 0; i < 340; i++) {
    const from = (i < 120 ? 0 : i < 240 ? 1 : 2) as Piece['from'];
    out.push({
      from,
      x: r(),
      delay: from === 2 ? 0.25 + r() * 2.2 : r() * 0.5 + (i % 3) * 0.35,
      vx: from === 2 ? (r() - 0.5) * 120 : 600 + r() * 1_000,
      vy: from === 2 ? 220 + r() * 260 : -(1_700 + r() * 1_100),
      spin: (r() - 0.5) * 14,
      wobble: r() * Math.PI * 2,
      w: 18 + r() * 20,
      h: 9 + r() * 11,
      colour: COLOURS[Math.floor(r() * COLOURS.length)]!,
    });
  }
  return out;
})();

/** Draw the confetti `now - at` ms after it started, on a `w`×`h` picture (the stage is 1920×1080). Nothing after five
 *  seconds. */
export function confetti(ctx: CanvasRenderingContext2D, at: number, now: number, w = 1920, h = 1080) {
  const ms = now - at;
  if (ms < 0 || ms >= CONFETTI_MS) return;
  const k = Math.max(0.45, Math.min(w / 1920, h / 1080) * 1.1);
  const fade = ms > CONFETTI_MS - 900 ? (CONFETTI_MS - ms) / 900 : 1;
  ctx.save();
  for (const p of PIECES) {
    const t = ms / 1000 - p.delay;
    if (t <= 0) continue;
    let x: number, y: number;
    if (p.from === 2) {
      x = p.x * w + p.vx * t * k + Math.sin(t * 3 + p.wobble) * 36 * k;
      y = -30 * k + p.vy * t * k;
    } else {
      /* a cannon: up and in from its corner, slowed by the air, then fluttering down at paper's slow fall */
      const drag = 1 - Math.exp(-1.6 * t);
      const dir = p.from === 0 ? 1 : -1;
      x = (p.from === 0 ? -20 * k : w + 20 * k) + (dir * p.vx * drag * k) / 1.6;
      y = h + 20 * k + ((p.vy * drag) / 1.6) * k + FALL * t * k;
      x += Math.sin(t * 4 + p.wobble) * 18 * k;
    }
    if (y > h + 60 * k || x < -60 * k || x > w + 60 * k) continue;
    const turn = p.spin * t + p.wobble;
    const flip = Math.cos(turn * 1.7);
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.fillStyle = p.colour;
    ctx.translate(x, y);
    ctx.rotate(turn);
    /* a strip of paper turning over: its height swings through zero */
    ctx.fillRect((-p.w / 2) * k, (-p.h / 2) * flip * k, p.w * k, p.h * flip * k);
    ctx.restore();
  }
  ctx.restore();
}
