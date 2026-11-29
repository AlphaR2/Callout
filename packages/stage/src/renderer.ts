// The program: one 1920×1080 canvas drawn from the input on every frame. What is on air comes from the server's
// director (its cues) when it has spoken, from a host's pin next, and from the stage's own brain last. A change of
// layout morphs the camera tiles to their new places (640 ms) and crossfades the zones; a change of segment runs the
// stinger; alerts and lower thirds hold for as long as their cue says. Every move is computed from its start time.
import type { Cue } from '@earnduel/contract';
import { Brain } from './brain';
import {
  callPlate,
  colourCard,
  deskCard,
  floorCard,
  gapLine,
  momentCard,
  soloCard,
  soloStats,
  terminalCard,
} from './cards';
import { confetti } from './confetti';
import { alertWords, onAirNow, type OnAir } from './cues';
import * as D from './draw';
import { geometry, lerpRect, W } from './geometry';
import {
  afterBell,
  onScreenFrame,
  studio,
  playerCam,
  rulesBar,
  screenZone,
  sourceTag,
  countOver,
  countingDown,
  hostBeside,
  tapeBug,
  tapeCell,
  tapeClock,
  tapeLive,
  timeOver,
  watchShade,
} from './tape';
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
  /** the log: every layout change with its reason (newest last) */
  log(): DirectorLogLine[];
}

const LONG_AGO = -1e15;
/** V7's L3 kinds, as the small line above the name */
const L3_KICKER: Record<string, string> = {
  trader: 'Callout · Trader',
  trade: 'Trade alert',
  stat: 'Risk',
  market: 'Market',
  proof: 'On the record',
  caller: 'The caller',
  next: 'Up next',
};
const first = (n: string) => n.split(/\s+/)[0] ?? n;

/** the seats of the heat on now (or about to be), else everyone */
function heatSeats(input: StageInput): string[] {
  const h = input.room.heats.find((x) => x.state === 'live') ?? input.room.heats.find((x) => x.state === 'doors');
  const codes = h?.seats.length ? h.seats : input.seats.map((s) => s.code);
  return codes.filter((c) => input.seats.some((s) => s.code === c));
}

/** seat codes best first (realised, or a venue's P&L: the standings' rank), the unranked after in seat order */
function byRank(input: StageInput, codes: string[]): string[] {
  const rank = (c: string) => input.seats.find((s) => s.code === c)?.rank ?? 999;
  return [...codes].sort((a, b) => rank(a) - rank(b));
}

/** a Paper show stays on the watch view: the visit is drawn over the tape, chart behind it when the screen is up */
function stayOnTape(input: StageInput, seats: string[], reason: string): Decision | null {
  if (input.room.play !== 'paper') return null;
  const codes = (seats.length ? seats : input.seats.map((s) => s.code)).filter((c) =>
    input.seats.some((s) => s.code === c),
  );
  return { layout: 'tape', seats: byRank(input, codes).slice(0, 4), reason };
}

/** the layouts of the bell's moments, which keep the watch view's furniture around them in a Paper room */
const AFTER = new Set<LayoutId>(['time', 'board', 'result', 'champ']);

/** the cameras on the tape after a round: the heat on now, else the last one played, best first */
function tapeSeats(input: StageInput): string[] {
  const h =
    input.room.heats.find((x) => x.state === 'live') ??
    input.room.heats.findLast((x) => x.state === 'done' && x.seats.length > 0);
  const codes = (h?.seats ?? input.seats.map((s) => s.code)).filter((c) => input.seats.some((s) => s.code === c));
  return byRank(input, codes).slice(0, 4);
}

/** a seat's profile picture, when the page has loaded it */
/** a seat's Edge, as an optional field of a board row (only when it counts) */
const edgeOf = (input: StageInput, code: string) => {
  const e = input.seats.find((s) => s.code === code)?.edge;
  return e != null ? { edge: e } : {};
};
const faceOf = (input: StageInput, code: string) => input.seats.find((s) => s.code === code)?.face ?? null;

/** the show's winner: the champion cue when it is on air, else whoever is first on the board */
function championOf(input: StageInput, g: Cue | null): { seat: string | null; name: string; net: number } | null {
  if (g?.kind === 'champion') return { seat: g.seat ?? null, name: g.data.name, net: g.data.net };
  const s = input.seats.find((x) => x.rank === 1);
  return s ? { seat: s.code, name: s.name, net: s.net } : null;
}

/** everyone else who played the last heat (the final), best first */
function restOf(input: StageInput, winner: string | null) {
  const last = input.room.heats.findLast((h) => h.seats.length > 0);
  const field = last ? new Set(last.seats) : null;
  return input.seats
    .filter((s) => s.rank != null && s.code !== winner && (!field || field.has(s.code)))
    .sort((x, y) => x.rank! - y.rank!)
    .map((s) => ({ rank: s.rank!, name: s.name, net: s.net }));
}

/** what the server's director has on air, as a layout; null when the director has not spoken */
function fromServer(input: StageInput, on: OnAir): Decision | null {
  if (!input.cues.length && !input.director) return null;
  const seats = heatSeats(input);
  const g = on.graphic;
  /* the last five seconds before a Paper round: the giant count stays on the watch view, over the opening title */
  const preLeft =
    input.clock?.segment.kind === 'pre' && input.clock.endsAt != null ? input.clock.endsAt - input.now : null;
  if (
    input.room.play === 'paper' &&
    preLeft != null &&
    preLeft > 0 &&
    preLeft <= 5_000 &&
    (!g || g.kind === 'title' || g.kind === 'preshow')
  )
    return { layout: 'tape', seats: byRank(input, seats).slice(0, 4), reason: 'the bell: the count on the tape' };
  if (g)
    switch (g.kind) {
      case 'title':
        return { layout: 'walk', seats: seats.slice(0, 4), reason: 'the director: the opening title' };
      case 'bell': {
        const reason = `the bell on the tape, ${g.data.label}`;
        return (
          stayOnTape(input, seats, reason) ?? {
            layout: 'bell',
            seats: seats.slice(0, 4),
            reason: `the director: the bell for ${g.data.label}`,
          }
        );
      }
      case 'time': {
        const reason = `time, ${g.data.label} is over, on the tape`;
        return stayOnTape(input, seats, reason) ?? { layout: 'time', seats: [], reason };
      }
      case 'standings': {
        const reason = `the director: the standings of ${g.data.label}`;
        return stayOnTape(input, seats, reason) ?? { layout: 'board', seats: [], reason };
      }
      case 'result': {
        const reason = `the director: the result of ${g.data.label}`;
        return stayOnTape(input, seats, reason) ?? { layout: 'result', seats: [], reason };
      }
      case 'break': {
        const reason = g.data.next ? `the director: the break, ${g.data.next.label} next` : 'the director: the break';
        /* a Paper break keeps the tape up: who is next sits on it, the way the after-show does */
        if (input.room.play === 'paper') return { layout: 'tape', seats: byRank(input, seats).slice(0, 4), reason };
        return { layout: 'bracket', seats: [], reason };
      }
      case 'talk': {
        const reason = `after the bell: the lobby, ${g.data.name} won`;
        return { layout: 'tape', seats: byRank(input, seats).slice(0, 4), reason };
      }
      case 'champion': {
        const reason = `the director: the champion, ${g.data.name}`;
        return stayOnTape(input, seats, reason) ?? { layout: 'champ', seats: g.seat ? [g.seat] : [], reason };
      }
      /* V7's pre-show cue sheet: each cue is a layout of the room's own facts */
      case 'preshow': {
        const t = g.data.table?.seats.filter((c) => input.seats.some((s) => s.code === c)) ?? [];
        const why = `V7 ${g.data.q} · ${g.data.label}`;
        switch (g.data.q) {
          case 'Q1':
            return { layout: 'soon', seats: [], reason: why };
          case 'Q2':
            return { layout: 'lineup', seats: [], reason: why };
          case 'Q3':
          case 'Q4':
            return { layout: 'bracket', seats: [], reason: why };
          case 'Q5':
            return g.data.view === 'bracket'
              ? { layout: 'bracket', seats: [], reason: why }
              : { layout: 'quad', seats: t.slice(0, 4), reason: why };
          case 'Q6':
            return { layout: 'quad', seats: t.slice(0, 4), reason: why };
          case 'Q7':
            return { layout: 'screen', seats: g.seat ? [g.seat] : [], reason: why };
        }
        break;
      }
      /* V7 L4 moments: a full card of facts */
      case 'moment':
        return { layout: 'result', seats: [], reason: `V7 L4 · ${g.data.title}` };
      /* the trading floor's data cards. A Paper round keeps them over the chart. A venue room still puts the camera beside the card */
      case 'floor': {
        const hero = g.seat ?? seats[0] ?? null;
        const reason = `data · ${g.data.view === 'battle' ? 'every entry on the price' : g.data.view === 'longshort' ? 'long or short' : g.data.view === 'danger' ? 'the danger board' : 'the tape'}`;
        return (
          stayOnTape(input, seats, reason) ?? {
            layout: 'data',
            seats: hero ? [hero] : [],
            reason,
          }
        );
      }
      /* a venue room still opens the founder's window. A Paper round keeps that trader's chart on the watch view */
      case 'terminal': {
        const reason = `${g.data.name}’s chart on the tape`;
        return (
          stayOnTape(input, seats, reason) ?? {
            layout: 'screen',
            seats: g.seat ? [g.seat] : [],
            reason: `V7 Split · screen: ${g.data.name}’s terminal beside their camera`,
          }
        );
      }
      /* the round caller's colour visit (V7): a card with the camera it is about, or the spotlight, or the cut-line duel */
      case 'card': {
        const hero = g.seat ?? seats[0] ?? null;
        const who = input.seats.find((s) => s.code === hero);
        const named = who ? first(who.name) : (hero ?? '');
        if (g.data.card === 'duel' && g.data.pair) {
          const reason = 'the cut line, on the tape';
          return (
            stayOnTape(input, seats, reason) ?? {
              layout: 'duel',
              seats: [...g.data.pair],
              reason: 'L11 · the caller: the cut-line duel',
            }
          );
        }
        if (g.data.card === 'focus' || g.data.card === 'gap') {
          const reason = `the caller: ${named}’s camera${g.data.card === 'gap' ? ', where they stand' : ''}`;
          return (
            stayOnTape(input, seats, reason) ?? {
              layout: 'spot',
              seats: hero ? [hero, ...seats.filter((c) => c !== hero)].slice(0, 4) : seats.slice(0, 4),
              reason,
            }
          );
        }
        const WHAT = {
          race: 'the P&L race',
          board: 'the leaderboard',
          ended: 'if the round ended now',
          hot: 'hot and cold',
        } as const;
        const reason = `the caller: ${WHAT[g.data.card as keyof typeof WHAT] ?? g.data.card}, camera on ${named}`;
        return (
          stayOnTape(input, seats, reason) ?? {
            layout: 'data',
            seats: hero ? [hero] : [],
            reason,
          }
        );
      }
      default:
        break;
    }
  const kind = input.clock?.segment.kind;
  if (input.room.state === 'draft') return { layout: 'soon', seats: [], reason: 'before the doors: starting soon' };
  if (input.room.state === 'ended' || kind === 'result') {
    const win = input.seats.find((s) => s.rank === 1);
    return { layout: 'champ', seats: win ? [win.code] : [], reason: 'the result' };
  }
  if (kind === 'round') {
    /* the watch view: the screen of the trader on program (the server follows the director's cut), every camera on the
       tape in rank order */
    if (input.screen && seats.includes(input.screen.seat))
      return {
        layout: 'tape',
        seats: byRank(input, seats).slice(0, 4),
        reason: `the director: ${first(input.screen.name)}’s screen, every camera on the tape`,
      };
    const cut = on.cut?.seat;
    if (cut && seats.includes(cut)) {
      const s = input.seats.find((x) => x.code === cut);
      return {
        layout: 'spot',
        seats: [cut, ...seats.filter((c) => c !== cut)].slice(0, 4),
        reason: `the director cut to ${s ? first(s.name) : cut}`,
      };
    }
    return {
      layout: 'quad',
      seats: seats.slice(0, 4),
      reason: 'the director: the wide stage, every camera in the heat',
    };
  }
  if (kind === 'break') {
    const top = input.seats
      .filter((s) => s.rank != null)
      .sort((a, b) => a.rank! - b.rank!)
      .slice(0, 3)
      .map((s) => s.code);
    return top.length
      ? { layout: 'desk', seats: top, reason: 'the break: the desk, the top of the board' }
      : { layout: 'bracket', seats: [], reason: 'the break: the path to the final' };
  }
  return {
    layout: input.seats.length > 4 ? 'lineup' : 'walk',
    seats: input.seats.length > 4 ? [] : seats.slice(0, 4),
    reason: 'the doors are open: the field',
  };
}

/** a visit drawn over the tape: the race, one player's camera, the standings, or the winner. The chart stays behind it. */
function visitOf(g: Cue | null): boolean {
  if (!g) return false;
  if (g.kind === 'card') return g.data.card !== 'duel';
  return (
    g.kind === 'standings' ||
    g.kind === 'result' ||
    g.kind === 'champion' ||
    g.kind === 'talk' ||
    g.kind === 'break' ||
    g.kind === 'floor'
  );
}

function paintVisit(ctx: D.Ctx, input: StageInput, g: Cue, a: number, at: number) {
  const card = g.kind === 'card' ? g.data.card : null;
  const spotlight = card === 'focus' || card === 'gap';
  /* a Paper floor cue is not a picture. The tape and that trader's chart are already the frame. */
  if (g.kind === 'floor' && input.room.play === 'paper') return;
  if (!visitOf(g) || a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  watchShade(ctx, spotlight);
  if (g.kind === 'card' && spotlight) {
    const seat = input.seats.find((s) => s.code === g.seat);
    if (seat) playerCam(ctx, seat, card === 'gap' ? gapLine(g.data, seat.code) : null, input.now);
  } else if (g.kind === 'card') colourCard(ctx, { x: 360, y: 200, w: 1200, h: 620 }, g.data, 1);
  else if (g.kind === 'floor') floorCard(ctx, { x: 360, y: 200, w: 1200, h: 620 }, g.data, input.now, 1);
  else if (g.kind === 'standings') {
    D.board(
      ctx,
      g.data.rows.map((r) => ({
        rank: r.rank,
        name: r.name,
        face: faceOf(input, r.seat),
        ...edgeOf(input, r.seat),
        net: r.net,
        open: r.open,
        ...(r.pct != null ? { pct: r.pct } : {}),
        out: r.out,
        locked: r.locked,
        ...(r.held ? { held: true } : {}),
        ...(r.openPct != null ? { openPct: r.openPct } : {}),
        ...(r.dq ? { dq: true } : {}),
        ...(r.prev != null && r.movedAt != null ? { prev: r.prev, movedAt: r.movedAt } : {}),
      })),
      input.clock?.segment.kind === 'round'
        ? 'THE LEADERBOARD · LIVE'
        : `THE LEADERBOARD · ${g.data.label.toUpperCase()}`,
      1,
      false,
      input.now,
      g.data.score ?? input.score ?? 'realized',
      !!input.edge,
    );
  } else if (g.kind === 'result') {
    D.board(
      ctx,
      g.data.rows.map((r) => ({
        rank: r.rank,
        name: r.name,
        face: faceOf(input, r.seat),
        ...edgeOf(input, r.seat),
        net: r.net,
        open: input.seats.find((s) => s.code === r.seat)?.open,
        through: r.through,
        ...(r.openPct != null ? { openPct: r.openPct } : {}),
        ...(r.dq ? { dq: true } : {}),
      })),
      g.data.final ? 'THE LEADERBOARD · FINAL' : `${g.data.label.toUpperCase()} · RESULT`,
      1,
      true,
      undefined,
      'realized',
      !!input.edge,
    );
  } else if (g.kind === 'talk') {
    afterBell(ctx, input, g, input.now);
  } else if (g.kind === 'break') {
    studio(ctx);
    const next = g.data.next;
    const heat = next ? input.room.heats.find((h) => h.id === next.heat) : undefined;
    if (heat && heat.seats.length && heat.state !== 'done') D.upNext(ctx, input, heat, 1);
  } else if (g.kind === 'champion') {
    const win = championOf(input, g);
    const seat = win?.seat ? input.seats.find((s) => s.code === win.seat) : undefined;
    D.champion(ctx, win, 1, at, input.now, input.room.state === 'ended', win ? restOf(input, win.seat) : [], {
      face: win?.seat ? faceOf(input, win.seat) : null,
      fills: seat ? seat.fills : null,
      field: input.room.size > 1 ? input.room.size : 0,
      score: input.score ?? 'realized',
      ...(input.edge ? { edge: true } : {}),
      open: seat ? seat.open : null,
    });
  }
  ctx.restore();
}

export function createStage(ctx: D.Ctx, opts: { brain?: Brain } = {}): Stage {
  const brain = opts.brain ?? new Brain();
  let cur: Decision | null = null;
  let prev: Decision | null = null;
  let prevGraphic: Cue | null = null;
  let curGraphic: Cue | null = null;
  let layAt = LONG_AGO;
  let visitAt = LONG_AGO;
  let segKey = '';
  let segAt = LONG_AGO;
  let from = new Map<string, Rect>();
  let last = new Map<string, Rect>();
  /* the ON SCREEN frame glides along the tape to the next trader on */
  let air: { seat: string; from: Rect | null; at: number; drawn: Rect | null } | null = null;
  const lines: DirectorLogLine[] = [];

  function zone(layout: LayoutId, g: Cue | null, input: StageInput, a: number, at: number) {
    if (a <= 0) return;
    switch (layout) {
      case 'soon':
        D.soon(ctx, input, a);
        break;
      case 'walk': {
        const r = geometry('walk', input.seats.length).zones.TITLE!;
        const t = g?.kind === 'title' ? g.data : null;
        const plan = D.planOf(input);
        const title =
          input.clock?.segment.kind === 'pre' || !input.clock
            ? (plan.rounds[0]?.title ?? 'The field')
            : input.clock.segment.label;
        const meta = t
          ? `${t.size === 1 ? 'SOLO' : t.size + ' TRADERS'} · ${t.heats} ROUND${t.heats === 1 ? '' : 'S'}${t.place ? ' · ' + t.place.toUpperCase() : ''}`
          : `${input.room.size === 1 ? 'SOLO' : input.room.size + ' TRADERS'} · ${input.room.drum.roundMin} MIN ROUNDS`;
        D.plate(ctx, r, `Callout · ${t?.name ?? input.room.name}`, title, meta, a);
        break;
      }
      case 'lineup':
        D.lineup(ctx, input, a);
        break;
      case 'bracket': {
        /* the break with the next table drawn: who plays it; else the path to the final */
        const next = g?.kind === 'break' ? (g.data.next ?? null) : (input.clock?.next ?? null);
        const heat = next
          ? input.room.heats.find((h) => ('heat' in next && h.id === next.heat) || h.title === next.label)
          : undefined;
        if (heat && heat.seats.length && heat.state !== 'done') D.upNext(ctx, input, heat, a);
        else D.bracket(ctx, input, a, next?.label ?? null);
        break;
      }
      case 'board': {
        const rows =
          g?.kind === 'standings'
            ? g.data.rows.map((r) => ({
                rank: r.rank,
                name: r.name,
                face: faceOf(input, r.seat),
                ...edgeOf(input, r.seat),
                ...edgeOf(input, r.seat),
                ...edgeOf(input, r.seat),
                net: r.net,
                open: r.open,
                ...(r.pct != null ? { pct: r.pct } : {}),
                out: r.out,
                locked: r.locked,
                ...(r.held ? { held: true } : {}),
                ...(r.openPct != null ? { openPct: r.openPct } : {}),
                ...(r.dq ? { dq: true } : {}),
                ...(r.prev != null && r.movedAt != null ? { prev: r.prev, movedAt: r.movedAt } : {}),
              }))
            : input.seats
                .filter((s) => s.rank != null)
                .sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99))
                .map((s) => ({
                  rank: s.rank!,
                  name: s.name,
                  face: s.face ?? null,
                  ...(s.edge != null ? { edge: s.edge } : {}),
                  net: s.net,
                  open: s.open,
                  ...(s.pct != null ? { pct: s.pct } : {}),
                  out: s.out,
                  locked: s.locked,
                  ...(s.held ? { held: true } : {}),
                  ...(s.openPct != null ? { openPct: s.openPct } : {}),
                  ...(s.dq ? { dq: true } : {}),
                  ...(s.prev != null && s.movedAt != null ? { prev: s.prev, movedAt: s.movedAt } : {}),
                }));
        D.board(
          ctx,
          rows,
          g?.kind === 'standings'
            ? `STANDINGS · ${g.data.label.toUpperCase()}`
            : input.clock?.segment.kind === 'break'
              ? 'THE BREAK · STANDINGS'
              : 'STANDINGS',
          a,
          false,
          input.now,
          (g?.kind === 'standings' ? g.data.score : undefined) ?? input.score ?? 'realized',
          !!input.edge,
        );
        break;
      }
      case 'result':
        if (g?.kind === 'moment') momentCard(ctx, geometry('result', 0).zones.F!, g.data, a);
        if (g?.kind === 'result')
          D.board(
            ctx,
            g.data.rows.map((r) => ({
              rank: r.rank,
              name: r.name,
              face: faceOf(input, r.seat),
              ...edgeOf(input, r.seat),
              ...edgeOf(input, r.seat),
              net: r.net,
              open: input.seats.find((s) => s.code === r.seat)?.open,
              through: r.through,
              ...(r.openPct != null ? { openPct: r.openPct } : {}),
              ...(r.dq ? { dq: true } : {}),
            })),
            g.data.final ? 'THE LEADERBOARD · FINAL' : `${g.data.label.toUpperCase()} · RESULT`,
            a,
            true,
            undefined,
            'realized',
            !!input.edge,
          );
        break;
      case 'time':
        D.timeCard(ctx, g?.kind === 'time' ? g.data.label : 'The round', a);
        break;
      case 'bell':
        D.bell(
          ctx,
          input,
          a,
          g?.kind === 'bell' ? g.data.label : (input.clock?.segment.label ?? null),
          g?.kind === 'bell' ? null : (input.clock?.endsAt ?? null),
        );
        break;
      case 'champ': {
        const win = championOf(input, g);
        const seat = win?.seat ? input.seats.find((s) => s.code === win.seat) : undefined;
        const field = input.room.size;
        D.champion(ctx, win, a, at, input.now, input.room.state === 'ended', win ? restOf(input, win.seat) : [], {
          face: win?.seat ? faceOf(input, win.seat) : null,
          fills: seat ? seat.fills : null,
          field: field > 1 ? field : 0,
          score: input.score ?? 'realized',
          ...(input.edge ? { edge: true } : {}),
          open: seat ? seat.open : null,
        });
        break;
      }
      case 'spot': {
        const r = geometry('spot', 4).zones.RB!;
        const hero = input.seats.find((s) => s.code === cur?.seats[0]);
        ctx.save();
        ctx.globalAlpha *= a;
        D.fillRR(ctx, r, 18, alpha(C.ink900, 0.9), C.ink700);
        D.text(
          ctx,
          hero?.rank === 1 ? 'ON PROGRAM · THE LEADER' : hero?.rank ? `ON PROGRAM · RANK ${hero.rank}` : 'ON PROGRAM',
          r.x + 32,
          r.y + 50,
          'label',
          18,
          C.volt,
          { max: r.w - 64 },
        );
        const gap = g?.kind === 'card' && g.data.card === 'gap' ? gapLine(g.data, hero?.code ?? null) : null;
        if (gap) D.text(ctx, gap, r.x + 32, r.y + 150, 'label', 18, C.signal, { max: r.w - 64 });
        if (hero) {
          D.text(ctx, hero.name, r.x + 32, r.y + 118, 'head', 44, C.paper, { max: r.w - 400 });
          D.text(
            ctx,
            D.money(hero.net),
            r.x + r.w - 32,
            r.y + 118,
            'big',
            48,
            hero.net > 0 ? C.long : hero.net < 0 ? C.short : C.paper,
            { align: 'right' },
          );
        }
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
      case 'data':
        if (g?.kind === 'card') colourCard(ctx, geometry('data', 1).zones.C!, g.data, a);
        if (g?.kind === 'floor') floorCard(ctx, geometry('data', 1).zones.C!, g.data, input.now, a);
        break;
      case 'screen':
        if (g?.kind === 'terminal') terminalCard(ctx, geometry('screen', 1).zones.C!, g.data, a);
        if (g?.kind === 'preshow') {
          const seat = input.seats.find((s) => s.code === cur?.seats[0]);
          const z = geometry('screen', 1).zones.C!;
          callPlate(
            ctx,
            z,
            `${g.data.q} · TABLE ${g.data.table?.id ?? ''}`,
            seat ? `${seat.name}${g.data.seed ? ` · seed ${g.data.seed}` : ''}` : g.data.label,
            a,
          );
        }
        break;
      case 'solo': {
        const z = geometry('solo', 1).zones;
        const s = input.seats.find((x) => x.code === cur?.seats[0]);
        soloCard(ctx, z.PL!, s, a);
        soloStats(ctx, z.PR!, s, a, input.score);
        break;
      }
      case 'desk': {
        const z = geometry('desk', 3).zones;
        const rows = input.seats
          .filter((s) => s.rank != null)
          .sort((x, y) => x.rank! - y.rank!)
          .map((s) => ({ name: s.name, rank: s.rank, net: s.net, open: s.open, fills: s.fills, out: s.out }));
        deskCard(ctx, z.DESK!, rows, `STANDINGS · ${(input.clock?.segment.label ?? 'THE BREAK').toUpperCase()}`, a);
        const next = input.clock?.next?.label;
        callPlate(ctx, z.CALL!, 'AT THE DESK', next ? `${next} is next` : 'The break', a);
        break;
      }
      case 'tape':
        screenZone(ctx, input, a, !visitOf(g) && !countingDown(input, g) && g?.kind !== 'time');
        break;
      case 'quad':
        break;
    }
  }

  return {
    log: () => lines.slice(),
    render(input) {
      const now = input.now;
      const on = onAirNow(input.cues, now);
      const d = fromServer(input, on) ?? brain.decide(input);
      /* a layout the host forced from the director's controls (V7's layout take), else a pin; a graphic on air wins */
      const forced = input.director?.layout ?? null;
      const pinned =
        forced && !on.graphic
          ? brain.decide({ ...input, cues: [], pin: { layout: forced, seat: input.director?.onAir ?? null } })
          : input.pin && !on.graphic
            ? brain.decide({ ...input, cues: [] })
            : null;
      const pick = pinned ?? d;
      const graphic = pinned ? null : on.graphic;
      const changed =
        !cur || cur.layout !== pick.layout || cur.seats.join() !== pick.seats.join() || graphic?.id !== curGraphic?.id;
      if (changed) {
        prev = cur;
        prevGraphic = curGraphic;
        from = new Map(last);
        if (cur && curGraphic?.id !== graphic?.id) visitAt = now;
        layAt = cur ? now : LONG_AGO;
        cur = pick;
        curGraphic = graphic;
        if (
          !lines.length ||
          lines[lines.length - 1]!.layout !== pick.layout ||
          lines[lines.length - 1]!.reason !== pick.reason
        )
          lines.push({ at: now, layout: pick.layout, reason: pick.reason });
        if (lines.length > 200) lines.shift();
      } else cur = { ...cur!, reason: pick.reason };
      const key = input.clock ? `${input.clock.segment.kind}:${input.clock.segment.heat ?? ''}` : input.room.state;
      if (key !== segKey) {
        if (segKey) segAt = now;
        segKey = key;
      }

      D.background(ctx);

      /* the zones: the old one leaves, the new one enters */
      const outA = prev ? 1 - easeExit(since(now, layAt, M.exit)) : 0;
      /* the chart stays while a visit comes up over the tape; other layouts still crossfade */
      const bothTape = cur.layout === 'tape' && prev?.layout === 'tape';
      const inA = bothTape ? 1 : easeEnter(since(now, layAt + (prev ? M.exit * 0.5 : 0), M.enter));
      if (prev && outA > 0 && !bothTape && (prev.layout !== cur.layout || prevGraphic?.id !== curGraphic?.id))
        zone(prev.layout, prevGraphic, input, outA, layAt);
      zone(cur.layout, curGraphic, input, inA, layAt);

      /* the camera tiles: each seat morphs from where it was */
      const bumping = curGraphic?.kind === 'talk' && curGraphic.data.bump && now - curGraphic.at < 1_200;
      const focusCode = bumping ? null : curGraphic?.kind === 'talk' ? curGraphic.seat : (input.screen?.seat ?? null);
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
        const a = start ? 1 : easeEnter(since(now, layAt + i * M.stagger, M.enter));
        if (cur!.layout === 'tape' && r.h < 140) {
          ctx.save();
          ctx.globalAlpha *= a;
          tapeCell(ctx, seat, r, input);
          ctx.restore();
        }
        D.tile(ctx, seat, r, { big: r.w > 400, a, now: input.now });
        if (cur!.layout === 'tape' && r.h < 140 && focusCode === seat.code) tapeLive(ctx, r);
      });
      last = drawn;
      const tape = cur.layout === 'tape';
      const visiting = tape && visitOf(curGraphic);
      const onScreen = tape && focusCode ? drawn.get(focusCode) : undefined;
      if (onScreen) {
        if (air?.seat !== focusCode) air = { seat: focusCode!, from: air?.drawn ?? null, at: now, drawn: null };
        const r = air.from ? lerpRect(air.from, onScreen, easeEnter(since(now, air.at, M.enter))) : onScreen;
        air.drawn = r;
        onScreenFrame(ctx, r);
        if (!visiting && input.screen) sourceTag(ctx, input.screen, r.x - 8);
      } else if (tape && input.screen && !visiting) sourceTag(ctx, input.screen, 318);
      else air = null;
      if (tape && curGraphic && input.room.play === 'paper' && (input.screen || visitOf(curGraphic)))
        paintVisit(ctx, input, curGraphic, easeEnter(since(now, visitAt, M.enter)), visitAt);
      if (tape && curGraphic?.kind === 'time') timeOver(ctx, curGraphic.data.label);
      if (tape && countingDown(input, curGraphic)) countOver(ctx, input);
      const furnished = tape || (input.room.play === 'paper' && AFTER.has(cur.layout));
      if (furnished && !tape) {
        const codes = tapeSeats(input);
        const cells = geometry('tape', codes.length).tiles;
        codes.forEach((code, i) => {
          const seat = input.seats.find((s) => s.code === code);
          if (!seat || !cells[i]) return;
          tapeCell(ctx, seat, cells[i], input);
          D.tile(ctx, seat, cells[i], { big: false, a: 1, now: input.now });
          if (input.screen?.seat === seat.code) tapeLive(ctx, cells[i]);
        });
      }

      /* the persistent graphics: a lower third takes the bottom band from the ticker while it is up */
      const layers = input.director?.layers;
      /* the GO moment is clean: no scorebug, lower third or ticker over it */
      if (furnished) {
        /* the watch view's own furniture: the bug top left, the LED clock top right, the rules along the foot */
        if (layers?.bug !== false) tapeBug(ctx, input);
        if (curGraphic?.kind !== 'talk') hostBeside(ctx, input);
        if (layers?.scorebug !== false) tapeClock(ctx, input);
        if (on.l3)
          D.lowerThird(
            ctx,
            {
              kicker: L3_KICKER[on.l3.data.kind ?? ''] ?? 'Callout',
              name: on.l3.data.name,
              line: on.l3.data.line,
              net: null,
            },
            on.l3.at,
            now,
          );
        else if (layers?.ticker !== false) rulesBar(ctx, input);
      } else if (cur.layout !== 'soon' && cur.layout !== 'bell') {
        if (layers?.scorebug !== false)
          D.scorebug(
            ctx,
            input,
            input.clock?.segment.label ?? (input.room.state === 'doors' ? 'DOORS OPEN' : 'BEFORE THE SHOW'),
          );
        if (on.l3)
          D.lowerThird(
            ctx,
            {
              kicker: L3_KICKER[on.l3.data.kind ?? ''] ?? 'Callout',
              name: on.l3.data.name,
              line: on.l3.data.line,
              net: null,
            },
            on.l3.at,
            now,
          );
        else if (
          layers?.ticker !== false &&
          (input.clock?.segment.kind === 'round' || input.clock?.segment.kind === 'break')
        )
          D.ticker(ctx, input);
      }
      if (!furnished && layers?.bug !== false) D.bug(ctx, input);
      if (on.alert) {
        const w = alertWords(on.alert);
        if (w) D.alert(ctx, { ...w, at: on.alert.at, holdMs: on.alert.holdMs ?? 4_000 }, now, furnished ? 216 : 40);
      }
      /* the champion comes on: five seconds of confetti over the whole picture */
      const burst = curGraphic?.kind === 'champion' ? visitAt : layAt;
      if (
        (cur.layout === 'champ' || curGraphic?.kind === 'champion') &&
        burst !== LONG_AGO &&
        championOf(input, curGraphic)
      )
        confetti(ctx, burst, now);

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
