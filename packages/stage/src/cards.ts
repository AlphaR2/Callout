// The colour cards of V7's round caller, drawn in the data layout's left zone (64,180 · 1280×720) beside the camera the
// card is about: the P&L race, the leaderboard, "if the round ended now", hot and cold. Every figure is on the cue, and
// those cards carry the public board's figures only. `terminal` is the founder's window (V7 Split · screen): one
// trader's chart, trades, fills and risk, which the programme may show (rule 2 in docs/RULES.md) and no seat ever receives.
import type { Cue } from '@earnduel/contract';
import { atHandle, fillRR, money, pctText, text, type Ctx } from './draw';
import type { Rect } from './types';
import { alpha, C } from './tokens';

type CardData = Extract<Cue, { kind: 'card' }>['data'];
type TerminalData = Extract<Cue, { kind: 'terminal' }>['data'];

const tone = (n: number) => (n > 0.004 ? C.long : n < -0.004 ? C.short : C.paper);
const LINES = [C.volt, C.signal, C.amber, C.violet, C.long, C.short, C.ink300, C.paper];

function frame(ctx: Ctx, z: Rect, kicker: string, title?: string) {
  fillRR(ctx, z, 22, alpha(C.ink900, 0.97), C.ink700, 1.5);
  text(ctx, kicker, z.x + 40, z.y + 50, 'label', 15, C.volt, { max: z.w * 0.55 });
  if (title) text(ctx, title, z.x + 40, z.y + 98, 'head', 36, C.paper, { max: z.w * 0.62 });
}

/** the line at the top right of a card that says what the numbers are, so a viewer who joins now can read the table */
function legend(ctx: Ctx, z: Rect, s: string) {
  text(ctx, s, z.x + z.w - 40, z.y + 56, 'label', 14, C.ink300, { align: 'right', max: 420 });
}

/** the P&L race: every trader's net over the last minutes, one line each, named at the line's end */
function race(ctx: Ctx, z: Rect, d: CardData) {
  const series = (d.series ?? []).filter((s) => s.pts.length > 1);
  const plot: Rect = { x: z.x + 40, y: z.y + 130, w: z.w - 360, h: z.h - 190 };
  if (!series.length) {
    text(ctx, 'The race starts as the first trades are made.', z.x + 40, z.y + 180, 'body', 28, C.ink500);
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
  const openOf = new Map(d.rows.map((r) => [r.seat, r.open]));
  const ends: Array<{ y: number; name: string; net: number; open: number | null; c: string }> = [];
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
    ends.push({
      y: Y(s.pts[s.pts.length - 1]!),
      name: s.name,
      net: s.net,
      open: d.score === 'pnl' ? null : (openOf.get(s.seat) ?? null),
      c: col,
    });
  });
  /* the end labels, nudged apart so two close lines are both readable */
  ends.sort((p, q) => p.y - q.y);
  /* a label is a name and an amount, about 56 px tall: keep them apart, and inside the card */
  const GAP = ends.some((e) => e.open != null) ? 78 : 58;
  for (let i = 1; i < ends.length; i++) if (ends[i]!.y - ends[i - 1]!.y < GAP) ends[i]!.y = ends[i - 1]!.y + GAP;
  const over = ends.length ? ends[ends.length - 1]!.y - (z.y + z.h - 40) : 0;
  if (over > 0) for (const e of ends) e.y -= over;
  for (const e of ends) {
    const x = plot.x + plot.w + 24;
    ctx.save();
    ctx.fillStyle = e.c;
    ctx.beginPath();
    ctx.arc(x, e.y - 8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const handle = atHandle(e.name);
    text(ctx, handle, x + 18, e.y - 2, 'name', 22, C.paper, { max: 190 });
    text(ctx, money(e.net), x + 18, e.y + 26, 'value', 20, tone(e.net), { max: 190 });
    if (e.open != null) text(ctx, `OPEN ${money(e.open)}`, x + 18, e.y + 48, 'label', 14, C.ink300, { max: 190 });
  }
}

/** the leaderboard: ranked by realised profit; open P&L shown, never ranked; the cut line when there is one */
function board(ctx: Ctx, z: Rect, d: CardData) {
  const rows = d.rows.slice(0, 8);
  const pnl = d.score === 'pnl';
  const rh = Math.min(72, (z.h - 180) / Math.max(1, rows.length));
  if (!pnl) {
    text(ctx, 'OPEN', z.x + z.w - 330, z.y + 124, 'label', 12, C.ink500, { align: 'right' });
    text(ctx, 'REALISED', z.x + z.w - 56, z.y + 124, 'label', 12, C.ink500, { align: 'right' });
  }
  rows.forEach((r, i) => {
    const y = z.y + 140 + i * rh;
    const lead = i === 0;
    fillRR(
      ctx,
      { x: z.x + 32, y, w: z.w - 64, h: rh - 10 },
      14,
      lead ? alpha(C.volt, 0.1) : C.ink950,
      lead ? alpha(C.volt, 0.5) : C.ink700,
    );
    text(ctx, String(r.rank), z.x + 68, y + rh / 2 + 8, 'big', 30, lead ? C.volt : C.ink300);
    text(ctx, atHandle(r.name), z.x + 140, y + rh / 2 + 8, 'name', 28, r.out ? C.ink500 : C.paper, { max: 420 });
    if (r.locked) text(ctx, 'LOCKED', z.x + 680, y + rh / 2 + 6, 'label', 16, C.amber);
    text(ctx, money(r.open), z.x + z.w - 330, y + rh / 2 + 8, 'value', 24, C.ink300, { align: 'right' });
    text(ctx, money(r.net), z.x + z.w - 56, y + rh / 2 + 8, 'big', 32, tone(r.net), { align: 'right' });
  });
  text(
    ctx,
    pnl ? 'P&L · OPEN POSITIONS INCLUDED' : 'REALISED PROFIT · OPEN SHOWN, NEVER RANKED',
    z.x + 40,
    z.y + z.h - 24,
    'label',
    14,
    C.ink500,
  );
}

/** "if the round ended now": who goes through and who does not, and how far apart the line is */
function ended(ctx: Ctx, z: Rect, d: CardData) {
  const rows = d.rows.filter((r) => !r.out).slice(0, 8);
  const keep = d.keep ?? 0;
  const rh = Math.min(72, (z.h - 190) / Math.max(1, rows.length));
  if (keep && rows.length > keep) {
    const gap = Math.abs(rows[keep - 1]!.net - rows[keep]!.net);
    text(ctx, 'THE CUT LINE', z.x + z.w - 40, z.y + 124, 'label', 16, C.amber, { align: 'right' });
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
    const y = z.y + 200 + i * rh;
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
    text(ctx, money(r.net), z.x + z.w - 56, y + rh / 2 - 4, 'big', 28, tone(r.net), { align: 'right' });
    if (d.score !== 'pnl')
      text(ctx, `OPEN ${money(r.open)}`, z.x + z.w - 56, y + rh / 2 + 20, 'label', 13, C.ink300, { align: 'right' });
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
  const rh = Math.min(72, (z.h - 190) / moves.length);
  ctx.save();
  ctx.strokeStyle = C.ink700;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mid, z.y + 140);
  ctx.lineTo(mid, z.y + z.h - 40);
  ctx.stroke();
  ctx.restore();
  moves.forEach((m, i) => {
    const y = z.y + 150 + i * rh;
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
  race: 'THE LEADERBOARD · LIVE',
  board: 'THE LEADERBOARD · LIVE',
  ended: 'THE LEADERBOARD · LIVE',
  hot: 'THE LEADERBOARD · LIVE',
};
const TITLE: Record<string, string> = {
  race: 'The race',
  board: 'The leaderboard',
  ended: 'If it ended now',
  hot: 'Hot and cold',
};
/** what each card's numbers are (the founder's note: label the tables for the viewer) */
const LEGEND: Record<string, string> = {
  race: 'REALISED PROFIT · OPEN P&L BESIDE IT, NEVER RANKED',
  board: 'Ranked by realised profit · open P&L is shown, never ranked',
  ended: 'Realised profit now · the line is where the top places end',
  hot: 'Change in each trader’s realised profit over the last two minutes',
};

/** the same, for a venue room: its figures are P&L, equity − start with open positions in it */
const LEGEND_PNL: Record<string, string> = {
  race: 'Each line is one trader’s P&L, open positions included, over the last minutes',
  board: 'Ranked by P&L · open positions included',
  ended: 'P&L now · the line is where the top places end',
  hot: 'Change in each trader’s P&L over the last two minutes',
};

/** a colour card in the data layout's zone */
export function colourCard(ctx: Ctx, z: Rect, d: CardData, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  const heading = TITLE[d.card];
  frame(ctx, z, KICKER[d.card] ?? d.card, heading && d.label ? `${heading}, ${d.label}` : heading);
  const lg = (d.score === 'pnl' ? LEGEND_PNL : LEGEND)[d.card];
  if (lg) legend(ctx, z, lg);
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

export const px = (n: number) => (Math.abs(n) >= 1000 ? n.toFixed(0) : Math.abs(n) >= 10 ? n.toFixed(2) : n.toFixed(4));

/** candles in a plot, scaled to fit them and the lines that matter (a line far off the chart would flatten it: only those
 *  inside a 25% margin of the candles count). Returns the price scale. */
export function candleChart(
  ctx: Ctx,
  plot: Rect,
  ks: Array<{ t?: number; o: number; h: number; l: number; c: number }>,
  lines: number[],
) {
  let lo = Math.min(...ks.map((k) => k.l)),
    hi = Math.max(...ks.map((k) => k.h));
  const span = hi - lo || 1;
  const near = lines.filter((v) => v > lo - span * 0.25 && v < hi + span * 0.25);
  lo = Math.min(lo, ...near);
  hi = Math.max(hi, ...near);
  const pad = (hi - lo) * 0.06 || 1;
  lo -= pad;
  hi += pad;
  const Y = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo)) * plot.h;
  /* a bar with a time sits on its own minute (or its own 5 s, when that is all there is). An hour fills the plot;
     a shorter run sits on the right at the same bar width, and a minute with no print is left empty. Bars with no
     time fill the plot in order, as the golden frames do. */
  const times = ks.map((k) => k.t);
  const timed = times.every((t): t is number => typeof t === 'number' && Number.isFinite(t));
  const gaps: number[] = [];
  if (timed)
    for (let n = 1; n < times.length; n++) {
      const d = times[n]! - times[n - 1]!;
      if (d > 0) gaps.push(d);
    }
  gaps.sort((a, b) => a - b);
  const step = (gaps[Math.floor(gaps.length / 2)] ?? 60_000) > 30_000 ? 60_000 : 5_000;
  const t1 = timed ? times[times.length - 1]! : 0;
  const slot = plot.w / Math.max(timed ? 60 : ks.length, 1);
  const axis = timed ? (Math.max(step, t1 - times[0]!) / step) * slot : plot.w;
  const w = axis > plot.w ? (plot.w / axis) * slot : slot;
  ks.forEach((k, i) => {
    const col = k.c >= k.o ? C.long : C.short;
    const x = timed ? plot.x + plot.w - w / 2 - ((t1 - times[i]!) / step) * w : plot.x + i * w + w / 2;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, Y(k.h));
    ctx.lineTo(x, Y(k.l));
    ctx.stroke();
    ctx.fillRect(x - w * 0.32, Y(Math.max(k.o, k.c)), w * 0.64, Math.max(2, Math.abs(Y(k.o) - Y(k.c))));
  });
  return { Y, lo, hi };
}

/** the founder's window: a trader's terminal, drawn from the cue only (rule 2 allows it on the programme) */
export function terminalCard(ctx: Ctx, z: Rect, d: TerminalData, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, z, 14, C.ink900, C.ink700);
  text(ctx, `${d.name.toUpperCase()}’S TERMINAL · ${d.sym}-PERP`, z.x + 32, z.y + 46, 'label', 20, C.signal, {
    max: 760,
  });
  text(ctx, px(d.mid), z.x + z.w - 32, z.y + 50, 'big', 34, C.paper, { align: 'right' });

  /* the chart: candles with each open trade's entry, liquidation, stop and take lines */
  const plot: Rect = { x: z.x + 32, y: z.y + 74, w: 800, h: 410 };
  const lines = d.trades.flatMap((t) => [t.entry, t.liq, ...(t.stop ? [t.stop] : []), ...(t.take ? [t.take] : [])]);
  const { Y, lo, hi } = candleChart(ctx, plot, d.candles, lines);
  const line = (v: number, col: string, label: string, dash: number[]) => {
    if (v < lo || v > hi) return;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(plot.x, Y(v));
    ctx.lineTo(plot.x + plot.w, Y(v));
    ctx.stroke();
    ctx.restore();
    text(ctx, `${label} ${px(v)}`, plot.x + plot.w - 6, Y(v) - 6, 'label', 13, col, { align: 'right' });
  };
  for (const t of d.trades) {
    line(t.entry, t.side === 'long' ? C.long : C.short, `${t.side.toUpperCase()} ${t.lev}×`, []);
    line(t.liq, C.short, 'LIQ', [10, 8]);
    if (t.stop) line(t.stop, C.amber, 'STOP', [4, 6]);
    if (t.take) line(t.take, C.signal, 'TAKE', [4, 6]);
  }
  if (!d.trades.length) text(ctx, 'FLAT', plot.x + 12, plot.y + 28, 'label', 18, C.ink500);

  /* the numbers: realised is the big one (it ranks); open counts when the trade closes */
  const nx = z.x + 872,
    nw = z.w - 872 - 32;
  text(ctx, 'REALISED PROFIT · RANKS', nx, z.y + 128, 'label', 15, C.ink500);
  text(ctx, money(d.realized), nx, z.y + 192, 'big', 64, tone(d.realized), { max: nw });
  text(ctx, 'OPEN · COUNTS WHEN CLOSED', nx, z.y + 244, 'label', 15, C.ink500);
  text(ctx, money(d.open), nx, z.y + 290, 'big', 38, tone(d.open), { max: nw });
  text(ctx, 'IN TRADES', nx, z.y + 340, 'label', 15, C.ink500);
  text(ctx, money(d.used).replace(/^\+/, ''), nx, z.y + 380, 'big', 30, C.paper, { max: nw });
  text(ctx, 'AVAILABLE', nx, z.y + 424, 'label', 15, C.ink500);
  text(ctx, money(d.available).replace(/^\+/, ''), nx, z.y + 464, 'big', 30, C.paper, { max: nw });

  /* risk: the drawdown against the lock */
  const rk: Rect = { x: z.x + 32, y: z.y + 520, w: 800, h: 14 };
  const used = d.lockPct > 0 ? Math.max(0, Math.min(1, d.drawdownPct / d.lockPct)) : 0;
  text(
    ctx,
    `RISK · DRAWDOWN ${d.drawdownPct.toFixed(1)}% OF THE ${d.lockPct}% LIMIT`,
    rk.x,
    rk.y - 10,
    'label',
    14,
    C.ink500,
  );
  fillRR(ctx, rk, 7, C.ink700);
  if (used > 0) fillRR(ctx, { ...rk, w: rk.w * used }, 7, used > 0.75 ? C.short : used > 0.5 ? C.amber : C.long);

  /* the tape: the last fills */
  text(ctx, 'LAST FILLS', z.x + 32, z.y + 580, 'label', 15, C.ink500);
  d.fills.slice(0, 4).forEach((f, i) => {
    const y = z.y + 618 + i * 26;
    text(ctx, f.side.toUpperCase(), z.x + 32, y, 'label', 16, f.side === 'buy' ? C.long : C.short);
    text(ctx, `${f.qty} @ ${px(f.px)}`, z.x + 120, y, 'body', 18, C.ink300, { max: 340 });
    if (f.realized) text(ctx, money(f.realized), z.x + 800, y, 'label', 16, tone(f.realized), { align: 'right' });
  });
  if (!d.fills.length) text(ctx, 'No fills yet.', z.x + 32, z.y + 618, 'body', 18, C.ink500);
  ctx.restore();
}

type SeatLine = {
  name: string;
  rank: number | null;
  net: number;
  open: number;
  fills: number;
  out: boolean;
  pct?: number | undefined;
};

/** V7 Solo, left: the winner's name plate (public: the board's) */
export function soloCard(ctx: Ctx, z: Rect, s: SeatLine | undefined, a: number) {
  if (!s) return;
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, { x: z.x + 20, y: z.y + 40, w: z.w - 40, h: z.h - 80 }, 18, C.ink900, C.volt, 2);
  text(ctx, s.name, z.x + 60, z.y + 380, 'head', 56, C.paper, { max: z.w - 120 });
  text(
    ctx,
    s.rank ? `RANK #${s.rank} · ${s.fills} FILLS` : `${s.fills} FILLS`,
    z.x + 60,
    z.y + 430,
    'label',
    20,
    C.ink300,
  );
  fillRR(ctx, { x: z.x + 20, y: z.y + z.h - 140, w: z.w - 40, h: 100 }, 14, C.volt);
  text(ctx, 'ON TOP OF THE BOARD', z.x + z.w / 2, z.y + z.h - 78, 'label', 28, C.ink950, { align: 'center' });
  ctx.restore();
}
/** V7 Solo, right: realised is the big number, open is the line under it (a venue room: P&L, open inside it) */
export function soloStats(
  ctx: Ctx,
  z: Rect,
  s: SeatLine | undefined,
  a: number,
  score: 'realized' | 'pnl' = 'realized',
) {
  if (!s) return;
  const pnl = score === 'pnl';
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, { x: z.x, y: z.y + 40, w: z.w - 20, h: z.h - 80 }, 18, C.ink900, C.ink700);
  text(
    ctx,
    pnl ? 'P&L' + (s.pct != null ? ' · ' + pctText(s.pct) + ' OF START' : '') : 'REALISED PROFIT',
    z.x + 40,
    z.y + 120,
    'label',
    18,
    C.ink500,
  );
  text(ctx, money(s.net), z.x + 40, z.y + 200, 'big', 72, tone(s.net), { max: z.w - 100 });
  text(ctx, pnl ? 'OF WHICH OPEN' : 'OPEN · COUNTS WHEN CLOSED', z.x + 40, z.y + 280, 'label', 18, C.ink500);
  text(ctx, money(s.open), z.x + 40, z.y + 340, 'big', 44, tone(s.open), { max: z.w - 100 });
  text(ctx, 'FILLS', z.x + 40, z.y + 430, 'label', 18, C.ink500);
  text(ctx, String(s.fills), z.x + 40, z.y + 490, 'big', 44, C.paper);
  ctx.restore();
}
/** V7 Caller desk: the standings beside the host's desk at the break, and what is next */
export function deskCard(ctx: Ctx, z: Rect, rows: SeatLine[], title: string, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, z, 14, C.ink900, C.ink700);
  text(ctx, title, z.x + 24, z.y + 44, 'label', 18, C.signal, { max: z.w - 48 });
  rows.slice(0, 8).forEach((r, i) => {
    const y = z.y + 100 + i * 68;
    text(ctx, String(r.rank ?? i + 1), z.x + 24, y, 'big', 32, i === 0 ? C.volt : C.ink300);
    text(ctx, r.name, z.x + 80, y, 'head', 28, r.out ? C.ink500 : C.paper, { max: 280 });
    text(ctx, money(r.net), z.x + z.w - 24, y, 'big', 30, tone(r.net), { align: 'right' });
  });
  ctx.restore();
}
export function callPlate(ctx: Ctx, z: Rect, kicker: string, line: string, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, z, 14, C.ink900, C.violet);
  text(ctx, kicker, z.x + 32, z.y + 56, 'label', 18, C.violet, { max: z.w - 64 });
  text(ctx, line, z.x + 32, z.y + 130, 'head', 40, C.paper, { max: z.w - 64 });
  ctx.restore();
}

type MomentData = Extract<Cue, { kind: 'moment' }>['data'];
/** V7 L4 moments: the trade of the round, the podium, the recap and a table's faces, full frame, from the cue's own lines */
export function momentCard(ctx: Ctx, z: Rect, d: MomentData, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  text(ctx, d.kicker.toUpperCase(), z.x, z.y + 40, 'label', 24, C.signal, { max: z.w });
  text(ctx, d.title, z.x, z.y + 150, 'display', 110, C.paper, { max: z.w });
  d.lines.slice(0, 6).forEach((l, i) => {
    const y = z.y + 270 + i * 78;
    fillRR(ctx, { x: z.x, y: y - 50, w: z.w, h: 66 }, 12, C.ink900, C.ink700);
    text(ctx, l.k.toUpperCase(), z.x + 28, y - 8, 'label', 20, C.ink500, { max: 360 });
    text(ctx, l.v, z.x + 420, y - 4, 'head', 34, l.tone === 'long' ? C.long : l.tone === 'short' ? C.short : C.paper, {
      max: z.w - 460,
    });
  });
  ctx.restore();
}

type FloorData = Extract<Cue, { kind: 'floor' }>['data'];

/** a venue fill on the tape, in a word or two: what it did to the position, and what closed it */
export function tapeWhat(
  pos: 'long' | 'short',
  action: 'open' | 'add' | 'reduce' | 'close',
  trigger: 'player' | 'take_profit' | 'stop' | 'liquidation' | 'flatten' | 'seat_out' | null,
): { label: string; tone: string; hot: boolean } {
  const side = pos.toUpperCase();
  const sideTone = pos === 'long' ? C.long : C.short;
  if (trigger === 'liquidation') return { label: `LIQUIDATED ${side}`, tone: C.short, hot: true };
  if (trigger === 'stop') return { label: `STOPPED ${side}`, tone: C.amber, hot: true };
  if (trigger === 'take_profit') return { label: `TAKE PROFIT ${side}`, tone: C.long, hot: true };
  if (trigger === 'flatten' || trigger === 'seat_out')
    return { label: `FLATTENED ${side}`, tone: C.ink300, hot: false };
  if (action === 'open') return { label: `OPENED ${side}`, tone: sideTone, hot: false };
  if (action === 'add') return { label: `ADDED ${side}`, tone: sideTone, hot: false };
  if (action === 'reduce') return { label: `CUT ${side}`, tone: C.ink300, hot: false };
  return { label: `CLOSED ${side}`, tone: C.ink300, hot: false };
}

/** the trading floor (the room's data cards): every entry on the price, who is long and who is short, the danger board and
 *  the tape. Drawn from the cue only; programme and host only (docs/RULES.md rule 2). */
export function floorCard(ctx: Ctx, z: Rect, d: FloorData, now: number, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, z, 14, C.ink900, C.ink700);
  const TITLE = {
    battle: `EVERY ENTRY · ${d.sym}-PERP`,
    longshort: 'LONG OR SHORT · THE FLOOR',
    danger: 'THE DANGER BOARD · DRAWDOWN AGAINST THE LIMIT',
    tape: 'THE TAPE · THE LATEST FILLS',
  } as const;
  text(ctx, TITLE[d.view], z.x + 40, z.y + 52, 'label', 20, C.signal, { max: z.w - 80 });
  const LEG = {
    battle: 'Candles are the market · each coloured line is where one trader entered',
    longshort: 'Open positions by side · size is the value of the position, then its leverage and profit or loss now',
    danger: 'Drawdown is the fall from a trader’s peak equity · at the limit the seat is locked',
    tape: '',
  } as const;
  if (LEG[d.view]) legend(ctx, z, LEG[d.view]);
  const seats = [
    ...new Set([...d.entries.map((e) => e.seat), ...d.tape.map((t) => t.seat), ...d.risk.map((r) => r.seat)]),
  ];
  const col = (seat: string) => LINES[Math.max(0, seats.indexOf(seat)) % LINES.length]!;

  if (d.view === 'battle') {
    const plot: Rect = { x: z.x + 40, y: z.y + 96, w: z.w - 400, h: z.h - 150 };
    const { Y, lo, hi } = candleChart(ctx, plot, d.candles, [...d.entries.map((e) => e.entry), d.mid]);
    const mark = (v: number, color: string, w: number, dash: number[]) => {
      if (v < lo || v > hi) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(plot.x, Y(v));
      ctx.lineTo(plot.x + plot.w, Y(v));
      ctx.stroke();
      ctx.restore();
    };
    mark(d.mid, C.ink300, 2, [4, 8]);
    for (const e of d.entries) mark(e.entry, col(e.seat), 4, []);
    text(ctx, px(d.mid), plot.x + plot.w + 16, Y(d.mid) + 8, 'label', 16, C.ink300);
    /* the key: one row per entry, 58 px apart */
    d.entries.slice(0, 8).forEach((e, i) => {
      const y = z.y + 130 + i * 62,
        x = plot.x + plot.w + 90;
      ctx.fillStyle = col(e.seat);
      ctx.fillRect(x - 24, y - 20, 14, 14);
      text(ctx, e.name, x, y - 4, 'name', 22, C.paper, { max: 150 });
      text(ctx, `${e.side.toUpperCase()} ${e.lev}× · ${money(e.pnl)}`, x, y + 22, 'label', 15, tone(e.pnl), {
        max: 190,
      });
    });
  } else if (d.view === 'longshort') {
    const sum = (side: 'long' | 'short') => d.entries.filter((e) => e.side === side).reduce((t, e) => t + e.value, 0);
    const L = sum('long'),
      S = sum('short'),
      tot = L + S || 1;
    const bar: Rect = { x: z.x + 40, y: z.y + 100, w: z.w - 80, h: 56 };
    fillRR(ctx, bar, 10, C.ink700);
    if (L) fillRR(ctx, { ...bar, w: Math.max(12, bar.w * (L / tot)) }, 10, C.long);
    if (S)
      fillRR(
        ctx,
        { x: bar.x + bar.w * (1 - S / tot) - (L ? 0 : 0), y: bar.y, w: Math.max(12, bar.w * (S / tot)), h: bar.h },
        10,
        C.short,
      );
    text(ctx, `LONG ${money(L).replace(/^\+/, '')}`, bar.x, bar.y + 96, 'name', 28, C.long);
    text(ctx, `SHORT ${money(S).replace(/^\+/, '')}`, bar.x + bar.w, bar.y + 96, 'name', 28, C.short, {
      align: 'right',
    });
    d.entries.slice(0, 6).forEach((e, i) => {
      const y = z.y + 330 + i * 56;
      ctx.fillStyle = col(e.seat);
      ctx.fillRect(z.x + 40, y - 24, 12, 12);
      text(ctx, e.name, z.x + 68, y - 4, 'name', 26, C.paper, { max: 380 });
      /* a venue's entry names its own market (a venue room trades several), its size, and entry against the mark now */
      const venue = e.sym != null && e.qty != null && e.mark != null;
      text(
        ctx,
        venue ? `${e.side.toUpperCase()} ${e.sym}` : e.side.toUpperCase(),
        z.x + 480,
        y - 4,
        'label',
        20,
        e.side === 'long' ? C.long : C.short,
        venue ? { max: 200 } : undefined,
      );
      text(
        ctx,
        venue
          ? `${Number(e.qty!.toPrecision(4))} at ${e.lev}× · ${px(e.entry)} → ${px(e.mark!)}`
          : `${money(e.value).replace(/^\+/, '')} at ${e.lev}×`,
        z.x + 700,
        y - 4,
        'value',
        22,
        C.ink300,
        { max: venue ? z.w - 700 - 220 : 300 },
      );
      text(ctx, money(e.pnl), z.x + z.w - 40, y - 4, 'big', 26, tone(e.pnl), { align: 'right' });
    });
  } else if (d.view === 'danger') {
    d.risk.slice(0, 8).forEach((r, i) => {
      const y = z.y + 130 + i * 72;
      const used = r.lockPct > 0 ? Math.max(0, Math.min(1, r.drawdownPct / r.lockPct)) : 0;
      text(ctx, r.name, z.x + 40, y, 'name', 28, r.locked ? C.ink500 : C.paper, { max: 300 });
      const track: Rect = { x: z.x + 360, y: y - 22, w: z.w - 360 - 280, h: 22 };
      fillRR(ctx, track, 11, C.ink700);
      if (used > 0)
        fillRR(
          ctx,
          { ...track, w: Math.max(14, track.w * used) },
          11,
          used > 0.75 ? C.short : used > 0.5 ? C.amber : C.long,
        );
      text(
        ctx,
        r.locked ? 'LOCKED' : `${r.drawdownPct.toFixed(1)}% OF ${r.lockPct}%`,
        z.x + z.w - 40,
        y,
        'label',
        20,
        r.locked ? C.short : C.ink300,
        { align: 'right' },
      );
    });
  } else {
    /* the columns of the table, named */
    for (const [s, x, align] of [
      ['AGO', z.x + 40, 'left'],
      ['TRADER', z.x + 156, 'left'],
      ['SIDE', z.x + 480, 'left'],
      ['SIZE @ PRICE', z.x + 600, 'left'],
      ['REALISED ON A CLOSE', z.x + z.w - 40, 'right'],
    ] as const)
      text(ctx, s, x, z.y + 92, 'label', 14, C.ink500, { align });
    d.tape.slice(0, 8).forEach((t, i) => {
      const y = z.y + 130 + i * 72;
      /* a venue's fill says what it did to the position, and a stop, a take profit or a liquidation is lit */
      const what = t.pos && t.action ? tapeWhat(t.pos, t.action, t.trigger ?? null) : null;
      if (what?.hot)
        fillRR(ctx, { x: z.x + 24, y: y - 44, w: z.w - 48, h: 62 }, 10, alpha(what.tone, 0.12), alpha(what.tone, 0.5));
      const ago = Math.max(0, Math.round((now - t.at) / 1000));
      text(ctx, ago < 90 ? `${ago}s` : `${Math.round(ago / 60)}m`, z.x + 40, y, 'label', 18, C.ink500);
      ctx.fillStyle = col(t.seat);
      ctx.fillRect(z.x + 130, y - 22, 12, 12);
      text(ctx, t.name, z.x + 156, y, 'name', 26, C.paper, { max: 300 });
      if (what) text(ctx, what.label, z.x + 480, y, 'label', 18, what.tone, { max: 200 });
      else text(ctx, t.side.toUpperCase(), z.x + 480, y, 'label', 20, t.side === 'buy' ? C.long : C.short);
      text(
        ctx,
        `${Number(t.qty.toPrecision(4))}${t.sym ? ' ' + t.sym : ''} @ ${px(t.px)}`,
        z.x + (what ? 700 : 600),
        y,
        'value',
        22,
        C.ink300,
        { max: 360 },
      );
      if (t.realized) text(ctx, money(t.realized), z.x + z.w - 40, y, 'big', 26, tone(t.realized), { align: 'right' });
    });
  }
  ctx.restore();
}
