// The program: one 1920×1080 canvas drawn from the input on every frame. The brain picks the layout; a change of layout
// morphs the camera tiles to their new places (640 ms) and crossfades the zones; a change of segment runs the stinger;
// director alerts drop in and leave. Every move is computed from its start time, so any frame can be drawn again.
import { Brain } from './brain';
import * as D from './draw';
import { geometry, lerpRect, W } from './geometry';
import { easeEnter, easeExit, easeStandard, since } from './motion';
import { alpha, C, M } from './tokens';
import type { Decision, LayoutId, Rect, StageInput } from './types';

export interface DirectorLogLine {
  at: number;
  layout: LayoutId;
  reason: string;
}
export interface Stage {
  /** draw one frame; returns what is on air and why */
  render(input: StageInput): Decision;
  /** the director's log: every layout change with its reason (newest last) */
  log(): DirectorLogLine[];
}

const LONG_AGO = -1e15;

export function createStage(ctx: D.Ctx, opts: { brain?: Brain } = {}): Stage {
  const brain = opts.brain ?? new Brain();
  let cur: Decision | null = null;
  let prev: Decision | null = null;
  let layAt = LONG_AGO;
  let segKey = '';
  let segAt = LONG_AGO;
  let from = new Map<string, Rect>();
  let last = new Map<string, Rect>();
  const lines: DirectorLogLine[] = [];
  const seenAlerts = new Map<string, { title: string; text: string; tone: string; at: number }>();

  function zone(layout: LayoutId, input: StageInput, a: number, at: number) {
    if (a <= 0) return;
    switch (layout) {
      case 'soon':
        D.soon(ctx, input, a);
        break;
      case 'walk': {
        const g = geometry('walk', input.seats.length);
        const r = g.zones.TITLE!;
        const first = input.clock?.segment.label;
        D.plate(
          ctx,
          r,
          `EarnDuel · ${input.room.name}`,
          first && input.clock?.segment.kind !== 'idle' ? first : 'The field',
          `${input.room.size === 1 ? 'SOLO' : input.room.size + ' TRADERS'} · ${input.room.drum.roundMin} MIN ROUNDS`,
          a,
        );
        break;
      }
      case 'lineup':
        D.lineup(ctx, input, a);
        break;
      case 'bracket':
        D.bracket(ctx, input, a);
        break;
      case 'board':
        D.board(ctx, input, a, input.clock?.segment.kind === 'break' ? 'THE BREAK · STANDINGS' : 'STANDINGS');
        break;
      case 'bell':
        D.bell(ctx, input, a);
        break;
      case 'champ':
        D.champion(ctx, input, a, at);
        break;
      case 'spot': {
        const r = geometry('spot', 4).zones.RB!;
        ctx.save();
        ctx.globalAlpha *= a;
        D.fillRR(ctx, r, 18, alpha(C.ink900, 0.9), C.ink700);
        D.text(ctx, 'SPOTLIGHT', r.x + 32, r.y + 54, 'label', 20, C.volt);
        D.text(ctx, cur?.reason ?? '', r.x + 32, r.y + 108, 'name', 32, C.paper, { max: r.w - 64 });
        ctx.restore();
        break;
      }
      case 'duel': {
        const r = geometry('duel', 2).zones.MID!;
        const [A, B] = (cur?.seats ?? []).map((c) => input.seats.find((s) => s.code === c));
        ctx.save();
        ctx.globalAlpha *= a;
        D.text(ctx, 'THE CUT LINE', r.x + r.w / 2, r.y + 120, 'label', 24, C.amber, { align: 'center' });
        D.text(ctx, 'VS', r.x + r.w / 2, r.y + 380, 'display', 180, C.paper, { align: 'center' });
        if (A && B)
          D.text(
            ctx,
            `${D.money(Math.abs(A.net - B.net)).replace(/^[+−]/, '')} apart`,
            r.x + r.w / 2,
            r.y + 480,
            'big',
            44,
            C.signal,
            { align: 'center' },
          );
        ctx.restore();
        break;
      }
      case 'quad':
        break;
    }
  }

  return {
    log: () => lines.slice(),
    render(input) {
      const now = input.now;
      const d = brain.decide(input);
      const changed = !cur || cur.layout !== d.layout || cur.seats.join() !== d.seats.join();
      if (changed) {
        prev = cur;
        from = new Map(last);
        layAt = cur ? now : LONG_AGO;
        cur = d;
        lines.push({ at: now, layout: d.layout, reason: d.reason });
        if (lines.length > 200) lines.shift();
      } else cur = { ...cur!, reason: d.reason };
      const key = input.clock ? `${input.clock.segment.kind}:${input.clock.segment.round ?? ''}` : input.room.state;
      if (key !== segKey) {
        if (segKey) segAt = now;
        segKey = key;
      }
      for (const c of input.cues)
        if (c.kind === 'alert' && !seenAlerts.has(c.id))
          seenAlerts.set(c.id, {
            title: String(c.data.title ?? 'The show'),
            text: String(c.data.text ?? ''),
            tone: String(c.data.tone ?? 'signal'),
            at: c.at,
          });

      D.background(ctx);

      /* the zones: the old one leaves, the new one enters */
      const outA = prev ? 1 - easeExit(since(now, layAt, M.exit)) : 0;
      const inA = easeEnter(since(now, layAt + (prev ? M.exit * 0.5 : 0), M.enter));
      if (prev && outA > 0 && prev.layout !== cur.layout) zone(prev.layout, input, outA, layAt);
      zone(cur.layout, input, inA, layAt);

      /* the camera tiles: each seat morphs from where it was */
      const g = geometry(cur.layout, cur.seats.length);
      const t = easeStandard(since(now, layAt, M.reorder));
      const drawn = new Map<string, Rect>();
      cur.seats.forEach((code, i) => {
        const target = g.tiles[i];
        const seat = input.seats.find((s) => s.code === code);
        if (!target || !seat) return;
        const start = from.get(code);
        const r = start ? lerpRect(start, target, t) : target;
        drawn.set(code, r);
        D.tile(ctx, seat, r, { big: r.w > 400, a: start ? 1 : easeEnter(since(now, layAt + i * M.stagger, M.enter)) });
      });
      last = drawn;

      /* the persistent graphics */
      if (cur.layout !== 'soon') {
        D.scorebug(
          ctx,
          input,
          input.clock?.segment.label ?? (input.room.state === 'doors' ? 'DOORS OPEN' : 'BEFORE THE SHOW'),
        );
        if (input.clock?.segment.kind === 'round' || input.clock?.segment.kind === 'break') D.ticker(ctx, input);
      }
      D.bug(ctx, input);
      if (cur.layout === 'spot') {
        const hero = input.seats.find((s) => s.code === cur!.seats[0]);
        if (hero) D.lowerThird(ctx, hero, layAt, now);
      }
      for (const a of seenAlerts.values()) D.alert(ctx, a, now);

      /* the stinger: a volt sweep across a change of segment */
      const st = since(now, segAt, M.sting);
      if (st > 0 && st < 1) {
        const x = -W + st * 2 * W;
        ctx.save();
        ctx.fillStyle = C.volt;
        ctx.globalAlpha = 0.9 * Math.sin(st * Math.PI);
        ctx.fillRect(x, 0, W * 0.6, 1080);
        ctx.restore();
      }
      return cur;
    },
  };
}
