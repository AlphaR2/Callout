// Where things go on the 1920×1080 frame: each layout is a set of named zones and camera tiles (V7 stage grid, R248).
// The top band carries the scorebug and the bug; the stage is 64…1856 × 180…900; the bottom band carries the ticker.
import type { LayoutId, Rect } from './types';

export const W = 1920,
  H = 1080;
export const STAGE: Rect = { x: 64, y: 180, w: 1792, h: 720 };
export const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function centred(n: number, w: number, gap: number, y: number, h: number, x0: number, span: number): Rect[] {
  const tot = n * w + (n - 1) * gap,
    s = x0 + (span - tot) / 2;
  return Array.from({ length: n }, (_, i) => R(s + i * (w + gap), y, w, h));
}

export interface Geometry {
  tiles: Rect[];
  zones: Record<string, Rect>;
}

export function geometry(lay: LayoutId, n0: number): Geometry {
  const n = Math.max(1, n0 | 0);
  switch (lay) {
    case 'quad':
      return { tiles: centred(Math.min(4, n), 430, 24, 218, 645, 64, 1792), zones: {} };
    case 'spot':
      return {
        tiles: [R(64, 180, 480, 720), ...centred(Math.min(3, n - 1), 344, 24, 364, 516, 576, 1280)],
        zones: { RB: R(576, 180, 1280, 160) },
      };
    case 'duel':
      return { tiles: [R(64, 180, 480, 720), R(1376, 180, 480, 720)], zones: { MID: R(576, 180, 768, 720) } };
    case 'bell': {
      const xs = [64, 332, 1332, 1600];
      return {
        tiles: xs.slice(0, Math.min(4, n)).map((x) => R(x, 348, 256, 384)),
        zones: { CD: R(600, 180, 720, 720) },
      };
    }
    case 'walk':
      return { tiles: centred(Math.min(4, n), 237, 24, 544, 356, 64, 1792), zones: { TITLE: R(64, 180, 1792, 340) } };
    case 'lineup':
    case 'bracket':
    case 'board':
    case 'time':
    case 'result':
      return { tiles: [], zones: { F: STAGE } };
    case 'champ':
      return { tiles: [], zones: { HERO: R(360, 150, 1200, 830) } };
    /* V7's data layout: a colour card on the left, the camera it is about on the right */
    case 'data':
      return { tiles: [R(1376, 180, 480, 720)], zones: { C: R(64, 180, 1280, 720) } };
    /* V7 Split · screen: the trader's terminal on the left, their camera on the right */
    case 'screen':
      return { tiles: [R(1376, 180, 480, 720)], zones: { C: R(64, 180, 1280, 720) } };
    /* V7 Solo: the round's winner alone, the card on the left and their numbers on the right */
    case 'solo':
      return { tiles: [R(720, 180, 480, 720)], zones: { PL: R(64, 180, 624, 720), PR: R(1232, 180, 624, 720) } };
    /* V7 Caller desk: the break, the top of the board beside the standings */
    case 'desk':
      return {
        tiles: [R(64, 180, 480, 720), R(568, 180, 320, 480), R(912, 180, 320, 480)].slice(0, Math.min(3, n)),
        zones: { CALL: R(568, 684, 664, 216), DESK: R(1256, 180, 600, 720) },
      };
    case 'soon':
      return { tiles: [], zones: { L4: R(0, 0, W, 964) } };
    /* the watch view: the trader's own screen fills the frame; the cameras ride a tape across the top, 16:9 in 290-wide
       cells, best first */
    case 'tape': {
      const k = Math.min(4, n);
      return {
        tiles: centred(k, 290, 10, 24, 104, 318, 1228).map((c) => R(c.x + 8, c.y + 7, 160, 90)),
        zones: {
          TAPE: R(318, 16, 1228, 120),
          CLOCK: R(1580, 24, 300, 100),
          PLOT: R(40, 232, 1730, 600),
          PLATE: R(40, 862, 720, 104),
          BAR: R(0, 990, W, 90),
        },
      };
    }
  }
}

export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
});
