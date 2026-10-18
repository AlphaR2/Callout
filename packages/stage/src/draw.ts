// The drawing: primitives in the kit's type and colour, the persistent overlays (scorebug, bug, ticker, alerts, lower
// third) and one painter per layout. Every graphic draws inside its zone; inside a camera tile only that person's
// nameplate, tag and state are drawn (V7 R248, R249).
import { showPlan } from '@earnduel/contract';
import { geometry, STAGE, W } from './geometry';
import { CHAMP_REST_MS } from './confetti';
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

type Role = 'display' | 'head' | 'name' | 'body' | 'label' | 'value' | 'big';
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

let markPaths: Path2D[] | null = null;
/** the EarnDuel mark: a volt disc with the ink E, at (x, y) and `size` across */
export function mark(ctx: Ctx, x: number, y: number, size: number, a = 1) {
  markPaths ??= MARK_PATHS.map((p) => new Path2D(p.d));
  const k = size / 240;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.arc(120, 120, 114, 0, Math.PI * 2);
  ctx.fillStyle = C.volt;
  ctx.fill();
  MARK_PATHS.forEach((p, i) => {
    const path = markPaths![i]!;
    ctx.save();
    ctx.globalAlpha *= p.alpha;
    if (p.fill) {
      ctx.fillStyle = C.ink950;
      ctx.fill(path);
    } else {
      ctx.strokeStyle = C.ink950;
      ctx.lineWidth = p.stroke;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path);
    }
    ctx.restore();
  });
  ctx.restore();
}

/** a video frame cropped to fill `r` (object-fit: cover), optionally mirrored */
function cover(ctx: Ctx, src: StageSeat['video'], r: Rect) {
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
const firstName = (n: string) => n.split(/\s+/)[0] ?? n;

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

/* ---------------- a camera tile ---------------- */
export function tile(ctx: Ctx, seat: StageSeat, r: Rect, o: { big?: boolean; showTag?: boolean; a?: number } = {}) {
  ctx.save();
  ctx.globalAlpha *= o.a ?? 1;
  fillRR(ctx, r, 18, C.ink900);
  ctx.save();
  rr(ctx, r, 18);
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
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(r.w, r.h) * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = C.ink800;
    ctx.fill();
    text(
      ctx,
      init,
      r.x + r.w / 2,
      r.y + r.h * 0.42 + Math.min(r.w, r.h) * 0.055,
      'head',
      Math.min(r.w, r.h) * 0.12,
      C.ink300,
      { align: 'center' },
    );
  }
  if (seat.out) {
    ctx.fillStyle = alpha(C.ink950, 0.62);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    text(
      ctx,
      seat.locked ? 'LOCKED · 25% LIMIT' : 'OUT',
      r.x + r.w / 2,
      r.y + r.h / 2,
      'label',
      22,
      seat.locked ? C.amber : C.ink300,
      { align: 'center' },
    );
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
  const c = input.clock;
  const counting = !!c && (c.segment.kind === 'round' || c.segment.kind === 'pre' || c.segment.kind === 'break');
  const left = counting ? (c!.paused ? (c!.leftMs ?? 0) : c!.endsAt ? c!.endsAt - input.now : null) : null;
  const shown =
    c?.segment.kind === 'result' || input.room.state === 'ended' ? 'FINAL' : left == null ? '--:--' : clockText(left);
  text(ctx, label, r.x + 108, r.y + 38, 'label', 16, C.signal, { max: 300 });
  text(ctx, shown, r.x + 106, r.y + 82, 'big', 40, c?.paused ? C.amber : C.paper);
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
  text(ctx, 'EARNDUEL', x - 176, 76, 'head', 24, C.paper);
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

/** an alert dropping in from the top for its hold (about four seconds) */
export function alert(
  ctx: Ctx,
  a: { title: string; text: string; tone: string; at: number; holdMs: number },
  now: number,
) {
  const life = a.holdMs,
    t = now - a.at;
  if (t < 0 || t > life) return;
  const inT = easePunch(since(now, a.at, M.punch + 120)),
    outT = t > life - M.exit ? 1 - since(now, a.at + life - M.exit, M.exit) : 1;
  const col = a.tone === 'short' ? C.short : a.tone === 'long' ? C.long : a.tone === 'amber' ? C.amber : C.signal;
  const w = 880,
    r = { x: (W - w) / 2, y: 40 + (1 - inT) * -60, w, h: 104 };
  ctx.save();
  ctx.globalAlpha *= Math.min(inT, outT);
  fillRR(ctx, r, 22, alpha(C.ink900, 0.97), col, 3);
  fillRR(ctx, { x: r.x + 18, y: r.y + 18, w: 8, h: r.h - 36 }, 4, col);
  text(ctx, a.title, r.x + 48, r.y + 44, 'label', 18, col, { max: w - 96 });
  text(ctx, a.text, r.x + 48, r.y + 82, 'name', 30, C.paper, { max: w - 96 });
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
  text(ctx, `EarnDuel · ${input.room.name}`, 960, 590, 'label', 26, C.signal, { align: 'center', max: 1500 });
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

export interface BoardRow {
  rank: number;
  name: string;
  net: number;
  open?: number;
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
) {
  const pnl = score === 'pnl';
  ctx.save();
  ctx.globalAlpha *= a;
  const z = STAGE;
  text(ctx, title, z.x, z.y + 30, 'label', 22, C.signal, { max: z.w });
  text(
    ctx,
    result
      ? 'The cut: who goes through'
      : pnl
        ? 'Ranked by P&L · open positions included · % of start'
        : 'Ranked by realised profit · open P&L shown, never ranked',
    z.x,
    z.y + 70,
    'body',
    24,
    C.ink300,
  );
  const list = rows.slice(0, 8);
  const rh = Math.min(76, (z.h - 120) / Math.max(1, list.length));
  list.forEach((s, i) => {
    /* a row that changed rank slides from its old place (rows past the eighth come from the foot) */
    const t = now == null ? 1 : moveT(s, now);
    const from = s.prev != null ? Math.min(s.prev - 1, list.length) : i;
    const y = z.y + 110 + (t < 1 ? from + (i - from) * t : i) * rh;
    const hi = result ? !!s.through : i === 0;
    fillRR(
      ctx,
      { x: z.x, y, w: z.w, h: rh - 10 },
      14,
      hi ? alpha(result ? C.long : C.volt, 0.1) : C.ink900,
      hi ? alpha(result ? C.long : C.volt, 0.5) : C.ink700,
    );
    /* a Hard contest's trader under the time rule is out of the ranking: no place */
    text(
      ctx,
      s.dq ? '—' : String(s.rank),
      z.x + 36,
      y + rh / 2 + 8,
      'big',
      32,
      hi ? (result ? C.long : C.volt) : C.ink300,
    );
    const arrow = now == null || result ? null : moveArrow(s, now);
    if (arrow) text(ctx, arrow.up ? '▲' : '▼', z.x + 84, y + rh / 2 + 6, 'label', 18, arrow.up ? C.long : C.short);
    text(ctx, s.name, z.x + 120, y + rh / 2 + 8, 'name', 32, s.out ? C.ink500 : C.paper, { max: 760 });
    if (s.openPct != null)
      text(ctx, `OPEN ${Math.round(s.openPct)}%`, z.x + 900, y + rh / 2 + 30, 'label', 14, s.dq ? C.amber : C.ink500);
    if (result && s.through) text(ctx, 'THROUGH', z.x + 900, y + rh / 2 + 6, 'label', 18, C.long);
    else if (s.dq) text(ctx, 'OUT', z.x + 900, y + rh / 2 + 6, 'label', 18, C.amber);
    else if (s.locked) text(ctx, 'LOCKED', z.x + 900, y + rh / 2 + 6, 'label', 18, C.amber);
    else if (s.held && !result) text(ctx, 'UNDER REVIEW', z.x + 900, y + rh / 2 + 6, 'label', 18, C.amber);
    if (pnl && s.pct != null && !result)
      text(ctx, pctText(s.pct), z.x + z.w - 330, y + rh / 2 + 8, 'value', 26, tone(s.pct), { align: 'right' });
    else if (s.open != null && !result)
      text(ctx, money(s.open), z.x + z.w - 330, y + rh / 2 + 8, 'value', 26, C.ink300, { align: 'right' });
    text(ctx, money(s.net), z.x + z.w - 36, y + rh / 2 + 8, 'big', 34, tone(s.net), { align: 'right' });
  });
  if (!list.length) text(ctx, 'The standings appear at the first bell.', z.x, z.y + 160, 'body', 28, C.ink500);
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
  /* one word, centred in its ring, the label directly under it (a display face sits about 0.36 of its size below the
     middle of its capitals) */
  const word = go ? 'GO' : String(Math.max(1, Math.ceil(left / 1000)));
  const t = go ? since(input.now, c?.startedAt ?? input.now, 1200) : 1 - (left % 1000) / 1000;
  const size = (go ? 340 : 300) * (0.86 + 0.14 * easePunch(Math.min(1, t * 1.6)));
  const colour = go ? C.volt : C.signal;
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
  text(ctx, word, cx, cy + size * 0.36, 'display', size, go ? C.volt : C.paper, { align: 'center' });
  if (label) text(ctx, label.toUpperCase(), cx, cy + 300, 'label', 26, C.signal, { align: 'center', max: cd.w });
  ctx.restore();
}

/** time: a round is over (its result follows) */
export function timeCard(ctx: Ctx, label: string, a: number) {
  ctx.save();
  ctx.globalAlpha *= a;
  text(ctx, 'TIME', 960, 560, 'display', 260, C.paper, { align: 'center' });
  text(ctx, `${label.toUpperCase()} IS OVER`, 960, 650, 'label', 28, C.signal, { align: 'center' });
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
) {
  const hero = geometry('champ', 1).zones.HERO!;
  ctx.save();
  ctx.globalAlpha *= a;
  const t = easeEnter(since(now, at, M.enter * 2));
  text(ctx, ended ? 'THE RESULT' : 'THE STANDINGS', hero.x, hero.y + 60, 'label', 24, C.signal);
  if (win) {
    text(ctx, 'CHAMPION', hero.x - 6, hero.y + 240 + (1 - t) * 40, 'display', 150, C.volt);
    text(ctx, win.name, hero.x, hero.y + 340, 'head', 64, C.paper, { max: hero.w });
    text(ctx, money(win.net), hero.x, hero.y + 440, 'big', 72, tone(win.net));
    text(ctx, 'REALISED PROFIT', hero.x, hero.y + 486, 'label', 20, C.ink300);
    /* the rest of the field, under the champion: rank, name and result from the public board */
    if (rest.length) {
      const shown = rest.slice(0, 3);
      const more = rest.length - shown.length;
      const base = hero.y + 566;
      text(ctx, 'THE REST OF THE FIELD', hero.x, base, 'label', 18, C.ink500);
      shown.forEach((r, i) => {
        const e = easeEnter(since(now, at + CHAMP_REST_MS + i * M.stagger * 2, M.enter));
        if (e <= 0) return;
        ctx.save();
        ctx.globalAlpha *= e;
        const y = base + 44 + i * 40 + (1 - e) * 16;
        text(ctx, `#${r.rank}`, hero.x, y, 'big', 24, C.ink500);
        text(ctx, r.name, hero.x + 72, y, 'name', 26, C.ink300, { max: hero.w - 420 });
        text(ctx, money(r.net), hero.x + hero.w - 160, y, 'big', 26, tone(r.net), { align: 'right' });
        ctx.restore();
      });
      if (more > 0) {
        const e = easeEnter(since(now, at + CHAMP_REST_MS + shown.length * M.stagger * 2, M.enter));
        if (e > 0)
          text(ctx, `+${more} MORE`, hero.x + hero.w - 160, base, 'label', 18, alpha(C.ink500, e), { align: 'right' });
      }
    }
  } else text(ctx, 'The final standings', hero.x, hero.y + 240, 'head', 64, C.paper);
  ctx.restore();
}
