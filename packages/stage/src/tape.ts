// The watch view (EarnDuel · Watch view v5): during a Paper round the programme is one trader's own screen, full frame,
// tagged ON SCREEN with whose it is; every player rides a camera tape across the top in rank order, and one ON SCREEN
// frame travels the tape to whoever is on. The bug is top left, the LED clock top right, the rules along the foot.
import { candleChart, px } from './cards';
import { clockFace, cover, fillRR, firstName, mark, measure, money, rr, text, type Ctx } from './draw';
import { geometry, W } from './geometry';
import { led } from './led';
import { alpha, C } from './tokens';
import type { Rect, StageInput, StageSeat } from './types';

const tone = (n: number) => (n > 0.004 ? C.long : n < -0.004 ? C.short : C.paper);
const Z = geometry('tape', 4).zones;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** the trader's screen: their market's candles with their trades' lines, the last price, whose screen it is, and their
 *  nameplate with their own camera */
export function screenZone(ctx: Ctx, input: StageInput, a: number) {
  const s = input.screen;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = C.ink950;
  ctx.fillRect(0, 0, W, 1080);
  tapeBox(ctx);
  if (!s) {
    text(ctx, 'THE SCREEN COMES UP WITH THE FIRST PRICES', 960, 560, 'label', 22, C.ink500, { align: 'center' });
    ctx.restore();
    return;
  }
  const plot = Z.PLOT!;
  const lines = s.trades.flatMap((t) => [t.entry, t.liq, ...(t.stop ? [t.stop] : []), ...(t.take ? [t.take] : [])]);
  /* the grid and its prices first, under the candles */
  const scale = candleScale(s.candles, lines);
  const Y = (v: number) => plot.y + plot.h - ((v - scale.lo) / (scale.hi - scale.lo)) * plot.h;
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const v = scale.lo + ((scale.hi - scale.lo) * i) / 8,
      y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = alpha(C.ink300, 0.07);
    ctx.beginPath();
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.w, y);
    ctx.stroke();
    text(ctx, px(v), plot.x + plot.w + 12, y + 5, 'value', 15, alpha(C.ink300, 0.55));
  }
  candleChart(ctx, plot, s.candles, lines);

  /* each open trade: its entry on a chip in its side's colour, its liquidation, stop and take */
  const level = (v: number, col: string, label: string, dash: number[], chip: boolean) => {
    if (v < scale.lo || v > scale.hi) return;
    const y = Y(v);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.w, y);
    ctx.stroke();
    ctx.restore();
    if (chip) {
      const w = measure(ctx, label, 'label', 15) + 20;
      ctx.fillStyle = col;
      ctx.fillRect(plot.x + plot.w - 10 - w, y - 32, w, 26);
      text(ctx, label, plot.x + plot.w - w, y - 14, 'label', 15, C.ink950);
    } else text(ctx, label, plot.x + plot.w - 10, y - 8, 'label', 14, col, { align: 'right' });
  };
  for (const t of s.trades) {
    const col = t.side === 'long' ? C.long : C.short;
    level(t.entry, col, `ENTRY · ${t.side.toUpperCase()} ${t.lev}×`, [10, 8], true);
    level(t.liq, C.amber, `LIQ ${px(t.liq)}`, [4, 6], false);
    if (t.stop) level(t.stop, C.ink300, `STOP ${px(t.stop)}`, [4, 6], false);
    if (t.take) level(t.take, C.signal, `TAKE ${px(t.take)}`, [4, 6], false);
  }

  /* the last price, on a paper tag at the right edge */
  const y = Y(Math.min(scale.hi, Math.max(scale.lo, s.mid)));
  ctx.save();
  ctx.strokeStyle = alpha(C.paper, 0.35);
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(plot.x, Math.round(y) + 0.5);
  ctx.lineTo(plot.x + plot.w + 2, Math.round(y) + 0.5);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = C.paper;
  ctx.fillRect(plot.x + plot.w + 4, y - 14, 106, 28);
  text(ctx, px(s.mid), plot.x + plot.w + 10, y + 6, 'big', 15, C.ink950, { max: 94 });

  /* whose screen this is */
  const o = s.candles[0]?.o ?? s.mid;
  const chg = o ? (s.mid / o - 1) * 100 : 0;
  const tagW = measure(ctx, 'ON SCREEN', 'label', 13) + 24;
  fillRR(ctx, { x: 40, y: 156, w: tagW, h: 30 }, 8, C.paper);
  text(ctx, 'ON SCREEN', 52, 176, 'label', 13, C.ink950);
  let x = 40 + tagW + 14;
  const who = `${s.name.toUpperCase()}’S SCREEN`;
  text(ctx, who, x, 179, 'head', 18, C.paper, { max: 520 });
  x += Math.min(520, measure(ctx, who, 'head', 18)) + 18;
  text(ctx, `${s.sym}-PERP`, x, 179, 'value', 16, C.ink300);
  x += measure(ctx, `${s.sym}-PERP`, 'value', 16) + 10;
  text(ctx, px(s.mid), x, 179, 'big', 18, C.paper);
  x += measure(ctx, px(s.mid), 'big', 18) + 10;
  const pct = `${chg > 0.005 ? '+' : chg < -0.005 ? '−' : ''}${Math.abs(chg).toFixed(2)}%`;
  text(ctx, pct, x, 179, 'value', 16, chg > 0.005 ? C.long : chg < -0.005 ? C.short : C.ink300);
  x += measure(ctx, pct, 'value', 16) + 10;
  text(ctx, '· 5 MIN · PAPER MONEY', x, 179, 'value', 16, C.ink300);

  nameplate(ctx, input, s);
  ctx.restore();
}

/** bottom left: the trader's camera in a volt frame, their name and rank, their position or that they are flat, and
 *  what they have banked */
function nameplate(ctx: Ctx, input: StageInput, s: NonNullable<StageInput['screen']>) {
  const p = Z.PLATE!;
  const seat = input.seats.find((x) => x.code === s.seat);
  const g = ctx.createLinearGradient(p.x + 120, 0, p.x + 720, 0);
  g.addColorStop(0.7, alpha(C.ink900, 0.96));
  g.addColorStop(1, alpha(C.ink900, 0));
  ctx.fillStyle = g;
  ctx.fillRect(p.x + 120, p.y + 10, 600, 84);
  const cam: Rect = { x: p.x, y: p.y + 2, w: 176, h: 99 };
  fillRR(ctx, cam, 10, C.ink900);
  ctx.save();
  rr(ctx, cam, 10);
  ctx.clip();
  if (!cover(ctx, seat?.video ?? null, cam) && !cover(ctx, seat?.face ?? null, cam))
    text(ctx, initials(s.name), cam.x + cam.w / 2, cam.y + cam.h / 2 + 11, 'head', 30, C.ink300, { align: 'center' });
  ctx.restore();
  rr(ctx, cam, 10);
  ctx.strokeStyle = C.volt;
  ctx.lineWidth = 3;
  ctx.stroke();

  const x = p.x + 200;
  text(ctx, s.name, x, p.y + 44, 'head', 24, C.paper, { max: 380 });
  if (seat?.rank != null)
    text(
      ctx,
      `RANK ${seat.rank}`,
      x + Math.min(380, measure(ctx, s.name, 'head', 24)) + 14,
      p.y + 41,
      'label',
      14,
      C.ink300,
    );
  const t = s.trades[0];
  let lx = x;
  const put = (str: string, col: string, role: 'name' | 'body' = 'body') => {
    text(ctx, str, lx, p.y + 80, role, 22, col);
    lx += measure(ctx, str, role, 22) + 8;
  };
  if (t) {
    put(`${t.side === 'long' ? 'Long' : 'Short'} ${t.lev}×`, t.side === 'long' ? C.long : C.short, 'name');
    put(`from ${px(t.entry)} · open`, C.ink300);
    /* every open trade of the account, as on their camera cell, not only the one whose lines are drawn */
    put(money(s.open), tone(s.open), 'name');
  } else put('Flat', C.ink300, 'name');
  put('· banked', C.ink300);
  put(money(s.realized), tone(s.realized), 'name');
}

/** the scale the chart draws at (the same as `candleChart`'s), for the grid and the lines over it */
function candleScale(ks: Array<{ h: number; l: number }>, lines: number[]) {
  let lo = Math.min(...ks.map((k) => k.l)),
    hi = Math.max(...ks.map((k) => k.h));
  const span = hi - lo || 1;
  const near = lines.filter((v) => v > lo - span * 0.25 && v < hi + span * 0.25);
  lo = Math.min(lo, ...near);
  hi = Math.max(hi, ...near);
  const pad = (hi - lo) * 0.06 || 1;
  return { lo: lo - pad, hi: hi + pad };
}

/** the tape: a strip of film across the top that the cameras sit in */
function tapeBox(ctx: Ctx) {
  const t = Z.TAPE!;
  fillRR(ctx, t, 16, C.ink950, C.ink700, 1.5);
  ctx.fillStyle = alpha(C.ink300, 0.22);
  for (let x = t.x + 17; x < t.x + t.w - 10; x += 14)
    for (const y of [t.y + 6.5, t.y + t.h - 6.5]) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
}

/** a seat's cell on the tape, around its camera `cam`: name, banked, open and fills */
export function tapeCell(ctx: Ctx, seat: StageSeat, cam: Rect, score: StageInput['score']) {
  const c: Rect = { x: cam.x - 8, y: cam.y - 7, w: 290, h: 104 };
  fillRR(ctx, c, 10, alpha(C.ink800, 0.9));
  const x = c.x + 180,
    max = c.w - 188;
  text(ctx, seat.name, x, c.y + 24, 'head', 14, seat.out ? C.ink500 : C.paper, { max });
  text(ctx, money(seat.net), x, c.y + 50, 'big', 20, seat.out ? C.ink500 : tone(seat.net), { max });
  if (score !== 'pnl') text(ctx, `OPEN ${money(seat.open)}`, x, c.y + 70, 'value', 13, tone(seat.open), { max });
  text(ctx, `${seat.fills} FILL${seat.fills === 1 ? '' : 'S'}`, x, c.y + 92, 'label', 11, C.ink500, { max });
}

/** the ON SCREEN frame around the cell of the trader whose screen is on air */
export function onScreenFrame(ctx: Ctx, cam: Rect) {
  const r: Rect = { x: cam.x - 12, y: 18, w: 298, h: 116 };
  ctx.save();
  ctx.shadowColor = alpha(C.volt, 0.35);
  ctx.shadowBlur = 22;
  rr(ctx, r, 13);
  ctx.strokeStyle = C.volt;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  const w = measure(ctx, 'ON SCREEN', 'label', 11) + 20;
  fillRR(ctx, { x: r.x + r.w / 2 - w / 2, y: r.y + r.h - 10, w, h: 20 }, 10, C.volt);
  text(ctx, 'ON SCREEN', r.x + r.w / 2, r.y + r.h + 4, 'label', 11, C.ink950, { align: 'center' });
}

/** top left: the mark, LIVE and how many are watching */
export function tapeBug(ctx: Ctx, input: StageInput) {
  mark(ctx, 40, 24, 42);
  text(ctx, 'EARNDUEL', 94, 54, 'head', 23, C.paper);
  const live = input.room.state === 'live' || input.room.state === 'break';
  const word = live ? 'LIVE' : 'ENDED';
  const w = measure(ctx, word, 'label', 13) + 38;
  const pill: Rect = { x: 40, y: 80, w, h: 28 };
  fillRR(ctx, pill, 14, alpha(live ? C.short : C.ink500, 0.16), alpha(live ? C.short : C.ink500, 0.6), 1.5);
  ctx.beginPath();
  ctx.arc(pill.x + 15, pill.y + 14, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = live ? C.short : C.ink500;
  ctx.fill();
  text(ctx, word, pill.x + 26, pill.y + 19, 'label', 13, live ? C.paper : C.ink300);
  const n = input.clock?.watching;
  if (n != null)
    text(ctx, `${n.toLocaleString('en-US')} WATCHING`, pill.x + w + 12, pill.y + 19, 'label', 13, C.ink300);
}

/** top right: the round's LED clock */
export function tapeClock(ctx: Ctx, input: StageInput) {
  const r = Z.CLOCK!;
  const f = clockFace(input);
  const c = input.clock;
  fillRR(ctx, r, 16, alpha(C.ink900, 0.94), f.lit === C.amber ? C.amber : C.ink700, 1.5);
  /* after the bell: the round that ended, over, at 00:00 in volt */
  const label = f.final
    ? `${(input.room.heats.findLast((h) => h.state === 'done')?.title ?? 'The round').toUpperCase()} · OVER`
    : !c
      ? 'THE ROUND'
      : c.paused
        ? `${c.segment.label} · PAUSED`
        : c.segment.kind === 'break'
          ? `BREAK · ${c.next?.label ?? 'NEXT'} IN`
          : `${c.segment.label} · ENDS IN`;
  text(ctx, label, r.x + 20, r.y + 30, 'label', 13, C.ink300, { max: r.w - 40 });
  led(ctx, f.s, r.x + 20, r.y + 42, 48, f.final ? C.volt : f.lit);
}

/** the foot: the room's rules, the leader on volt, the room and its sponsor */
export function rulesBar(ctx: Ctx, input: StageInput) {
  const b = Z.BAR!;
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, alpha(C.ink950, 0.97));
  g.addColorStop(1, C.ink950);
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = C.volt;
  ctx.fillRect(b.x, b.y, b.w, 2);

  text(ctx, 'RULES', 48, b.y + 51, 'label', 16, C.ink300);
  const rules = [
    `${input.room.drum.roundMin}-MIN ROUNDS`,
    input.room.play === 'paper' ? 'PAPER MONEY' : 'LIVE MONEY',
    input.score === 'pnl' ? 'RANKED ON P&L' : 'RANKED ON REALISED',
  ].join(' / ');
  text(ctx, rules, 48 + measure(ctx, 'RULES', 'label', 16) + 14, b.y + 53, 'name', 19, C.paper, { max: 590 });

  const lead = input.seats.find((s) => s.rank === 1);
  if (lead) {
    const box: Rect = { x: 740, y: b.y + 9, w: 440, h: 72 };
    ctx.fillStyle = C.volt;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    text(ctx, 'LEADER', box.x + 28, box.y + 31, 'label', 14, C.ink950);
    text(ctx, firstName(lead.name), box.x + 28, box.y + 52, 'label', 14, C.ink950, { max: 130 });
    text(ctx, money(lead.net), box.x + box.w - 28, box.y + 53, 'display', 38, C.ink950, {
      align: 'right',
      max: box.w - 190,
    });
  }

  const sponsor = input.room.sponsor;
  text(ctx, `${sponsor ? `${sponsor} × ` : ''}EARNDUEL`, b.x + b.w - 48, b.y + 30, 'label', 15, C.volt, {
    align: 'right',
    max: 640,
  });
  const where = input.clock?.segment.label;
  text(ctx, where ? `${input.room.name} · ${where}` : input.room.name, b.x + b.w - 48, b.y + 68, 'head', 26, C.paper, {
    align: 'right',
    max: 640,
  });
}
