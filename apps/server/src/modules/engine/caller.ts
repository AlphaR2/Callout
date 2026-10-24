// The round caller: V7's rhythm for a live round (ed-stagegrid.js roundCue, R266–R270), the part that uses only the public
// board. The home picture is the Quad of the heat's faces. Between stretches of faces the caller visits one trader or one
// card (the race, the leaderboard, "if the round ended now", hot and cold, the cut-line duel), then goes home again. How
// many visits a round holds, and how long the faces stay, is planned from the time left: about four fifths of the main part
// of the round is data (a visit is two pictures, 5 s each) and a fifth is faces; the last part (the last 30%, at most five
// minutes) has its own, shorter list. No picture stays up longer than 5 s.
//
// Events interrupt the plan, each held and cooled as in V7: the cut line moved (held 5 s, a $5 gap, 30 s into the round,
// not again within 45 s), the last minute (once), a quiet room (nobody's net moved in 40 s: hot and cold), and a trader on
// a run (three rising 20 s stretches: their focus, at most one every two minutes).
//
// The caller itself uses only the standings (realised profit, rank, fills). A focus visit may become the trader's own
// window (the director's `terminal` cue, docs/RULES.md rule 2 as amended); that is the director's call, not the caller's.
import type { Heat, Room, StandingRow, StandingsState } from '@earnduel/contract';

/** The rhythm: the faces are the short return between data visits. A picture stays 5 s, then the next one. A longer hold
 *  reads as a stall. V7's own numbers were 20 s of faces between 12 s cards. */
const PICTURE = 5_000;
const HOME_MIN = PICTURE;
const HOME_LAST = PICTURE;
const CARD = PICTURE;
const DUEL = PICTURE;
/** what a step of the plan takes: a focus is two cards (the trader, then where they stand), a mix is two data cards */
const VISIT: Record<string, number> = {
  focus: 2 * CARD,
  focuscut: 2 * CARD,
  mixA: 2 * CARD,
  mixB: 2 * CARD,
  mixC: 2 * CARD,
  ended: CARD,
  duel: DUEL,
};
/** the data cards the director draws from the floor's trading (desk feed); without it they become the leaderboard */
export const FLOOR_CARDS = ['battle', 'longshort', 'danger', 'tape'] as const;
const MAIN = ['focus', 'mixA', 'focus', 'mixB', 'focus', 'mixC', 'ended'] as const;
const LAST = ['ended', 'duel', 'focuscut'] as const;
const SAMPLE_MS = 2_000;
const HIST_KEEP = 600;
const SERIES_PTS = 90;

export type CardKind =
  'focus' | 'gap' | 'race' | 'board' | 'ended' | 'hot' | 'duel' | 'battle' | 'longshort' | 'danger' | 'tape';
export interface CardOut {
  card: CardKind;
  /** the camera the card is about */
  seat: string | null;
  holdMs: number;
  heat: string;
  label: string;
  rows: StandingRow[];
  keep?: number;
  series?: Array<{ seat: string; name: string; net: number; pts: number[] }>;
  moves?: Array<{ seat: string; name: string; d: number }>;
  pair?: [string, string];
  big?: boolean;
  score?: 'realized' | 'pnl';
}
export interface CallerDeps {
  clock: () => number;
  name: (seat: string) => string;
  emit: (c: CardOut) => void;
}
export interface CallerCtx {
  room: Room;
  heat: Heat;
  board: StandingsState | null;
  /** the round's end (ms), when it is running; null while it is paused or has no end */
  endsAt: number | null;
  /** the caller may air now: auto mode, nothing pinned, no host cut holding, no other graphic up */
  free: boolean;
  /** the camera stretches are on (default): off keeps the program on data cards, one after another */
  faces?: boolean;
}

export interface Plan {
  at: number;
  endW: number;
  lastFrom: number;
  seq: string[];
  homeW: number;
  homeLast: number;
}

/** how many visits a round holds and which: the plan's steps in order, the last of a long list being "if it ended now" */
export function seqFor(n: number): string[] {
  if (n <= 0) return [];
  const out: string[] = [];
  for (let i = 0; out.length < n; i++) out.push(MAIN[i % MAIN.length]!);
  if (n >= 3 && !out.includes('ended')) out[n - 1] = 'ended';
  return out;
}

/** V7's plan: from the time left, how long the last part is, how many visits fit, and how long faces stay between them */
export function planOf(now: number, leftMs: number, roundMs: number): Plan {
  const leftW = Math.max(0, leftMs);
  const totW = Math.max(leftW, roundMs || leftW);
  const lastW = Math.min(300_000, 0.3 * totW);
  const mainW = Math.max(0, leftW - lastW);
  const n = Math.max(0, Math.min(24, Math.floor((0.8 * mainW) / (2 * CARD))));
  const seq = seqFor(n);
  const visitW = seq.reduce((t, x) => t + (VISIT[x] ?? CARD), 0);
  /* leftover time used to stretch the faces. A return home is one picture, the same 5 s as a card. */
  const homeW = n ? Math.min(PICTURE, Math.max(HOME_MIN, (mainW - visitW) / (n + 1))) : mainW;
  return {
    at: now,
    endW: now + leftW,
    lastFrom: now + mainW,
    seq,
    homeW,
    homeLast: Math.min(PICTURE, Math.max(HOME_MIN, Math.min(HOME_LAST, lastW / 4))),
  };
}

export class Caller {
  private heatId = '';
  private plan: Plan | null = null;
  private kind: 'home' | 'cards' | 'duel' = 'home';
  private at = 0;
  private cards: CardKind[] = [];
  private ci = 0;
  private cardAt = 0;
  private sub: string | null = null;
  private idx = -1;
  private focusI = 0;
  private lpAt = 0;
  private big = false;
  private cutSig = '';
  private cutSince = 0;
  private cutFired = 0;
  private l12 = false;
  private runAt = 0;
  private quietAt = 0;
  private histAt = 0;
  private hist = new Map<string, Array<[number, number]>>();
  private log: string[] = [];

  constructor(private readonly d: CallerDeps) {}

  /** why the caller did what it did, newest first (for the director's log and the tests) */
  get why() {
    return this.log;
  }
  private say(s: string) {
    this.log.unshift(s);
    if (this.log.length > 40) this.log.length = 40;
  }

  reset() {
    this.heatId = '';
    this.plan = null;
    this.kind = 'home';
    this.cards = [];
    this.ci = 0;
    this.idx = -1;
    this.lpAt = 0;
    this.big = false;
    this.cutSig = '';
    this.cutSince = 0;
    this.cutFired = 0;
    this.l12 = false;
    this.runAt = 0;
    this.quietAt = 0;
    this.hist.clear();
  }

  /** the board, sampled every 2 s whatever else is on air: the series the race and the run and quiet rules read */
  sample(now: number, board: StandingsState | null) {
    if (!board || now - this.histAt < SAMPLE_MS) return;
    this.histAt = now;
    for (const r of board.rows) {
      const h = this.hist.get(r.seat) ?? [];
      h.push([now, r.net]);
      if (h.length > HIST_KEEP) h.shift();
      this.hist.set(r.seat, h);
    }
  }

  private alive(board: StandingsState): StandingRow[] {
    return board.rows.filter((r) => !r.out);
  }
  /** a trader whose net rose in each of the last three 20 s stretches (V7 L19) */
  private onRun(now: number, a: StandingRow[]) {
    let best: { r: StandingRow; d: number } | null = null;
    for (const r of a) {
      const h = this.hist.get(r.seat) ?? [];
      if (h.length < 31) continue;
      const at = (ms: number) => (h.find((q) => q[0] >= now - ms) ?? h[0]!)[1];
      const s1 = at(60_000),
        s2 = at(40_000),
        s3 = at(20_000),
        s4 = r.net;
      if (s2 - s1 > 5 && s3 - s2 > 5 && s4 - s3 > 5 && (!best || s4 - s1 > best.d)) best = { r, d: s4 - s1 };
    }
    return best;
  }
  /** nobody's net moved in 40 s (V7 L18) */
  private quiet(now: number, a: StandingRow[]) {
    let moved = 0;
    for (const r of a) {
      const h = this.hist.get(r.seat) ?? [];
      const p = h.find((q) => q[0] >= now - 40_000);
      if (p && Math.abs(r.net - p[1]) > 1) moved++;
    }
    return a.length > 1 && !moved && (this.hist.get(a[0]!.seat) ?? []).length > 20;
  }
  /** who moved most over `ms`; someone has to have moved by more than 50 cents */
  private mover(now: number, a: StandingRow[], ms: number) {
    let best: StandingRow | null = null,
      bd = 0.5;
    for (const r of a) {
      const h = this.hist.get(r.seat) ?? [];
      const old = h.find((p) => now - p[0] <= ms) ?? h[0];
      const d = old ? Math.abs(r.net - old[1]) : 0;
      if (d > bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  /* ---- what a card carries ---- */
  private out(card: CardKind, seat: string | null, ctx: CallerCtx, extra: Partial<CardOut> = {}): CardOut {
    const board = ctx.board!;
    const keep = ctx.heat.rounds[0]?.keep;
    return {
      card,
      seat,
      holdMs: card === 'duel' ? DUEL : CARD,
      heat: ctx.heat.id,
      label: ctx.heat.name,
      rows: board.rows.slice(0, 8),
      ...(keep != null ? { keep } : {}),
      ...(this.big ? { big: true } : {}),
      ...(board.score ? { score: board.score } : {}),
      ...extra,
    };
  }
  private series(now: number, ctx: CallerCtx) {
    return ctx
      .board!.rows.filter((r) => !r.out)
      .slice(0, 8)
      .map((r) => ({
        seat: r.seat,
        name: r.name,
        net: r.net,
        pts: (this.hist.get(r.seat) ?? []).slice(-SERIES_PTS).map((p) => Math.round(p[1] * 100) / 100),
      }));
  }
  private moves(now: number, ctx: CallerCtx) {
    return ctx
      .board!.rows.filter((r) => !r.out)
      .slice(0, 8)
      .map((r) => {
        const h = this.hist.get(r.seat) ?? [];
        const old = h.find((p) => now - p[0] <= 120_000) ?? h[0];
        return { seat: r.seat, name: r.name, d: Math.round((r.net - (old ? old[1] : r.net)) * 100) / 100 };
      })
      .sort((x, y) => y.d - x.d);
  }

  /** start a visit: the cards it runs, whose camera, and the first card goes out now */
  private visit(now: number, cards: CardKind[], sub: string | null, ctx: CallerCtx, why: string) {
    this.kind = 'cards';
    this.cards = cards;
    this.ci = 0;
    this.cardAt = now;
    this.at = now;
    this.sub = sub;
    this.say(why);
    this.emitCard(now, ctx);
  }
  private emitCard(now: number, ctx: CallerCtx) {
    const card = this.cards[Math.min(this.ci, this.cards.length - 1)]!;
    const extra: Partial<CardOut> =
      card === 'race' ? { series: this.series(now, ctx) } : card === 'hot' ? { moves: this.moves(now, ctx) } : {};
    this.d.emit(this.out(card, this.sub, ctx, extra));
  }

  /** the heartbeat: once a second while a round runs */
  tick(now: number, ctx: CallerCtx) {
    const { heat, board } = ctx;
    this.sample(now, board);
    if (!board || !board.rows.length || ctx.endsAt == null) return;
    if (heat.id !== this.heatId) {
      this.reset();
      this.heatId = heat.id;
      this.at = now;
      this.say('GO: the first picture is the traders trading');
    }
    const a = this.alive(board);
    if (!a.length) return;
    const left = ctx.endsAt - now;
    const roundMs = (heat.rounds[0]?.min ?? 0) * 60_000;
    const k = heat.rounds[0]?.keep ?? 0;

    /* the plan: made at the bell, made again when the clock moved (a pause, a resume) by more than 12% */
    if (!this.plan) {
      this.plan = planOf(now, left, roundMs);
      this.idx = -1;
      this.say(
        `PLAN: ${Math.round(left / 1000)} s left · ${this.plan.seq.length} visits (${this.plan.seq.join(', ')})`,
      );
    } else if (now - this.plan.at > 15_000 && Math.abs(this.plan.endW - now - left) > Math.max(8_000, 0.12 * left)) {
      this.plan = planOf(now, left, roundMs);
      this.idx = Math.min(this.idx, this.plan.seq.length - 1);
      this.say('PLAN again: the clock moved');
    }
    if (!ctx.free) {
      /* the host is on the program: the faces' time does not run down meanwhile */
      this.at = Math.max(this.at, now - 1_000);
      return;
    }
    const plan = this.plan;
    const lp = now >= plan.lastFrom;
    const homeFor = ctx.faces === false ? 0 : lp ? plan.homeLast : plan.homeW;
    if (lp && !this.lpAt) {
      this.lpAt = now;
      this.idx = -1;
      this.say('the last part: if it ended now, the cut-line duel, the two at the line');
    }

    /* L6 · the cut line moved: held 5 s, a $5 gap, 30 s into the round, not again within 45 s */
    if (k && a.length > k) {
      const sig = a
        .slice(0, k)
        .map((r) => r.seat)
        .sort()
        .join();
      if (sig !== this.cutSig) {
        if (!this.cutSince) this.cutSince = now;
        if (now - this.cutSince >= 5_000) {
          const first = !this.cutSig;
          const wide = Math.abs(a[k - 1]!.net - a[k]!.net) >= 5 && now - plan.at >= 30_000;
          this.cutSig = sig;
          this.cutSince = 0;
          if (!first && !wide) this.say('not news: the cut line moved by less than $5, or in the first 30 s');
          else if (!first && now - this.cutFired > 45_000 && this.kind === 'home') {
            this.cutFired = now;
            this.visit(
              now,
              ['ended'],
              a[k]!.seat,
              ctx,
              `L6 · the cut line moved (held 5 s): ${this.d.name(a[k]!.seat)} is below it`,
            );
            return;
          }
        }
      } else this.cutSince = 0;
    }
    /* L12 · the last minute, once, in a round long enough to have a plan */
    if (!this.l12 && left <= 60_000 && left > 0 && plan.endW - plan.at > 120_000 && k && a.length > k) {
      this.l12 = true;
      this.big = true;
      this.visit(now, ['ended'], a[k]!.seat, ctx, 'L12 · the last minute: the stakes on screen');
      return;
    }

    /* a visit runs its pictures, 5 s each, then home */
    if (this.kind === 'cards') {
      if (now - this.cardAt >= CARD) {
        this.ci++;
        this.cardAt = now;
        if (this.ci >= this.cards.length) {
          this.kind = 'home';
          this.at = now;
          this.big = false;
          this.say('back to faces');
        } else this.emitCard(now, ctx);
      }
      return;
    }
    if (this.kind === 'duel') {
      if (now - this.at >= DUEL) {
        this.kind = 'home';
        this.at = now;
        this.say('back to faces');
      }
      return;
    }

    /* home: L18 the quiet room, L19 a trader on a run, then the plan's next visit */
    const sinceHome = now - this.at;
    if (sinceHome >= HOME_MIN && !lp && this.quiet(now, a) && now - this.quietAt > 90_000 && plan.seq.length) {
      this.quietAt = now;
      return this.visit(now, ['hot'], a[0]!.seat, ctx, 'L18 · the room is quiet (no net moved in 40 s): hot and cold');
    }
    const run = sinceHome >= HOME_MIN && !lp && now - this.runAt > 120_000 ? this.onRun(now, a) : null;
    if (run) {
      this.runAt = now;
      return this.visit(
        now,
        ['focus', 'gap'],
        run.r.seat,
        ctx,
        `L19 · ${run.r.name} is on a run (+$${Math.round(run.d)} in a minute)`,
      );
    }
    if (sinceHome >= homeFor && (lp || plan.seq.length)) {
      const list: readonly string[] = lp ? LAST : plan.seq;
      this.idx = (this.idx + 1) % list.length;
      const step = list[this.idx]!;
      if (step === 'focus' || step === 'focuscut') {
        let r: StandingRow;
        if (step === 'focuscut' && k && a.length > k) r = this.focusI++ % 2 ? a[k]! : a[k - 1]!;
        else r = a[this.focusI++ % a.length]!;
        this.visit(now, ['focus', 'gap'], r.seat, ctx, `L14 · focus: ${r.name} on camera, then where they stand`);
      } else if (step === 'mixA') {
        const r = this.mover(now, a, 120_000) ?? a[0]!;
        this.visit(
          now,
          ['battle', 'race'],
          r.seat,
          ctx,
          `data · every entry on the price, then the P&L race (camera: ${r.name})`,
        );
      } else if (step === 'mixB') {
        this.visit(now, ['longshort', 'tape'], a[0]!.seat, ctx, 'data · who is long and who is short, then the tape');
      } else if (step === 'mixC') {
        this.visit(now, ['danger', 'board'], a[0]!.seat, ctx, 'data · the danger board, then the leaderboard');
      } else if (step === 'ended') {
        if (k && a.length > k)
          this.visit(
            now,
            ['ended'],
            a[k]!.seat,
            ctx,
            `L9 · if it ended now, camera on the first one out (${a[k]!.name})`,
          );
        else this.visit(now, ['board'], a[0]!.seat, ctx, 'L8 · the leaderboard (no cut this round)');
      } else if (step === 'duel') {
        if (k && a.length > k) {
          const A = a[k - 1]!,
            B = a[k]!;
          this.kind = 'duel';
          this.at = now;
          this.sub = B.seat;
          this.say(`L11 · the fight for the last place through: ${A.name} v ${B.name}`);
          this.d.emit(this.out('duel', B.seat, ctx, { pair: [A.seat, B.seat] }));
        } else {
          this.at = now;
        }
      }
    }
  }
}
