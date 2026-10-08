// The colour cards of V7's round caller, drawn in the data layout's left zone (64,180 · 1280×720) beside the camera the
// card is about: the P&L race, the leaderboard, "if the round ended now", hot and cold. Every figure is on the cue, and every
// figure on the cue is the public board's: a trader's realised profit after fees and their rank, never their account.
import type { Cue } from '@earnduel/contract';
import { fillRR, money, text, type Ctx } from './draw';
import type { Rect } from './types';
import { alpha, C } from './tokens';

type CardData = Extract<Cue, { kind: 'card' }>['data'];

const tone = (n: number) => (n > 0.004 ? C.long : n < -0.004 ? C.short : C.paper);
const LINES = [C.volt, C.signal, C.amber, C.violet, C.long, C.short, C.ink300, C.paper];

function frame(ctx: Ctx, z: Rect, kicker: string) {
  fillRR(ctx, z, 14, C.ink900, C.ink700);
  text(ctx, kicker, z.x + 40, z.y + 52, 'label', 20, C.signal, { max: z.w - 80 });
}

/** the P&L race: every trader's net over the last minutes, one line each, named at the line's end */
function race(ctx: Ctx, z: Rect, d: CardData) {
  const series = (d.series ?? []).filter((s) => s.pts.length > 1);
  const plot: Rect = { x: z.x + 40, y: z.y + 100, w: z.w - 360, h: z.h - 160 };
  if (!series.length) {
    text(ctx, 'The race starts as the first trades are made.', z.x + 40, z.y + 160, 'body', 28, C.ink500);
    return;
  }
  const all = series.flatMap((s) => s.pts).concat(0);
  let lo = Math.min(...all),
    hi = Math.max(...all);
  const pad = Math.max(2, (hi - lo) * 0.12);
  lo -= pad;
  hi += pad;
  const n = Math.max(...series.map((s) => s.pts.length));
  const X = (i: number, len: number) => plot.x + ((i + (n - len)) / Math.max(1, n - 1)) * plot.w;
  const Y = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo)) * plot.h;
  /* the zero line */
  ctx.save();
  ctx.strokeStyle = C.ink700;
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plot.x, Y(0));
  ctx.lineTo(plot.x + plot.w, Y(0));
  ctx.stroke();
  ctx.restore();
  text(ctx, '$0', plot.x, Y(0) - 8, 'label', 14, C.ink500);
  const ends: Array<{ y: number; name: string; net: number; c: string }> = [];
  series.forEach((s, k) => {
    const col = LINES[k % LINES.length]!;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    s.pts.forEach((v, i) => (i ? ctx.lineTo(X(i, s.pts.length), Y(v)) : ctx.moveTo(X(i, s.pts.length), Y(v))));
    ctx.stroke();
    ctx.restore();
    ends.push({ y: Y(s.pts[s.pts.length - 1]!), name: s.name, net: s.net, c: col });
  });
  /* the end labels, nudged apart so two close lines are both readable */
  ends.sort((p, q) => p.y - q.y);
  for (let i = 1; i < ends.length; i++) if (ends[i]!.y - ends[i - 1]!.y < 40) ends[i]!.y = ends[i - 1]!.y + 40;
  for (const e of ends) {
    const x = plot.x + plot.w + 24;
    ctx.save();
    ctx.fillStyle = e.c;
    ctx.beginPath();
    ctx.arc(x, e.y - 8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, e.name, x + 18, e.y - 2, 'name', 24, C.paper, { max: 190 });
    text(ctx, money(e.net), x + 18, e.y + 26, 'value', 20, tone(e.net), { max: 190 });
  }
}

/** the leaderboard: ranked by realised profit after fees; open P&L shown, never ranked; the cut line when there is one */
function board(ctx: Ctx, z: Rect, d: CardData) {
  const rows = d.rows.slice(0, 8);
  const rh = Math.min(76, (z.h - 130) / Math.max(1, rows.length));
  rows.forEach((r, i) => {
    const y = z.y + 100 + i * rh;
    const lead = i === 0;
    fillRR(
      ctx,
      { x: z.x + 32, y, w: z.w - 64, h: rh - 10 },
      14,
      lead ? alpha(C.volt, 0.1) : C.ink950,
      lead ? alpha(C.volt, 0.5) : C.ink700,
    );
    text(ctx, String(r.rank), z.x + 68, y + rh / 2 + 8, 'big', 30, lead ? C.volt : C.ink300);
    text(ctx, r.name, z.x + 140, y + rh / 2 + 8, 'name', 30, r.out ? C.ink500 : C.paper, { max: 520 });
    if (r.locked) text(ctx, 'LOCKED', z.x + 680, y + rh / 2 + 6, 'label', 16, C.amber);
    text(ctx, money(r.open), z.x + z.w - 330, y + rh / 2 + 8, 'value', 24, C.ink300, { align: 'right' });
    text(ctx, money(r.net), z.x + z.w - 56, y + rh / 2 + 8, 'big', 32, tone(r.net), { align: 'right' });
  });
  text(ctx, 'REALISED AFTER FEES · OPEN SHOWN, NEVER RANKED', z.x + 40, z.y + z.h - 24, 'label', 14, C.ink500);
}

/** "if the round ended now": who goes through and who does not, and how far apart the line is */
function ended(ctx: Ctx, z: Rect, d: CardData) {
  const rows = d.rows.filter((r) => !r.out).slice(0, 8);
  const keep = d.keep ?? 0;
  const rh = Math.min(72, (z.h - 190) / Math.max(1, rows.length));
  if (keep && rows.length > keep) {
    const gap = Math.abs(rows[keep - 1]!.net - rows[keep]!.net);
    text(ctx, 'THE CUT LINE', z.x + z.w - 40, z.y + 52, 'label', 20, C.amber, { align: 'right' });
    text(
      ctx,
      `${money(gap).replace(/^[+−]/, '')} apart`,
      z.x + z.w - 40,
      z.y + (d.big ? 128 : 108),
      d.big ? 'big' : 'value',
      d.big ? 56 : 30,
      C.paper,
      {
        align: 'right',
      },
    );
  }
  rows.forEach((r, i) => {
    const y = z.y + 170 + i * rh;
    const through = !keep || i < keep;
    fillRR(
      ctx,
      { x: z.x + 32, y, w: z.w - 64, h: rh - 10 },
      14,
      through ? alpha(C.long, 0.08) : alpha(C.short, 0.08),
      through ? alpha(C.long, 0.45) : alpha(C.short, 0.45),
    );
    text(ctx, String(r.rank), z.x + 68, y + rh / 2 + 8, 'big', 28, through ? C.long : C.short);
    text(ctx, r.name, z.x + 140, y + rh / 2 + 8, 'name', 28, C.paper, { max: 520 });
    text(ctx, through ? 'THROUGH' : 'OUT', z.x + 700, y + rh / 2 + 6, 'label', 16, through ? C.long : C.short);
    text(ctx, money(r.net), z.x + z.w - 56, y + rh / 2 + 8, 'big', 30, tone(r.net), { align: 'right' });
  });
}

/** hot and cold: each trader's change in net over the last two minutes, a bar either side of the middle */
function hot(ctx: Ctx, z: Rect, d: CardData) {
  const moves = d.moves ?? [];
  if (!moves.length) {
    text(ctx, 'No one has moved yet.', z.x + 40, z.y + 160, 'body', 28, C.ink500);
    return;
  }
  const mid = z.x + z.w * 0.56;
  const reach = Math.max(1, ...moves.map((m) => Math.abs(m.d)));
  const rh = Math.min(76, (z.h - 150) / moves.length);
  ctx.save();
  ctx.strokeStyle = C.ink700;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mid, z.y + 96);
  ctx.lineTo(mid, z.y + z.h - 40);
  ctx.stroke();
  ctx.restore();
  moves.forEach((m, i) => {
    const y = z.y + 110 + i * rh;
    const w = (Math.abs(m.d) / reach) * (z.w * 0.3);
    text(ctx, m.name, z.x + 40, y + rh / 2 + 6, 'name', 28, C.paper, { max: 300 });
    const hotter = m.d >= 0;
    fillRR(ctx, { x: hotter ? mid : mid - w, y: y + 8, w: Math.max(6, w), h: rh - 26 }, 8, hotter ? C.long : C.short);
    text(ctx, money(m.d), hotter ? mid + w + 16 : mid - w - 16, y + rh / 2 + 6, 'value', 24, tone(m.d), {
      align: hotter ? 'left' : 'right',
    });
  });
  text(ctx, 'COLD', mid - 24, z.y + z.h - 14, 'label', 14, C.short, { align: 'right' });
  text(ctx, 'HOT', mid + 24, z.y + z.h - 14, 'label', 14, C.long);
}

const KICKER: Record<string, string> = {
  race: 'THE P&L RACE',
  board: 'THE LEADERBOARD',
  ended: 'IF THE ROUND ENDED NOW',
  hot: 'HOT AND COLD · THE LAST 2 MINUTES',
};

/** a colour card in the data layout's zone */
export function colourCard(ctx: Ctx, z: Rect, d: CardData, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  frame(ctx, z, `${KICKER[d.card] ?? d.card}${d.label ? ' · ' + d.label : ''}`);
  switch (d.card) {
    case 'race':
      race(ctx, z, d);
      break;
    case 'board':
      board(ctx, z, d);
      break;
    case 'ended':
      ended(ctx, z, d);
      break;
    case 'hot':
      hot(ctx, z, d);
      break;
    default:
      break;
  }
  ctx.restore();
}

/** the line under a trader's name in the spotlight, on the "gap" card: where they stand against the one above, the one
 *  below and the cut line (all the board's) */
export function gapLine(d: CardData, seat: string | null): string | null {
  const i = d.rows.findIndex((r) => r.seat === seat);
  if (i < 0) return null;
  const me = d.rows[i]!;
  const above = d.rows[i - 1],
    below = d.rows[i + 1];
  const bit = above
    ? `BEHIND ${above.name} BY ${money(above.net - me.net).replace(/^[+−]/, '')}`
    : below
      ? `LEADS ${below.name} BY ${money(me.net - below.net).replace(/^[+−]/, '')}`
      : 'ALONE ON THE BOARD';
  const keep = d.keep ?? 0;
  const cut = keep && d.rows.length > keep ? (me.rank <= keep ? ' · INSIDE THE CUT' : ' · BELOW THE CUT LINE') : '';
  return bit + cut;
}
