// The watch view (EarnDuel · Watch view v5): during a Paper round the programme is one trader's own screen, full frame,
// tagged ON SCREEN with whose it is; every player rides a camera tape across the top in rank order, and one ON SCREEN
// frame travels the tape to whoever is on. The bug is top left, the LED clock top right, the rules along the foot.
import { PAPER_HOUSE, type Cue, type ScreenState } from '@earnduel/contract';
import { candleChart, px } from './cards';
import { atHandle, clockFace, cover, fillRR, mark, measure, money, rr, text, voiceBars, type Ctx } from './draw';
import { geometry, W } from './geometry';
import { led } from './led';
import { easePunch, since } from './motion';
import { alpha, C } from './tokens';
import type { Rect, StageInput, StageSeat } from './types';

const tone = (n: number) => (n > 0.004 ? C.long : n < -0.004 ? C.short : C.paper);
const Z = geometry('tape', 4).zones;
const initials = (name: string) =>
  name
    .replace(/^@+/, '')
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** the trader's screen: their market's candles with their trades' lines, the last price, whose screen it is, and their
 *  nameplate with their own camera */
export function screenZone(ctx: Ctx, input: StageInput, a: number, plate = true) {
  const s = input.screen;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = C.ink950;
  ctx.fillRect(0, 0, W, 1080);
  tapeBox(ctx);
  if (!s) {
    /* plate is off while a count or a card covers the middle, so the line does not sit under the digits */
    if (plate)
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
    const col = t.side === 'long' ? C.volt : C.short;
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

  if (plate) nameplate(ctx, input, s);
  ctx.restore();
}

/** thousands as the watch view writes an account: $10.50K */
const kUsd = (n: number) => {
  const a = Math.abs(n);
  const body = a >= 1000 ? `$${(a / 1000).toFixed(2)}K` : `$${a.toFixed(2)}`;
  return n < -0.004 ? `−${body}` : body;
};
/** a dollar amount with no sign, for a notional or a margin */
const usd = (n: number) => '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
/** profit the way the watch view writes it: +$504, and cents when the round's money is under $100 */
const signed = (n: number) => {
  const a = Math.abs(n);
  if (a < 0.005) return '$0';
  const body = a >= 1000 ? `$${(a / 1000).toFixed(2)}K` : a >= 100 ? `$${Math.round(a)}` : `$${a.toFixed(2)}`;
  return n > 0 ? `+${body}` : `−${body}`;
};
const handle = (name: string) => (name.split(/\s+/)[0] ?? name).replace(/^@+/, '').toUpperCase();

/** bottom left: the trader's camera in a volt frame, their handle, their account, and the trade that is open */
function nameplate(ctx: Ctx, input: StageInput, s: NonNullable<StageInput['screen']>) {
  const p = Z.PLATE!;
  const seat = input.seats.find((x) => x.code === s.seat);
  const row = s.field?.find((f) => f.seat === s.seat);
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
  const speaking = !!seat?.speaking;
  ctx.strokeStyle = seat?.out ? C.short : speaking ? C.long : C.volt;
  ctx.lineWidth = speaking ? 2 + 2 * Math.abs(Math.sin(input.now / 140)) : 3;
  ctx.stroke();
  if (speaking) voiceBars(ctx, cam.x + cam.w - 32, cam.y + cam.h - 8, input.now);

  const x = p.x + 200;
  text(ctx, '@', x, p.y + 42, 'head', 24, C.volt);
  const at = measure(ctx, '@', 'head', 24);
  const plateName = handle(s.name);
  text(ctx, plateName, x + at, p.y + 42, 'head', 24, C.paper, { max: 280 });
  const equity = row?.equity ?? s.available + s.used;
  let mx = x + at + Math.min(280, measure(ctx, plateName, 'head', 24)) + 12;
  const bit = (str: string, col: string) => {
    text(ctx, str, mx, p.y + 40, 'label', 14, col);
    mx += measure(ctx, str, 'label', 14);
  };
  bit(`${s.seat} · ${kUsd(equity)} · `, C.ink300);
  const word = input.score === 'pnl' ? 'P&L' : 'REALISED';
  const rankN = input.score === 'pnl' ? (row?.pnl ?? s.realized + s.open) : s.realized;
  bit(`${word} ${signed(rankN)} · `, tone(rankN));
  bit(`OPEN ${signed(s.open)}`, tone(s.open));

  const pos = row?.pos[0];
  const t = s.trades[0];
  let line: string;
  let col: string = C.ink300;
  if (seat?.out || seat?.locked) {
    line = 'TAPPED OUT';
    col = C.short;
  } else if (pos) {
    line = `${pos.side === 'long' ? 'LONG' : 'SHORT'} ${pos.sym} ${kUsd(pos.value)} · ${pos.lev}× · ${usd(pos.margin)} MARGIN`;
    col = pos.side === 'long' ? C.long : C.short;
  } else if (t) {
    line = `${t.side === 'long' ? 'LONG' : 'SHORT'} ${s.sym} · ${t.lev}×`;
    col = t.side === 'long' ? C.long : C.short;
  } else if (Math.abs(s.realized + s.open) < 0.5 && s.fills.length === 0)
    line = `READY · ${kUsd(PAPER_HOUSE.startBalance)} ACCOUNT`;
  else line = 'WATCHING THE TAPE';
  text(ctx, line, x, p.y + 78, 'name', 22, col, { max: 500 });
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

/** a seat's cell on the tape, around its camera `cam`: handle, account, profit and the open trade */
export function tapeCell(ctx: Ctx, seat: StageSeat, cam: Rect, input: StageInput) {
  const c: Rect = { x: cam.x - 8, y: cam.y - 7, w: 290, h: 104 };
  fillRR(ctx, c, 10, alpha(C.ink800, 0.9));
  const x = c.x + 180,
    max = c.w - 188;
  const dim = seat.out ? C.ink500 : C.paper;
  const who = handle(seat.name);
  text(ctx, '@', x, c.y + 22, 'head', 13, seat.out ? C.ink500 : C.volt);
  text(ctx, who, x + measure(ctx, '@', 'head', 13), c.y + 22, 'head', 13, dim, {
    max: max - measure(ctx, '@', 'head', 13),
  });
  /* realised is what ranks; open is shown under it and never ranked. Which one is large swaps every few seconds, so a
     viewer who stays sees both, and neither sits there as a plain score */
  const row = input.screen?.field?.find((f) => f.seat === seat.code);
  const live = input.screen?.seat === seat.code ? input.screen : null;
  const rankN = input.score === 'pnl' ? (row?.pnl ?? seat.net) : (live?.realized ?? seat.net);
  const openN = live?.open ?? seat.open;
  const word = input.score === 'pnl' ? 'P&L' : 'REALISED';
  const beat = Math.floor(input.now / 4_000) % 2 === 1;
  const big = beat ? { k: 'OPEN', n: openN } : { k: word, n: rankN };
  const small = beat ? { k: word, n: rankN } : { k: 'OPEN', n: openN };
  const quiet = seat.out ? C.ink500 : C.ink300;
  text(ctx, big.k, x, c.y + 40, 'label', 10, quiet, { max });
  text(ctx, signed(big.n), x, c.y + 56, 'value', 15, seat.out ? C.ink500 : tone(big.n), { max });
  text(ctx, `${small.k} ${signed(small.n)}`, x, c.y + 74, 'label', 11, seat.out ? C.ink500 : tone(small.n), { max });
  let px0 = cam.x + 6;
  for (const p of row?.pos ?? []) {
    if (px0 > cam.x + cam.w - 28) break;
    const label = `${p.sym} ${p.side === 'long' ? '▲' : '▼'}${p.lev}×`;
    const w = Math.min(cam.x + cam.w - 6 - px0, measure(ctx, label, 'label', 11) + 12);
    fillRR(ctx, { x: px0, y: cam.y + cam.h - 22, w, h: 16 }, 5, C.paper);
    text(ctx, label, px0 + 6, cam.y + cam.h - 10, 'label', 11, C.ink950, { max: w - 10 });
    px0 += w + 4;
  }
}

/** LIVE on the camera of the trader whose screen is the picture */
export function tapeLive(ctx: Ctx, cam: Rect) {
  const w = measure(ctx, 'LIVE', 'label', 10) + 22;
  const pill: Rect = { x: cam.x + cam.w - 6 - w, y: cam.y + 6, w, h: 18 };
  fillRR(ctx, pill, 6, alpha(C.ink950, 0.85));
  ctx.beginPath();
  ctx.arc(pill.x + 9, pill.y + 9, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = C.short;
  ctx.fill();
  text(ctx, 'LIVE', pill.x + 16, pill.y + 13, 'label', 10, C.short);
}

/** the source line, under the camera that is on: whose screen, the price, and the venue */
export function sourceTag(ctx: Ctx, s: ScreenState, left: number) {
  const x0 = Math.min(Math.max(40, left), 1130);
  const o = s.candles[0]?.o ?? s.mid;
  const chg = o ? (s.mid / o - 1) * 100 : 0;
  const tagW = measure(ctx, 'ON SCREEN', 'label', 13) + 24;
  fillRR(ctx, { x: x0, y: 156, w: tagW, h: 30 }, 8, C.paper);
  text(ctx, 'ON SCREEN', x0 + 12, 176, 'label', 13, C.ink950);
  let x = x0 + tagW + 14;
  const who = `${atHandle(s.name)}’S SCREEN`;
  text(ctx, who, x, 179, 'head', 18, C.paper, { max: 460 });
  x += Math.min(460, measure(ctx, who, 'head', 18)) + 14;
  const sym = `${s.sym}-PERP`;
  text(ctx, sym, x, 179, 'value', 16, C.ink300);
  x += measure(ctx, sym, 'value', 16) + 10;
  text(ctx, px(s.mid), x, 179, 'big', 18, C.paper);
  x += measure(ctx, px(s.mid), 'big', 18) + 8;
  const pct = `${chg > 0.005 ? '+' : chg < -0.005 ? '−' : ''}${Math.abs(chg).toFixed(2)}%`;
  text(ctx, pct, x, 179, 'value', 16, chg > 0.005 ? C.long : chg < -0.005 ? C.short : C.ink300);
  x += measure(ctx, pct, 'value', 16) + 8;
  text(ctx, '· 1m · ', x, 179, 'value', 16, C.ink300);
  x += measure(ctx, '· 1m · ', 'value', 16);
  const venue = s.venue === 'hyperliquid' ? 'HYPERLIQUID' : s.venue === 'practice' ? 'PRACTICE' : 'PHOENIX';
  const vcol = s.venue === 'hyperliquid' ? C.signal : s.venue === 'practice' ? C.ink300 : C.phoenix;
  text(ctx, venue, x, 179, 'value', 16, vcol);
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
  text(ctx, 'CALLOUT', 94, 54, 'head', 23, C.paper);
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

/** the giant 3 · 2 · 1, then TRADE, over the chart. True while that count should be the picture */
export function countingDown(input: StageInput, graphic: Cue | null): boolean {
  if (input.room.play !== 'paper' || !input.clock) return false;
  if (graphic?.kind === 'bell') return true;
  if (graphic && graphic.kind !== 'title' && graphic.kind !== 'preshow') return false;
  const c = input.clock;
  const left = c.endsAt != null ? c.endsAt - input.now : null;
  if (c.segment.kind === 'pre' && left != null && left > 0 && left <= 5_000) return true;
  return c.segment.kind === 'round' && c.startedAt != null && input.now - c.startedAt < 1_800;
}

/** the count, centred on the chart: LED digits until the bell, then TRADE */
export function countOver(ctx: Ctx, input: StageInput) {
  const c = input.clock;
  if (!c) return;
  const go = c.segment.kind === 'round';
  const left = !go && c.endsAt != null ? Math.max(0, c.endsAt - input.now) : 0;
  const cx = 960;
  const cy = 530;
  const n = Math.max(1, Math.ceil(left / 1000));
  const t = go ? since(input.now, c.startedAt ?? input.now, 1200) : 1 - (left % 1000) / 1000;
  const k = 0.86 + 0.14 * easePunch(Math.min(1, t * 1.6));
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.fillStyle = alpha(C.ink950, 0.45);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 230 + 70 * (go ? easePunch(Math.min(1, t)) : t), 0, Math.PI * 2);
  ctx.strokeStyle = alpha(C.volt, 0.45 * (1 - Math.min(1, t)));
  ctx.lineWidth = 6;
  ctx.stroke();
  if (go) {
    const size = 132 * k;
    const w = measure(ctx, 'TRADE', 'display', size) + 88;
    const h = size * 1.2;
    fillRR(ctx, { x: cx - w / 2, y: cy - h / 2, w, h }, 22, C.volt);
    text(ctx, 'TRADE', cx, cy + size * 0.34, 'display', size, C.ink950, { align: 'center' });
  } else {
    const h = 260 * k;
    led(ctx, String(n % 10), cx, cy - h / 2, h, C.volt, { align: 'center' });
    if (c.segment.label)
      text(ctx, c.segment.label.toUpperCase(), cx, cy + 190, 'label', 22, C.signal, { align: 'center', max: 720 });
  }
  ctx.restore();
}

/** the bell itself, over the chart: the round is over and the clock is at zero */
export function timeOver(ctx: Ctx, label: string) {
  ctx.save();
  text(ctx, `${label.toUpperCase()} · OVER`, 960, 470, 'label', 22, C.volt, { align: 'center' });
  text(ctx, 'Time', 960, 600, 'display', 140, C.paper, { align: 'center' });
  const w = measure(ctx, 'Time', 'display', 140);
  fillRR(ctx, { x: 960 - w / 2, y: 628, w, h: 8 }, 4, C.volt);
  ctx.restore();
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

  text(ctx, 'RULES', 48, b.y + 54, 'label', 16, C.ink300);
  const rules = [
    `${input.room.drum.roundMin}-MIN ROUNDS`,
    input.room.play === 'paper' ? `${PAPER_HOUSE.leverage}× MAX` : 'LIVE MONEY',
    input.edge ? 'RANKED ON EDGE' : input.score === 'pnl' ? 'RANKED ON P&L' : 'RANKED ON REALISED',
  ].join(' / ');
  text(ctx, rules, 48 + measure(ctx, 'RULES', 'label', 16) + 14, b.y + 56, 'name', 22, C.paper, { max: 600 });

  const box: Rect = { x: 740, y: b.y + 8, w: 440, h: 72 };
  ctx.fillStyle = C.volt;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  const over =
    input.room.state === 'ended' || input.clock?.segment.kind === 'break' || input.clock?.segment.kind === 'result';
  const lead = input.seats.find((s) => s.rank === 1);
  if (over && lead) {
    text(ctx, 'ROUND', box.x + 24, box.y + 30, 'label', 14, C.ink950);
    text(ctx, 'BELT', box.x + 24, box.y + 50, 'label', 14, C.ink950);
    text(ctx, atHandle(lead.name), box.x + box.w - 24, box.y + 50, 'display', 36, C.ink950, {
      align: 'right',
      max: box.w - 120,
    });
  } else {
    const inMarket = (input.screen?.field ?? []).reduce((sum, r) => sum + r.pos.reduce((a, p) => a + p.value, 0), 0);
    text(ctx, 'IN THE', box.x + 24, box.y + 30, 'label', 14, C.ink950);
    text(ctx, 'MARKET', box.x + 24, box.y + 50, 'label', 14, C.ink950);
    text(ctx, usd(inMarket), box.x + box.w - 24, box.y + 52, 'display', 40, C.ink950, {
      align: 'right',
      max: box.w - 130,
    });
  }

  const sponsor = input.room.play === 'paper' ? 'PHOENIX' : input.room.sponsor;
  text(ctx, `${sponsor ? `${sponsor} × ` : ''}CALLOUT`, b.x + b.w - 48, b.y + 30, 'label', 15, C.volt, {
    align: 'right',
    max: 640,
  });
  const where = input.clock?.segment.label;
  text(ctx, where ? `${input.room.name} · ${where}` : input.room.name, b.x + b.w - 48, b.y + 68, 'head', 26, C.paper, {
    align: 'right',
    max: 640,
  });
}

/** dims the chart behind a visit. The tape, the clock and the rules sit outside this band, so they stay bright. */
export function watchShade(ctx: Ctx, spotlight: boolean) {
  ctx.fillStyle = alpha(C.ink900, spotlight ? 0.7 : 0.78);
  ctx.fillRect(0, 148, W, 842);
}

/** the preview's player camera: one picture, centred, with who it is and their realised profit */
export function playerCam(ctx: Ctx, seat: StageSeat, note: string | null, now = 0) {
  const cam: Rect = { x: 640, y: 280, w: 640, h: 360 };
  ctx.save();
  ctx.shadowColor = alpha(C.volt, 0.25);
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 20;
  fillRR(ctx, cam, 16, C.ink900);
  ctx.restore();
  ctx.save();
  rr(ctx, cam, 16);
  ctx.clip();
  const drew = cover(ctx, seat.video, cam) || (seat.face ? cover(ctx, seat.face, cam) : false);
  if (!drew) {
    const init = seat.name
      .replace(/^@+/, '')
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    text(ctx, init, cam.x + cam.w / 2, cam.y + cam.h / 2 + 24, 'display', 72, C.ink300, { align: 'center' });
  }
  ctx.restore();
  ctx.save();
  const on = !!seat.speaking;
  ctx.strokeStyle = on ? C.long : C.volt;
  ctx.lineWidth = on ? 2 + 2 * Math.abs(Math.sin(now / 140)) : 3;
  rr(ctx, cam, 16);
  ctx.stroke();
  ctx.restore();
  if (on) voiceBars(ctx, cam.x + cam.w - 48, cam.y + cam.h - 20, now);
  const tag = seat.out ? 'OUT' : seat.rank === 1 ? 'LEADER' : seat.rank != null ? `RANK ${seat.rank}` : 'ON AIR';
  const who = atHandle(seat.name);
  const pnl = money(seat.net);
  const open = `OPEN ${money(seat.open)}`;
  const ky = cam.y + 330;
  const tw = measure(ctx, tag, 'label', 16) + 28;
  const lw =
    measure(ctx, who, 'head', 20) + 10 + measure(ctx, pnl, 'value', 18) + 14 + measure(ctx, open, 'label', 13) + 28;
  const plate: Rect = { x: cam.x + 24, y: ky, w: tw + lw, h: 40 };
  ctx.save();
  rr(ctx, plate, 10);
  ctx.clip();
  ctx.fillStyle = C.volt;
  ctx.fillRect(plate.x, plate.y, tw, plate.h);
  ctx.fillStyle = C.ink900;
  ctx.fillRect(plate.x + tw, plate.y, lw, plate.h);
  ctx.restore();
  text(ctx, tag, plate.x + 14, plate.y + 27, 'label', 16, C.ink950);
  text(ctx, who, plate.x + tw + 16, plate.y + 27, 'head', 20, C.paper);
  const pnlX = plate.x + tw + 16 + measure(ctx, who, 'head', 20) + 10;
  text(ctx, pnl, pnlX, plate.y + 27, 'value', 18, tone(seat.net));
  text(ctx, open, pnlX + measure(ctx, pnl, 'value', 18) + 14, plate.y + 26, 'label', 13, tone(seat.open));
  if (note) text(ctx, note, plate.x, plate.y + 64, 'label', 16, C.ink300, { max: 600 });
}

type Talk = Extract<Cue, { kind: 'talk' }>;
const BUMP_MS = 1_200;

/** the studio behind the after-show: a quiet grid, so the chart steps back while people are still talking */
export function studio(ctx: Ctx) {
  ctx.fillStyle = '#0d0e11';
  ctx.fillRect(0, 148, W, 842);
  ctx.save();
  ctx.strokeStyle = alpha(C.ink300, 0.045);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 64) {
    ctx.moveTo(x + 0.5, 148);
    ctx.lineTo(x + 0.5, 990);
  }
  for (let y = 192; y <= 990; y += 64) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

/** five bars. Lit and moving only while that person is actually speaking. */
function mic(ctx: Ctx, x: number, y: number, on: boolean, now: number) {
  const box: Rect = { x, y, w: 54, h: 36 };
  fillRR(ctx, box, 10, alpha(C.ink900, 0.9));
  for (let i = 0; i < 5; i++) {
    const h = on ? 6 + 16 * Math.abs(Math.sin(now / 140 + i * 1.3)) : 4;
    ctx.fillStyle = on ? C.volt : C.ink500;
    ctx.fillRect(x + 8 + i * 9, y + 28 - h, 5, h);
  }
}

/** one chair: the picture when there is one, otherwise initials and, for a guest with no camera, that it is voice only */
function chair(
  ctx: Ctx,
  r: Rect,
  who: { name: string; video: StageSeat['video']; face?: StageSeat['face']; speaking?: boolean },
  tag: string,
  tagCol: string,
  caption: string | null,
  ring: string,
  now: number,
) {
  const on = !!who.speaking;
  ctx.save();
  fillRR(ctx, r, 18, C.ink900, on ? C.volt : C.ink700, 3);
  ctx.restore();
  ctx.save();
  rr(ctx, r, 18);
  ctx.clip();
  const drew = cover(ctx, who.video, r) || (who.face ? cover(ctx, who.face, r) : false);
  if (!drew) {
    ctx.fillStyle = C.ink900;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.beginPath();
    ctx.arc(r.x + r.w / 2, r.y + r.h / 2 - 16, 75, 0, Math.PI * 2);
    ctx.strokeStyle = ring;
    ctx.lineWidth = 5;
    ctx.stroke();
    text(ctx, initials(who.name), r.x + r.w / 2, r.y + r.h / 2 - 2, 'display', 48, ring, { align: 'center' });
    if (caption) text(ctx, caption, r.x + r.w / 2, r.y + r.h / 2 + 78, 'label', 14, C.ink300, { align: 'center' });
  }
  ctx.restore();
  const label = tag;
  const handle = atHandle(who.name);
  const tw = measure(ctx, label, 'label', 14) + 24;
  const hw = measure(ctx, handle, 'head', 18) + 28;
  const plate: Rect = { x: r.x + 18, y: r.y + r.h - 58, w: tw + hw, h: 40 };
  ctx.save();
  rr(ctx, plate, 10);
  ctx.clip();
  ctx.fillStyle = tagCol;
  ctx.fillRect(plate.x, plate.y, tw, plate.h);
  ctx.fillStyle = alpha(C.ink900, 0.95);
  ctx.fillRect(plate.x + tw, plate.y, hw, plate.h);
  ctx.restore();
  text(ctx, label, plate.x + 12, plate.y + 27, 'label', 14, C.ink950);
  text(ctx, handle, plate.x + tw + 14, plate.y + 26, 'head', 18, C.paper);
  mic(ctx, r.x + r.w - 74, r.y + r.h - 58, on, now);
}

const personKey = (name: string) => name.replace(/^@+/, '').trim().toLowerCase();

/**
 * A host who is not in the field still sits on the show, so their voice has a picture. A host who is already a trader
 * is that trader's tile, once.
 */
export function hostBeside(ctx: Ctx, input: StageInput) {
  const host = input.host;
  if (!host || input.room.play !== 'paper') return;
  if (input.seats.some((s) => personKey(s.name) === personKey(host.name))) return;
  const r: Rect = { x: 248, y: 28, w: 64, h: 64 };
  const on = !!host.speaking;
  ctx.save();
  ctx.beginPath();
  ctx.arc(r.x + 32, r.y + 32, 30, 0, Math.PI * 2);
  ctx.clip();
  const drew = cover(ctx, host.video, r) || (host.face ? cover(ctx, host.face, r) : false);
  if (!drew) {
    ctx.fillStyle = C.ink900;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    text(ctx, initials(host.name), r.x + 32, r.y + 40, 'head', 22, C.violet, { align: 'center' });
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(r.x + 32, r.y + 32, 30, 0, Math.PI * 2);
  ctx.strokeStyle = on ? C.long : C.violet;
  ctx.lineWidth = on ? 2 + 2 * Math.abs(Math.sin(input.now / 140)) : 2;
  ctx.stroke();
  if (on) voiceBars(ctx, r.x + 16, r.y + r.h - 4, input.now);
}

/** everyone who played the heat, then the host when they were not already one of them. The winner is first among the players. */
function lobbyPeople(input: StageInput, talk: Talk) {
  const heat =
    [...input.room.heats].reverse().find((h) => h.state === 'done' && h.seats.length > 0) ??
    [...input.room.heats].reverse().find((h) => h.seats.length > 0);
  const codes = heat?.seats.length ? heat.seats : input.seats.map((s) => s.code);
  const played = codes.map((c) => input.seats.find((s) => s.code === c)).filter((s): s is StageSeat => !!s);
  const host = input.host ?? null;
  const hostSeat = host ? played.find((s) => personKey(s.name) === personKey(host.name)) : undefined;
  const people = played.map((s) => {
    const isHost = !!hostSeat && s.code === hostSeat.code;
    return {
      name: s.name,
      video: s.video ?? (isHost ? host!.video : null),
      face: s.face ?? null,
      speaking: !!s.speaking || (isHost && !!host!.speaking),
      winner: s.code === talk.seat || (talk.seat == null && s.rank === 1),
      rank: s.rank,
    };
  });
  people.sort((a, b) => Number(b.winner) - Number(a.winner) || (a.rank ?? 99) - (b.rank ?? 99));
  if (host && !hostSeat)
    people.unshift({
      name: host.name,
      video: host.video,
      face: host.face ?? null,
      speaking: !!host.speaking,
      winner: false,
      rank: null,
    });
  return people;
}

/** a row of chairs above the winner's bar. One row up to four; two rows after that. */
function lobbyRects(n: number): Rect[] {
  const top = 258;
  const gap = 20;
  const margin = 64;
  const span = W - margin * 2;
  const cols = n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const avail = 748 - top;
  const h = Math.min(rows === 1 ? 400 : 220, (avail - gap * (rows - 1)) / rows);
  const rects: Rect[] = [];
  for (let row = 0; row < rows; row++) {
    const count = Math.min(cols, n - row * cols);
    const w = Math.min(880, (span - gap * (count - 1)) / count);
    const rowW = count * w + (count - 1) * gap;
    const x0 = (W - rowW) / 2;
    for (let col = 0; col < count; col++) rects.push({ x: x0 + col * (w + gap), y: top + row * (h + gap), w, h });
  }
  return rects;
}

/**
 * The lobby after the bell. Everyone who played is on it, and the host too, unless the host already played and so
 * is already one of them. A camera replaces the profile picture while it is on. The mic moves only while that
 * person is speaking.
 */
export function afterBell(ctx: Ctx, input: StageInput, talk: Talk, now: number) {
  studio(ctx);
  const d = talk.data;
  if (d.bump && now - talk.at < BUMP_MS) {
    text(ctx, d.final ? 'THE BOUT · OVER' : 'ROUND · OVER', 960, 470, 'label', 22, C.volt, { align: 'center' });
    text(ctx, 'After the bell', 960, 600, 'display', 96, C.paper, { align: 'center' });
    const w = measure(ctx, 'After the bell', 'display', 96);
    fillRR(ctx, { x: 960 - w / 2, y: 628, w, h: 8 }, 4, C.volt);
    return;
  }
  const people = lobbyPeople(input, talk);
  const seat = input.seats.find((s) => s.code === talk.seat);
  const guestName = seat?.name ?? d.name;
  text(ctx, 'AFTER THE BELL', 160, 188, 'label', 16, C.volt);
  text(ctx, 'The lobby', 160, 236, 'display', 40, C.paper);
  const rects = lobbyRects(people.length);
  people.forEach((p, i) => {
    const r = rects[i];
    if (!r) return;
    const tag = p.winner ? 'WINNER' : p.rank != null ? `#${p.rank}` : 'HOST';
    const col = p.winner ? C.volt : tag === 'HOST' ? C.violet : C.paper;
    chair(ctx, r, p, tag, col, null, col, now);
  });
  const last = rects[rects.length - 1];
  const bar: Rect = { x: 160, y: last ? Math.min(820, last.y + last.h + 24) : 760, w: 1600, h: 96 };
  fillRR(ctx, bar, 14, alpha(C.ink900, 0.97), C.ink700, 1);
  const badge = d.final ? 'TAKES THE BELT' : 'ADVANCES';
  const badgeCol = C.volt;
  const bw = measure(ctx, badge, 'label', 18) + 48;
  ctx.save();
  rr(ctx, { x: bar.x, y: bar.y, w: bw, h: bar.h }, 14);
  ctx.clip();
  ctx.fillStyle = badgeCol;
  ctx.fillRect(bar.x, bar.y, bw, bar.h);
  ctx.restore();
  text(ctx, badge, bar.x + 24, bar.y + 58, 'label', 18, C.ink950);
  text(ctx, atHandle(guestName), bar.x + bw + 28, bar.y + 44, 'head', 28, C.paper);
  const on = input.edge ? 'FIRST ON EDGE' : 'FIRST ON REALISED PROFIT';
  const line = d.final ? `${on} · TAKES THE BELT` : `${on} · GOES THROUGH`;
  text(ctx, line, bar.x + bw + 28, bar.y + 74, 'label', 14, C.ink300);
  const facts: Array<[string, string, string]> = [
    [input.score === 'pnl' ? 'P&L' : 'REALISED', money(d.net), tone(d.net)],
    ['OPEN', money(seat?.open ?? 0), tone(seat?.open ?? 0)],
    ['PLACE', `${d.rank} OF ${d.field}`, C.paper],
    ['FILLS', String(d.fills), C.paper],
    ...(d.ddPct != null
      ? ([['DRAWDOWN', `${d.ddPct.toFixed(1)}%`, d.ddPct > 0 ? C.short : C.paper]] as Array<[string, string, string]>)
      : []),
  ];
  const fw = (bar.w - bw - 460) / facts.length;
  facts.forEach(([k, v, col], i) => {
    const x = bar.x + bw + 460 + i * fw;
    ctx.fillStyle = C.ink700;
    ctx.fillRect(x, bar.y + 16, 1, bar.h - 32);
    text(ctx, k, x + 18, bar.y + 40, 'label', 12, C.ink300);
    text(ctx, v, x + 18, bar.y + 70, 'big', 22, col, { max: fw - 28 });
  });
}
