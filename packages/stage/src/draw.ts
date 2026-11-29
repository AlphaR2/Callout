// The drawing: primitives in the kit's type and colour, the persistent overlays (scorebug, bug, ticker, alerts, lower
// third) and one painter per layout. Every graphic draws inside its zone; inside a camera tile only that person's
// nameplate, tag and state are drawn (V7 R248, R249).
import { showPlan } from '@earnduel/contract';
import { geometry, STAGE, W } from './geometry';
import { CHAMP_REST_MS } from './confetti';
import { led } from './led';
import { MARK_PATHS } from './mark';
import { easeEnter, easePunch, easeStandard, since } from './motion';
import { alpha, C, F, M } from './tokens';
import type { Rect, StageInput, StageSeat } from './types';

export type Ctx = CanvasRenderingContext2D;

/* ---------------- primitives ---------------- */
export function rr(ctx: Ctx, r: Rect, rad: number) {
  const k = Math.min(rad, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + k, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, k);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, k);
  ctx.closePath();
}
export function fillRR(ctx: Ctx, r: Rect, rad: number, fill: string, stroke?: string, lw = 2) {
  rr(ctx, r, rad);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export type Role = 'display' | 'head' | 'name' | 'body' | 'label' | 'value' | 'big';
const ROLE: Record<Role, { family: string; weight: number; track: number; upper?: boolean }> = {
  display: { family: F.display, weight: 700, track: -0.03 },
  head: { family: F.display, weight: 600, track: -0.02 },
  name: { family: F.body, weight: 600, track: -0.01 },
  body: { family: F.body, weight: 400, track: 0 },
  label: { family: F.mono, weight: 500, track: 0.08, upper: true },
  value: { family: F.mono, weight: 500, track: 0 },
  big: { family: F.mono, weight: 700, track: -0.02 },
};
export function text(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  role: Role,
  size: number,
  color: string,
  o: { align?: CanvasTextAlign; max?: number; baseline?: CanvasTextBaseline } = {},
) {
  const r = ROLE[role];
  ctx.font = `${r.weight} ${size}px "${r.family}"`;
  ctx.fillStyle = color;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'alphabetic';
  const str = r.upper ? s.toUpperCase() : s;
  try {
    ctx.letterSpacing = `${(r.track * size).toFixed(2)}px`;
  } catch {
    /* an older canvas without letter spacing */
  }
  let out = str;
  if (o.max) while (out.length > 1 && ctx.measureText(out).width > o.max) out = out.slice(0, -2) + '…';
  ctx.fillText(out, x, y);
  try {
    ctx.letterSpacing = '0px';
  } catch {
    /* as above */
  }
}

/** the width `text` would draw `s` at */
export function measure(ctx: Ctx, s: string, role: Role, size: number) {
  const r = ROLE[role];
  ctx.font = `${r.weight} ${size}px "${r.family}"`;
  try {
    ctx.letterSpacing = `${(r.track * size).toFixed(2)}px`;
  } catch {
    /* an older canvas without letter spacing */
  }
  const w = ctx.measureText(r.upper ? s.toUpperCase() : s).width;
  try {
    ctx.letterSpacing = '0px';
  } catch {
    /* as above */
  }
  return w;
}

let markPaths: Path2D[] | null = null;
/** the Callout mark (the Horn C) at (x, y) and `size` across */
export function mark(ctx: Ctx, x: number, y: number, size: number, a = 1) {
  markPaths ??= MARK_PATHS.map((p) => new Path2D(p.d));
  const k = size / 240;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(x, y);
  ctx.scale(k, k);
  MARK_PATHS.forEach((p, i) => {
    ctx.fillStyle = C[p.fill];
    ctx.fill(markPaths![i]!, p.rule);
  });
  ctx.restore();
}

/** a video frame cropped to fill `r` (object-fit: cover), optionally mirrored */
export function cover(ctx: Ctx, src: StageSeat['video'], r: Rect) {
  if (!src) return false;
  const vw = src.videoWidth ?? src.width ?? 0,
    vh = src.videoHeight ?? src.height ?? 0;
  if (!vw || !vh) return false;
  const s = Math.max(r.w / vw, r.h / vh),
    w = r.w / s,
    h = r.h / s;
  try {
    ctx.drawImage(src, (vw - w) / 2, (vh - h) / 2, w, h, r.x, r.y, r.w, r.h);
    return true;
  } catch {
    return false;
  }
}

export const money = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2);
  return (n > 0.004 ? '+$' : n < -0.004 ? '−$' : '$') + s;
};
const tone = (n: number) => (n > 0.004 ? C.long : n < -0.004 ? C.short : C.paper);
export const clockText = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000)),
    m = Math.floor(t / 60),
    s = t % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
export const firstName = (n: string) => n.split(/\s+/)[0] ?? n;
/** one @ on screen. A seat often already stores the handle with one, and a second would read as @@. */
export const atHandle = (n: string) => `@${firstName(n).replace(/^@+/, '').toUpperCase()}`;

/** what the LED clock shows: the time left in MM:SS and its colour (signal running, amber in the last minute or paused,
 *  violet on the break, volt blinking twice a second at zero); `lit` null is the blink's dark half, and every segment
 *  stays unlit when nothing counts. `final` once the show is over. */
export function clockFace(input: StageInput): { s: string; lit: string | null; final: boolean } {
  const c = input.clock;
  if (c?.segment.kind === 'result' || input.room.state === 'ended') return { s: '00:00', lit: null, final: true };
  const counting = !!c && (c.segment.kind === 'round' || c.segment.kind === 'pre' || c.segment.kind === 'break');
  const left = counting ? (c!.paused ? (c!.leftMs ?? 0) : c!.endsAt ? c!.endsAt - input.now : null) : null;
  if (left == null) return { s: '00:00', lit: null, final: false };
  if (left <= 0) return { s: '00:00', lit: input.now % 500 < 250 ? C.volt : null, final: false };
  const lit =
    c!.segment.kind === 'break'
      ? C.violet
      : c!.paused || (c!.segment.kind === 'round' && left <= 60_000)
        ? C.amber
        : C.signal;
  return { s: clockText(left), lit, final: false };
}

/* ---------------- the background ---------------- */
/** The background is the same every frame: a full-frame radial gradient, which the recorder's browser would otherwise shade
 *  1920 x 1080 pixels of, 30 times a second. Where an OffscreenCanvas exists (every browser) it is painted once per drawing
 *  context and copied; elsewhere (the tests' canvas) it is painted directly, so the pixels are identical either way. */
const cachedBackground = new WeakMap<object, CanvasImageSource>();
function paintBackground(ctx: Ctx) {
  ctx.fillStyle = C.ink950;
  ctx.fillRect(0, 0, W, 1080);
  const g = ctx.createRadialGradient(960, 560, 80, 960, 560, 1100);
  g.addColorStop(0, alpha(C.ink800, 0.9));
  g.addColorStop(1, alpha(C.ink950, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 1080);
}
export function background(ctx: Ctx) {
  const copy = cachedBackground.get(ctx);
  if (copy) return void ctx.drawImage(copy, 0, 0);
  if (typeof OffscreenCanvas !== 'undefined') {
    const off = new OffscreenCanvas(W, 1080);
    const c = off.getContext('2d');
    if (c) {
      paintBackground(c as unknown as Ctx);
      cachedBackground.set(ctx, off);
      return void ctx.drawImage(off, 0, 0);
    }
  }
  paintBackground(ctx);
}

/** five bars that move only while that person is speaking */
export function voiceBars(ctx: Ctx, x: number, y: number, now: number) {
  for (let i = 0; i < 5; i++) {
    const h = 3 + 11 * Math.abs(Math.sin(now / 140 + i * 1.3));
    ctx.fillStyle = C.long;
    ctx.fillRect(x + i * 5, y - h, 3, h);
  }
}

/* ---------------- a camera tile ---------------- */
export function tile(
  ctx: Ctx,
  seat: StageSeat,
  r: Rect,
  o: { big?: boolean; showTag?: boolean; a?: number; now?: number } = {},
) {
  /* a camera on the tape (16:9, 90 tall): the picture, its rank and its state; the name and numbers sit beside it */
  const mini = r.h < 140,
    rad = mini ? 8 : 18;
  ctx.save();
  ctx.globalAlpha *= o.a ?? 1;
  fillRR(ctx, r, rad, C.ink900);
  ctx.save();
  rr(ctx, r, rad);
  ctx.clip();
  const drew = cover(ctx, seat.video, r);
  /* no camera picture: the person's own profile picture in the kit's circle, else their initials; never a stand-in face */
  const cx = r.x + r.w / 2,
    cy = r.y + r.h * 0.42;
  let faced = false;
  if (!drew && seat.face) {
    const rad = Math.min(r.w, r.h) * 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();
    faced = cover(ctx, seat.face, { x: cx - rad, y: cy - rad, w: rad * 2, h: rad * 2 });
    ctx.restore();
    if (faced) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = alpha(C.ink700, 0.9);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  if (!drew && !faced) {
    const init = seat.name
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const m = Math.min(r.w, r.h),
      my = mini ? r.y + r.h / 2 : cy;
    ctx.beginPath();
    ctx.arc(cx, my, m * (mini ? 0.32 : 0.16), 0, Math.PI * 2);
    ctx.fillStyle = C.ink800;
    ctx.fill();
    text(ctx, init, r.x + r.w / 2, my + m * (mini ? 0.1 : 0.055), 'head', m * (mini ? 0.26 : 0.12), C.ink300, {
      align: 'center',
    });
  }
  if (seat.out) {
    ctx.fillStyle = alpha(C.ink950, 0.62);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    text(
      ctx,
      seat.locked ? (mini ? 'LOCKED' : 'LOCKED · 25% LIMIT') : 'OUT',
      r.x + r.w / 2,
      r.y + r.h / 2 + (mini ? 5 : 0),
      'label',
      mini ? 14 : 22,
      seat.locked ? C.amber : C.ink300,
      { align: 'center' },
    );
  }
  if (mini) {
    ctx.restore();
    if (seat.rank != null) {
      const label = seat.rank === 1 && !seat.out ? '1 · LEAD' : seat.out ? '—' : String(seat.rank);
      const chip = { x: r.x + 6, y: r.y + 6, w: measure(ctx, label, 'big', 12) + 12, h: 22 };
      fillRR(ctx, chip, 6, seat.rank === 1 && !seat.out ? C.volt : alpha(C.ink950, 0.85));
      text(ctx, label, chip.x + chip.w / 2, chip.y + 16, 'big', 12, seat.rank === 1 && !seat.out ? C.ink950 : C.paper, {
        align: 'center',
      });
    }
    rr(ctx, r, rad);
    const now = o.now ?? 0;
    ctx.strokeStyle = seat.speaking ? C.long : alpha(C.ink700, 0.9);
    ctx.lineWidth = seat.speaking ? 2 + 2 * Math.abs(Math.sin(now / 140)) : 1.5;
    ctx.stroke();
    if (seat.speaking) voiceBars(ctx, r.x + r.w - 30, r.y + r.h - 6, now);
    ctx.restore();
    return;
  }
  // the nameplate
  const g = ctx.createLinearGradient(0, r.y + r.h - 150, 0, r.y + r.h);
  g.addColorStop(0, alpha(C.ink950, 0));
  g.addColorStop(1, alpha(C.ink950, 0.92));
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y + r.h - 150, r.w, 150);
  ctx.restore();
  const pad = 20,
    big = o.big ?? r.w > 400;
  if (seat.rank != null) {
    const chip = { x: r.x + pad, y: r.y + pad, w: 64, h: 40 };
    fillRR(ctx, chip, 10, seat.rank === 1 ? C.volt : alpha(C.ink950, 0.85));
    text(ctx, `#${seat.rank}`, chip.x + chip.w / 2, chip.y + 28, 'big', 22, seat.rank === 1 ? C.ink950 : C.paper, {
      align: 'center',
    });
  }
  text(ctx, seat.name, r.x + pad, r.y + r.h - (big ? 62 : 52), 'name', big ? 34 : 26, C.paper, { max: r.w - pad * 2 });
  text(ctx, seat.code, r.x + pad, r.y + r.h - (big ? 28 : 22), 'label', big ? 18 : 15, C.ink300);
  if (o.showTag !== false)
    text(ctx, money(seat.net), r.x + r.w - pad, r.y + r.h - (big ? 28 : 22), 'big', big ? 32 : 24, tone(seat.net), {
      align: 'right',
    });
  rr(ctx, r, 18);
  ctx.strokeStyle = seat.speaking ? C.long : alpha(C.ink700, 0.9);
  ctx.lineWidth = seat.speaking ? 4 : 2;
  ctx.stroke();
  ctx.restore();
}

/* ---------------- persistent overlays ---------------- */
export function scorebug(ctx: Ctx, input: StageInput, label: string) {
  const r = { x: 64, y: 48, w: 600, h: 96 };
  fillRR(ctx, r, 20, alpha(C.ink900, 0.94), C.ink700);
  fillRR(ctx, { x: r.x + 10, y: r.y + 10, w: 76, h: 76 }, 14, C.volt);
  mark(ctx, r.x + 16, r.y + 16, 64);
  const face = clockFace(input);
  text(ctx, label, r.x + 108, r.y + 38, 'label', 16, C.signal, { max: 300 });
  if (face.final) text(ctx, 'FINAL', r.x + 106, r.y + 82, 'big', 40, C.paper);
  else led(ctx, face.s, r.x + 108, r.y + 50, 32, face.lit);
  const lead = [...input.seats].filter((s) => s.rank === 1)[0];
  if (lead) {
    text(ctx, 'LEADER', r.x + r.w - 20, r.y + 38, 'label', 14, C.ink500, { align: 'right' });
    text(ctx, firstName(lead.name), r.x + r.w - 20, r.y + 66, 'name', 24, C.paper, { align: 'right', max: 200 });
    text(ctx, money(lead.net), r.x + r.w - 20, r.y + 88, 'value', 18, tone(lead.net), { align: 'right' });
  }
}

export function bug(ctx: Ctx, input: StageInput) {
  const x = 1856;
  mark(ctx, x - 230, 52, 44);
  text(ctx, 'CALLOUT', x - 176, 76, 'head', 24, C.paper);
  const live = input.room.state === 'live' || input.room.state === 'break';
  const over = input.room.state === 'ended' || input.room.state === 'closed';
  ctx.beginPath();
  ctx.arc(x - 172, 96, 6, 0, Math.PI * 2);
  ctx.fillStyle = live ? C.short : C.ink500;
  ctx.fill();
  text(ctx, live ? 'LIVE' : over ? 'ENDED' : 'SOON', x - 160, 102, 'label', 15, live ? C.paper : C.ink300);
  if (input.room.play === 'paper') text(ctx, 'PAPER MONEY', x, 126, 'label', 15, C.amber, { align: 'right' });
}

/** the standings along the foot during a round: rank, name, realised (a venue room: P&L) */
export function ticker(ctx: Ctx, input: StageInput) {
  const y = 964;
  ctx.fillStyle = alpha(C.ink900, 0.96);
  ctx.fillRect(0, y, W, 116);
  ctx.fillStyle = C.signal;
  ctx.fillRect(0, y, W, 4);
  const rows = input.seats.filter((s) => s.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  text(ctx, input.score === 'pnl' ? 'STANDINGS · P&L' : 'STANDINGS · REALISED', 64, y + 66, 'label', 16, C.signal);
  if (!rows.length) {
    text(ctx, input.room.name, 380, y + 70, 'name', 28, C.paper, { max: 1400 });
    return;
  }
  let x = 380;
  for (const s of rows.slice(0, 8)) {
    text(ctx, String(s.rank), x, y + 70, 'big', 26, s.rank === 1 ? C.volt : C.ink300);
    const arrow = moveArrow(s, input.now);
    if (arrow) text(ctx, arrow.up ? '▲' : '▼', x + 22, y + 44, 'label', 14, arrow.up ? C.long : C.short);
    text(ctx, firstName(s.name), x + 40, y + 70, 'name', 26, s.out ? C.ink500 : C.paper, { max: 150 });
    text(ctx, money(s.net), x + 196, y + 70, 'value', 22, tone(s.net));
    x += 330;
    if (x > W - 200) break;
  }
}

/** an alert dropping in for its hold (about four seconds): its kind on a chip in its colour, the line beside it on ink,
 *  centred at `y` (one alert at a time) */
export function alert(
  ctx: Ctx,
  a: { title: string; text: string; tone: string; at: number; holdMs: number },
  now: number,
  y = 40,
) {
  const life = a.holdMs,
    t = now - a.at;
  if (t < 0 || t > life) return;
  const inT = easePunch(since(now, a.at, M.punch + 120)),
    outT = t > life - M.exit ? 1 - since(now, a.at + life - M.exit, M.exit) : 1;
  const col = a.tone === 'short' ? C.short : a.tone === 'long' ? C.long : a.tone === 'amber' ? C.amber : C.signal;
  const h = 56,
    top = y + (1 - inT) * -30;
  const tagW = Math.min(420, measure(ctx, a.title, 'label', 18)) + 40,
    txtW = Math.min(1300 - tagW, measure(ctx, a.text, 'head', 24)) + 48,
    x = (W - tagW - txtW) / 2;
  ctx.save();
  ctx.globalAlpha *= Math.min(inT, outT);
  ctx.save();
  ctx.shadowColor = alpha(C.ink950, 0.5);
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  fillRR(ctx, { x, y: top, w: tagW + txtW, h }, 12, alpha(C.ink900, 0.96));
  ctx.restore();
  ctx.save();
  rr(ctx, { x, y: top, w: tagW + txtW, h }, 12);
  ctx.clip();
  ctx.fillStyle = col;
  ctx.fillRect(x, top, tagW, h);
  ctx.restore();
  text(ctx, a.title, x + 20, top + 35, 'label', 18, C.ink950, { max: tagW - 40 });
  text(ctx, a.text, x + tagW + 24, top + 37, 'head', 24, C.paper, { max: txtW - 48 });
  ctx.restore();
}

/** a lower third in the bottom band (it takes the ticker's place while it is up, so it never covers a camera) */
export function lowerThird(
  ctx: Ctx,
  l: { kicker: string; name: string; line: string | null; net: number | null },
  at: number,
  now: number,
) {
  const t = easeEnter(since(now, at, M.enter));
  const y = 964;
  ctx.save();
  ctx.fillStyle = alpha(C.ink900, 0.98);
  ctx.fillRect(0, y, W, 116);
  ctx.fillStyle = C.volt;
  ctx.fillRect(0, y, W * t, 4);
  ctx.globalAlpha *= t;
  const x = 64 + (1 - t) * 40;
  text(ctx, l.kicker, x, y + 42, 'label', 16, C.volt, { max: 520 });
  text(ctx, l.name, x, y + 90, 'head', 36, C.paper, { max: 900 });
  if (l.line) text(ctx, l.line, 1000, y + 82, 'body', 26, C.ink300, { max: l.net == null ? 856 : 560 });
  if (l.net != null) text(ctx, money(l.net), 1856, y + 88, 'big', 40, tone(l.net), { align: 'right' });
  ctx.restore();
}

/* ---------------- the layouts ---------------- */
export function soon(ctx: Ctx, input: StageInput, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  const plan = planOf(input);
  mark(ctx, 960 - 90, 230, 180);
  text(ctx, 'STARTING SOON', 960, 520, 'display', 120, C.paper, { align: 'center' });
  text(ctx, `Callout · ${input.room.name}`, 960, 590, 'label', 26, C.signal, { align: 'center', max: 1500 });
  text(
    ctx,
    `${input.room.size === 1 ? 'SOLO' : input.room.size + ' TRADERS'} · ${plan.rounds.length} ROUND${plan.rounds.length === 1 ? '' : 'S'} · ${plan.totalMin} MIN SHOW`,
    960,
    650,
    'label',
    22,
    C.ink300,
    { align: 'center' },
  );
  if (input.room.sponsor) {
    /* the sponsor's logo, fitted inside 360×120 and centred above its line */
    const logo = input.room.sponsorLogo;
    if (logo && logo.width > 0 && logo.height > 0) {
      const k = Math.min(360 / logo.width, 120 / logo.height);
      const w = logo.width * k,
        h = logo.height * k;
      ctx.drawImage(logo, 960 - w / 2, 845 - h, w, h);
    }
    text(ctx, `Presented by ${input.room.sponsor}`, 960, 880, 'label', 20, C.ink300, { align: 'center' });
  }
  ctx.restore();
}

/** the run of show from the room's heats (or the bracket the server will build) */
export function planOf(input: StageInput) {
  return showPlan(input.room.size, input.room.drum);
}

/** a title plate for the walk-in and the opening title */
export function plate(ctx: Ctx, r: Rect, kicker: string, title: string, meta: string, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  fillRR(ctx, r, 26, alpha(C.ink900, 0.94), C.ink700);
  text(ctx, kicker, r.x + 48, r.y + 70, 'label', 22, C.signal, { max: r.w - 280 });
  text(ctx, title, r.x + 44, r.y + 196, 'display', 118, C.paper, { max: r.w - 300 });
  text(ctx, meta, r.x + 48, r.y + 268, 'label', 22, C.ink300, { max: r.w - 280 });
  mark(ctx, r.x + r.w - 236, r.y + 50, 200);
  ctx.fillStyle = C.signal;
  ctx.fillRect(r.x, r.y + r.h - 6, r.w, 6);
  ctx.restore();
}

export function lineup(ctx: Ctx, input: StageInput, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  const z = STAGE,
    n = input.seats.length,
    cols = n <= 8 ? 4 : 8,
    rows = Math.max(1, Math.ceil(n / cols));
  text(ctx, 'THE FIELD', z.x, z.y + 30, 'label', 22, C.signal);
  text(ctx, input.room.name, z.x, z.y + 92, 'head', 54, C.paper, { max: 1600 });
  const top = z.y + 130,
    gap = 20,
    w = (z.w - gap * (cols - 1)) / cols,
    h = Math.min(250, (z.h - 140 - gap * (rows - 1)) / rows);
  input.seats.forEach((s, i) => {
    const r = { x: z.x + (i % cols) * (w + gap), y: top + Math.floor(i / cols) * (h + gap), w, h };
    tile(ctx, s, r, { big: false, showTag: false });
  });
  ctx.restore();
}

/** the path to the final: a column per stage (heats, semi-finals, the final), each heat with the names drawn into it */
export function bracket(ctx: Ctx, input: StageInput, a: number, next: string | null = null) {
  ctx.save();
  ctx.globalAlpha *= a;
  const z = STAGE;
  text(
    ctx,
    next ? `THE BREAK · NEXT: ${next.toUpperCase()}` : 'THE PATH TO THE FINAL',
    z.x,
    z.y + 30,
    'label',
    22,
    C.signal,
  );
  const heats = input.room.heats.length
    ? input.room.heats
    : planOf(input).rounds.map((r) => ({
        id: r.title,
        stage: r.stage,
        title: r.title,
        seats: [] as string[],
        state: 'waiting' as const,
        through: [] as string[],
        keep: r.keep,
      }));
  const stages = (['heat', 'semi', 'final'] as const)
    .map((st) => heats.filter((h) => h.stage === st))
    .filter((c) => c.length);
  const colW = Math.min(520, (z.w - 48 * (stages.length - 1)) / stages.length);
  const name = (code: string) => firstName(input.seats.find((s) => s.code === code)?.name ?? code);
  stages.forEach((col, ci) => {
    const x = z.x + ci * (colW + 48);
    const cardH = Math.min(300, (z.h - 90 - 24 * (col.length - 1)) / col.length);
    col.forEach((h, hi) => {
      const y = z.y + 70 + hi * (cardH + 24) + (z.h - 90 - col.length * (cardH + 24) + 24) / 2;
      const on = h.state === 'live';
      fillRR(ctx, { x, y, w: colW, h: cardH }, 16, on ? alpha(C.volt, 0.08) : C.ink900, on ? C.volt : C.ink700);
      text(ctx, h.title.toUpperCase(), x + 24, y + 44, 'head', 26, h.stage === 'final' ? C.volt : C.paper, {
        max: colW - 160,
      });
      text(
        ctx,
        h.state === 'done' ? 'DONE' : on ? 'LIVE' : `TOP ${h.keep} THROUGH`,
        x + colW - 24,
        y + 40,
        'label',
        15,
        on ? C.volt : C.ink300,
        { align: 'right' },
      );
      const rows = Math.max(1, Math.min(4, h.seats.length || 4)),
        rh = (cardH - 70) / rows;
      for (let k = 0; k < rows; k++) {
        const code = h.seats[k];
        const through = code ? h.through.includes(code) : false;
        text(
          ctx,
          code ? name(code) : '—',
          x + 24,
          y + 70 + rh * k + rh / 2 + 9,
          'name',
          24,
          code ? (through ? C.long : C.paper) : C.ink500,
          { max: colW - 80 },
        );
        if (through)
          text(ctx, 'THROUGH', x + colW - 24, y + 70 + rh * k + rh / 2 + 7, 'label', 14, C.long, { align: 'right' });
      }
    });
  });
  ctx.restore();
}

/** a person in a ring: their profile picture, else their initials; `col` is the ring */
export function ring(
  ctx: Ctx,
  cx: number,
  cy: number,
  rad: number,
  name: string,
  col: string,
  face?: StageSeat['face'],
  lw = 4,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fillStyle = C.ink900;
  ctx.fill();
  ctx.clip();
  const box = { x: cx - rad, y: cy - rad, w: rad * 2, h: rad * 2 };
  if (!face || !cover(ctx, face, box)) {
    const init = name
      .replace(/^@+/, '')
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    text(ctx, init, cx, cy + rad * 0.21, 'head', rad * 0.6, C.ink300, { align: 'center' });
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, rad - lw / 2, 0, Math.PI * 2);
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** a pill of words: `fill` behind ink, or an outline in `col` (`fill` null) */
function pill(ctx: Ctx, s: string, right: number, cy: number, size: number, col: string, fill: boolean) {
  const w = measure(ctx, s, 'label', size) + size * 1.8,
    h = size * 2.2;
  const r = { x: right - w, y: cy - h / 2, w, h };
  if (fill) fillRR(ctx, r, h / 2, col);
  else fillRR(ctx, r, h / 2, alpha(col, 0.12), col, 1.5);
  text(ctx, s, r.x + size * 0.9, cy + size * 0.36, 'label', size, fill ? C.ink950 : col);
  return w;
}

/** the watch view's panel: ink, a hairline, a deep shadow */
function panel(ctx: Ctx, r: Rect) {
  ctx.save();
  ctx.shadowColor = alpha(C.ink950, 0.6);
  ctx.shadowBlur = 90;
  ctx.shadowOffsetY = 30;
  fillRR(ctx, r, 22, alpha(C.ink900, 0.97));
  ctx.restore();
  fillRR(ctx, r, 22, alpha(C.ink900, 0), C.ink700, 1.5);
}

export interface BoardRow {
  rank: number;
  name: string;
  /** their profile picture, when the page has loaded it */
  face?: StageSeat['face'];
  net: number;
  open?: number;
  /** a Paper room: the Edge so far, shown beside the realised profit when the board is ranked on it */
  edge?: number | null;
  /** a venue room's P&L as a per cent of start */
  pct?: number;
  through?: boolean;
  out?: boolean;
  locked?: boolean;
  /** a score held for review (still in the round) */
  held?: boolean;
  /** the final board of a Hard contest: the share of the round a trade was open (per cent), and whether it fell under the
   *  rule (out of the ranking) */
  openPct?: number;
  dq?: boolean;
  /** the rank before the last move and when it moved: the row slides from there */
  prev?: number;
  movedAt?: number;
}
/** a per cent of start, signed: +2.90% · −0.40% */
export const pctText = (p: number) => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(2) + '%';
/** a rank move: how long the row slides, and how long its arrow stays */
const MOVE_MS = 700;
const ARROW_MS = 5_000;
/** how far a row has come from its old rank (0 at the move, 1 once it is home); 1 when it did not move */
export function moveT(
  r: { prev?: number | undefined; movedAt?: number | undefined; rank: number | null },
  now: number,
) {
  if (r.prev == null || r.movedAt == null || r.rank == null || r.prev === r.rank) return 1;
  return easeStandard(since(now, r.movedAt, MOVE_MS));
}
/** ▲ or ▼ while a move is fresh, else null */
export function moveArrow(
  r: { prev?: number | undefined; movedAt?: number | undefined; rank: number | null },
  now: number,
): { up: boolean } | null {
  if (r.prev == null || r.movedAt == null || r.rank == null || r.prev === r.rank) return null;
  if (now - r.movedAt > ARROW_MS || now < r.movedAt) return null;
  return { up: r.rank < r.prev };
}
/** standings or a result: ranked by realised profit, open P&L shown, never ranked; a venue room (`score` 'pnl') ranks by
 *  P&L, equity − start with open positions in it, and shows it as a per cent of start beside it */
export function board(
  ctx: Ctx,
  rows: BoardRow[],
  title: string,
  a: number,
  result = false,
  now?: number,
  score: 'realized' | 'pnl' = 'realized',
  /* a Paper room is ranked on Edge: the words say so (28 Nov 2026) */
  edge = false,
) {
  const pnl = score === 'pnl';
  const list = rows.slice(0, 8);
  /* the watch view's leaderboard panel: four rows fit the preview's board, more grow the panel */
  const preview = list.length <= 4;
  const rh = preview ? 104 : 78;
  const h = preview ? 620 : 168 + Math.max(1, list.length) * rh + 24;
  const p: Rect = preview
    ? { x: 360, y: 200, w: 1200, h: 620 }
    : { x: (W - 1400) / 2, y: Math.max(140, (1080 - h) / 2 - 10), w: 1400, h };
  ctx.save();
  ctx.globalAlpha *= a;
  panel(ctx, p);
  const final = result && /FINAL/.test(title);
  text(ctx, title, p.x + 40, p.y + 50, 'label', 15, C.volt, { max: p.w * 0.52 });
  const heading = final ? 'The standings' : result ? 'Who goes through' : 'The leaderboard';
  text(ctx, heading, p.x + 40, p.y + 98, 'head', 36, C.paper, { max: p.w * 0.55 });
  const [l1, l2] = edge
    ? final
      ? ['RANKED ON EDGE', 'FIRST TAKES THE BELT']
      : result
        ? ['RANKED ON EDGE', 'THE TOP GO THROUGH']
        : ['RANKED ON EDGE', 'REALISED PROFIT SHOWN BESIDE IT']
    : final
      ? ['REALISED PROFIT', 'FIRST TAKES THE BELT']
      : result
        ? ['REALISED PROFIT AFTER FEES', 'THE TOP GO THROUGH']
        : pnl
          ? ['RANKED BY P&L', 'OPEN POSITIONS INCLUDED · % OF START']
          : ['RANKED BY REALISED PROFIT', 'OPEN P&L SHOWN, NEVER RANKED'];
  text(ctx, l1, p.x + p.w - 40, p.y + 48, 'label', 14, C.ink300, { align: 'right', max: 420 });
  text(ctx, l2, p.x + p.w - 40, p.y + 72, 'label', 14, C.ink300, { align: 'right', max: 420 });
  /* each bar is the row's result against the biggest on the board, in its own colour */
  const most = Math.max(...list.map((s) => Math.abs(s.net)), 0.01);
  const barW = Math.min(440, p.w - 860);
  list.forEach((s, i) => {
    /* a row that changed rank slides from its old place (rows past the eighth come from the foot) */
    const t = now == null ? 1 : moveT(s, now);
    const from = s.prev != null ? Math.min(s.prev - 1, list.length) : i;
    const y = p.y + (preview ? 146 : 150) + (t < 1 ? from + (i - from) * t : i) * rh;
    const cy = y + (preview ? 42 : rh / 2);
    const lead = i === 0 && s.rank === 1;
    const hiCol = final || !result ? C.volt : C.long;
    /* a Hard contest's trader under the time rule is out of the ranking: no place */
    text(ctx, s.dq ? '—' : String(s.rank), p.x + 40, cy + 11, 'display', 30, s.rank === 1 ? hiCol : C.ink300);
    const arrow = now == null || result ? null : moveArrow(s, now);
    if (arrow) text(ctx, arrow.up ? '▲' : '▼', p.x + 78, cy - 18, 'label', 14, arrow.up ? C.long : C.short);
    ring(ctx, p.x + 118, cy, preview ? 32 : 26, s.name, s.rank === 1 ? hiCol : C.ink700, s.face);
    const state = s.dq ? 'OUT' : s.locked ? 'LOCKED · 25% LIMIT' : s.held && !result ? 'UNDER REVIEW' : null;
    const sub = [state, s.openPct != null ? `OPEN ${Math.round(s.openPct)}% OF THE ROUND` : null]
      .filter(Boolean)
      .join(' · ');
    text(ctx, atHandle(s.name), p.x + 168, cy + (sub ? -4 : 8), 'head', 22, s.out ? C.ink500 : C.paper, { max: 200 });
    if (sub) text(ctx, sub, p.x + 168, cy + 22, 'label', 13, state ? C.amber : C.ink500, { max: 200 });
    const bar: Rect = { x: p.x + 390, y: cy - 18, w: barW, h: 36 };
    fillRR(ctx, bar, 8, alpha(C.ink300, 0.08));
    const fill = (Math.abs(s.net) / most) * bar.w;
    if (Math.abs(s.net) > 0.004) fillRR(ctx, { ...bar, w: Math.max(8, fill) }, 8, alpha(tone(s.net), 0.85));
    const numX = bar.x + bar.w + 24;
    const edgeTxt =
      edge && s.edge != null ? `EDGE ${s.edge > 0 ? '+' : s.edge < 0 ? '−' : ''}${Math.abs(s.edge)}` : null;
    const second =
      pnl && s.pct != null
        ? pctText(s.pct)
        : s.open != null
          ? [edgeTxt, `OPEN ${money(s.open)}`].filter(Boolean).join(' · ')
          : edgeTxt;
    text(ctx, money(s.net), numX, cy + (second ? 0 : 8), 'big', 30, tone(s.net), { max: 190 });
    if (second)
      text(ctx, second, numX, cy + 28, 'label', 13, pnl && s.pct != null ? tone(s.pct) : C.ink300, { max: 190 });
    const belt = final && s.rank === 1;
    const mark = belt ? 'BELT' : result && s.through ? 'THROUGH' : !result && lead ? 'LEADER' : null;
    if (mark) pill(ctx, mark, p.x + p.w - 40, cy, 13, belt || mark === 'LEADER' ? C.volt : C.long, true);
  });
  if (!list.length) text(ctx, 'The standings appear at the first bell.', p.x + 40, p.y + 200, 'body', 28, C.ink500);
  ctx.restore();
}

/** the bell: the count to the bell (pre-show), or TRADE as a round starts, with the round's name */
export function bell(ctx: Ctx, input: StageInput, a: number, label: string | null, endsAt: number | null) {
  const g = geometry('bell', input.seats.length);
  const cd = g.zones.CD!;
  const c = input.clock;
  const go = c?.segment.kind === 'round';
  const left = endsAt != null && !go ? endsAt - input.now : c?.endsAt && !go ? c.endsAt - input.now : 0;
  const cx = cd.x + cd.w / 2,
    cy = cd.y + cd.h / 2;
  ctx.save();
  ctx.globalAlpha *= a;
  /* 3 · 2 · 1 in volt LED digits, then TRADE on a volt slab, centred in the ring, the label under it */
  const n = Math.max(1, Math.ceil(left / 1000));
  const t = go ? since(input.now, c?.startedAt ?? input.now, 1200) : 1 - (left % 1000) / 1000;
  const k = 0.86 + 0.14 * easePunch(Math.min(1, t * 1.6));
  const colour = C.volt;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fillStyle = alpha(colour, 0.08);
  ctx.fill();
  /* a ring that opens out and fades, once per beat */
  ctx.beginPath();
  ctx.arc(cx, cy, 250 + 90 * easeEnter(t), 0, Math.PI * 2);
  ctx.strokeStyle = alpha(colour, 0.55 * (1 - t));
  ctx.lineWidth = 6;
  ctx.stroke();
  if (go) {
    const size = 120 * k;
    const w = measure(ctx, 'TRADE', 'display', size) + 100 * k,
      h = size * 1.3;
    fillRR(ctx, { x: cx - w / 2, y: cy - h / 2, w, h }, 24 * k, C.volt);
    text(ctx, 'TRADE', cx, cy + size * 0.36, 'display', size, C.ink950, { align: 'center' });
  } else {
    const h = 260 * k;
    led(ctx, String(n % 10), cx, cy - h / 2, h, C.volt, { align: 'center' });
  }
  if (label) text(ctx, label.toUpperCase(), cx, cy + 300, 'label', 26, C.signal, { align: 'center', max: cd.w });
  ctx.restore();
}

/** time: a round is over (its result follows) */
export function timeCard(ctx: Ctx, label: string, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  text(ctx, `${label} · OVER`, 960, 430, 'label', 22, C.volt, { align: 'center' });
  text(ctx, 'Time', 960, 600, 'display', 180, C.paper, { align: 'center' });
  const w = measure(ctx, 'Time', 'display', 180) * a;
  fillRR(ctx, { x: 960 - w / 2, y: 640, w, h: 8 }, 4, C.volt);
  ctx.restore();
}

/** the break, when the next round's table is drawn: who plays it, what they banked last time, and the round's terms */
export function upNext(ctx: Ctx, input: StageInput, heat: StageInput['room']['heats'][number], a: number) {
  const p: Rect = { x: 460, y: 240, w: 1000, h: 520 };
  ctx.save();
  ctx.globalAlpha *= a;
  panel(ctx, p);
  text(ctx, 'UP NEXT · AFTER THE BREAK', 960, p.y + 60, 'label', 16, C.volt, { align: 'center' });
  text(ctx, heat.title, 960, p.y + 130, 'display', 52, C.paper, { align: 'center', max: p.w - 80 });
  const who = heat.seats.slice(0, 4).map((c) => input.seats.find((s) => s.code === c));
  const step = 220,
    x0 = 960 - ((who.length - 1) * step) / 2;
  who.forEach((s, i) => {
    const cx = x0 + i * step;
    ring(ctx, cx, p.y + 255, 65, s?.name ?? '', s?.rank === 1 ? C.volt : C.ink700, s?.face, 5);
    text(ctx, s ? firstName(s.name) : '—', cx, p.y + 360, 'head', 20, C.paper, { align: 'center', max: 200 });
    if (s && s.rank != null)
      text(ctx, `BANKED ${money(s.net)}`, cx, p.y + 388, 'label', 13, tone(s.net), { align: 'center', max: 200 });
  });
  /* who the last round sent home, and the next round's terms */
  const last = input.room.heats.findLast((h) => h.state === 'done' && h.seats.length > 0);
  const gone = last ? last.seats.filter((c) => !last.through.includes(c)) : [];
  const goneNames = gone.map((c) => firstName(input.seats.find((s) => s.code === c)?.name ?? c).toUpperCase());
  const terms = [
    `${heat.seats.length} TRADERS`,
    `${input.room.drum.roundMin}-MIN ROUND`,
    heat.stage === 'final' ? 'ONE WINNER' : `TOP ${heat.keep} THROUGH`,
  ].join(' · ');
  const out = goneNames.length ? `${goneNames.join(', ')} ${goneNames.length === 1 ? 'IS' : 'ARE'} OUT · ` : '';
  const w = measure(ctx, out, 'label', 16) + measure(ctx, terms, 'label', 16);
  const fx = 960 - w / 2;
  if (out) text(ctx, out, fx, p.y + 480, 'label', 16, C.short);
  text(ctx, terms, fx + measure(ctx, out, 'label', 16), p.y + 480, 'label', 16, C.ink300);
  ctx.restore();
}

export function champion(
  ctx: Ctx,
  win: { name: string; net: number } | null,
  a: number,
  at: number,
  now: number,
  ended: boolean,
  rest: ReadonlyArray<{ rank: number; name: string; net: number }> = [],
  facts: {
    face?: StageSeat['face'];
    fills?: number | null;
    field?: number;
    score?: 'realized' | 'pnl';
    /** ranked on Edge (a Paper room) */
    edge?: boolean;
    open?: number | null;
  } = {},
) {
  const hero = geometry('champ', 1).zones.HERO!;
  const cx = hero.x + hero.w / 2;
  ctx.save();
  ctx.globalAlpha *= a;
  const t = easeEnter(since(now, at, M.enter * 2));
  if (win) {
    /* the watch view's winner card, centred: their picture in a volt ring, the call, the name, three facts from the
       board and how it was ranked */
    ring(ctx, cx, hero.y + 95, 78, win.name, C.volt, facts.face ?? null, 5);
    const call = ended ? 'WINS THE BOUT · TAKES THE BELT' : 'FIRST ON THE BOARD';
    text(ctx, call, cx, hero.y + 225, 'label', 20, C.volt, { align: 'center' });
    text(ctx, atHandle(win.name), cx, hero.y + 330 + (1 - t) * 30, 'display', 84, C.paper, {
      align: 'center',
      max: hero.w,
    });
    const openLine = facts.score === 'pnl' || facts.open == null ? null : `OPEN ${money(facts.open)}`;
    const cards: Array<[string, string, string]> = [
      [facts.score === 'pnl' ? 'P&L' : 'REALISED PROFIT', money(win.net), tone(win.net)],
      ...(facts.field ? ([['PLACE', `1 OF ${facts.field}`, C.paper]] as Array<[string, string, string]>) : []),
      ...(facts.fills != null ? ([['FILLS', String(facts.fills), C.paper]] as Array<[string, string, string]>) : []),
    ];
    const cw = 250,
      x0 = cx - (cards.length * cw + 14 * (cards.length - 1)) / 2;
    cards.forEach(([l, v, col], i) => {
      const r = { x: x0 + i * (cw + 14), y: hero.y + 372, w: cw, h: 112 };
      fillRR(ctx, r, 14, alpha(C.ink900, 0.92), C.ink700, 1);
      text(ctx, l, r.x + r.w / 2, r.y + 38, 'label', 13, C.ink300, { align: 'center' });
      text(ctx, v, r.x + r.w / 2, r.y + (i === 0 && openLine ? 76 : 88), 'big', i === 0 && openLine ? 32 : 38, col, {
        align: 'center',
        max: cw - 32,
      });
      if (i === 0 && openLine)
        text(ctx, openLine, r.x + r.w / 2, r.y + 104, 'label', 13, tone(facts.open ?? 0), {
          align: 'center',
          max: cw - 24,
        });
    });
    const word = facts.edge ? 'RANKED ON EDGE' : facts.score === 'pnl' ? 'RANKED ON P&L' : 'RANKED ON REALISED PROFIT';
    pill(ctx, word, cx + (measure(ctx, word, 'label', 16) + 16 * 1.8) / 2, hero.y + 534, 16, C.volt, false);
    /* the rest of the field, under the champion: rank, name and result from the public board */
    if (rest.length) {
      const shown = rest.slice(0, 3);
      const more = rest.length - shown.length;
      const base = hero.y + 620,
        lx = cx - 320,
        rx = cx + 320;
      text(ctx, 'THE REST OF THE FIELD', lx, base, 'label', 16, C.ink500);
      shown.forEach((r, i) => {
        const e = easeEnter(since(now, at + CHAMP_REST_MS + i * M.stagger * 2, M.enter));
        if (e <= 0) return;
        ctx.save();
        ctx.globalAlpha *= e;
        const y = base + 44 + i * 40 + (1 - e) * 16;
        text(ctx, `#${r.rank}`, lx, y, 'big', 24, C.ink500);
        text(ctx, r.name, lx + 72, y, 'name', 26, C.ink300, { max: 380 });
        text(ctx, money(r.net), rx, y, 'big', 26, tone(r.net), { align: 'right' });
        ctx.restore();
      });
      if (more > 0) {
        const e = easeEnter(since(now, at + CHAMP_REST_MS + shown.length * M.stagger * 2, M.enter));
        if (e > 0) text(ctx, `+${more} MORE`, rx, base, 'label', 16, alpha(C.ink500, e), { align: 'right' });
      }
    }
  } else {
    text(ctx, ended ? 'THE RESULT' : 'THE STANDINGS', cx, hero.y + 225, 'label', 20, C.volt, { align: 'center' });
    text(ctx, 'The final standings', cx, hero.y + 330, 'display', 64, C.paper, { align: 'center' });
  }
  ctx.restore();
}
