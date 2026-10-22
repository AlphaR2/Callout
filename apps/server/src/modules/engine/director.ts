// The auto-director: decides what goes on air from the room's state, the standings and the clock, as V7's auto-producer
// did in the host's browser (work/v5/ed-auto.js at v7-final: events → detectors → cue rules → guards → output). It now
// runs on the server, so the stage page Egress renders and the host's preview draw the same cues.
//
// What it watches, and what it fires (the cue kinds are in packages/contract/src/live.ts):
//   the doors → title · a bell → bell · the clock → last minute, photo finish · the end of a round → time, result,
//   then a break or the champion · the standings → a new leader (and a cut to them), a comeback, a big bank · the
//   engine → a seat out (the 25% lock) · LiveKit → a seat's video dropped or back · the host's pause → hold.
// The program is the Quad of the heat's faces; the round caller (caller.ts, V7's rhythm) visits one trader or one colour
// card now and then, and a new leader that is news gets a spotlight for 12 s.
// Guards (V7's "traffic"): one alert at a time (4 s apart), a cooldown per kind and seat; the seat out and the photo
// finish always go through. In manual mode it fires nothing on its own: only the host cuts and fires.
//
// The founder's "window" (rule 2 in docs/RULES.md, amended): a trader's own chart, trades and risk may go on the programme
// and the host's console, through the `terminal` cue, which only host and stage sockets receive. It is fired on the
// caller's focus visits and when the host asks. Every other cue is built from the room, the clock and the standings.
import type { Cue, CueKind, DirectorState, Room, StandingsState } from '@earnduel/contract';
import type { PaperEvent } from '@earnduel/paper';
import { tapeLine, type VenueMoment } from '../venues/fold';
import { fail } from '../../core/errors';
import { Caller, FLOOR_CARDS, type CardKind, type CardOut } from './caller';
import { PreShow, type PreOut } from './preshow';
import { clockOf, liveHeat } from './clock';

type Layer = Cue['layer'];
type DataOf<K extends CueKind> = Extract<Cue, { kind: K }>['data'];
/** a seat's terminal, as the actor reads it from the engine (the director adds the name, heat and label) */
export type TerminalOut = Omit<DataOf<'terminal'>, 'name' | 'heat' | 'label'>;
/** the trading floor, as the actor reads it from the engine (the director adds the view, the heat and the label) */
export type FloorOut = Omit<DataOf<'floor'>, 'view' | 'heat' | 'label'>;
type DirectorArgs =
  | { action: 'mode'; mode: 'auto' | 'manual' }
  | { action: 'cut'; seat: string | null }
  | { action: 'pin'; seat: string }
  | { action: 'unpin' }
  | {
      action: 'fire';
      graphic: 'title' | 'standings' | 'result' | 'lowerThird' | 'champion' | 'terminal';
      seat?: string;
      line?: string;
      kind?: NonNullable<DataOf<'lowerThird'>['kind']>;
    }
  | { action: 'clear' }
  | { action: 'layer'; layer: 'bug' | 'scorebug' | 'ticker'; on: boolean }
  | { action: 'hold'; on: boolean }
  | { action: 'cameras'; on: boolean }
  | { action: 'alert'; id: string; do: 'fire' | 'skip' }
  | { action: 'layout'; layout: NonNullable<DirectorState['layout']> | null };

/** V7's rule for what an on-air line may say: a fact, never advice (ed-auto.js PRESCRIBE) */
const PRESCRIBE = /\b(buy now|sell now|go long|go short|copy now|guaranteed|can'?t lose|sure thing|you should)\b/i;
function cleanLine(raw: string): string {
  const v = raw
    .replace(/[<>\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  if (!v) fail(400, 'bad_line', 'say what the lower third reads, in 1–60 characters');
  if (PRESCRIBE.test(v)) fail(400, 'not_allowed', 'a lower third states a fact; it never tells anyone what to trade');
  return v;
}

const HOLD = { title: 8000, bell: 1800, alert: 4000, time: 3000, result: 10000, standings: 8000, l3: 6000 };
const ALERT_GAP = 4000;
const HOST_CUT_HOLD = 30_000;
/** how long a trader's chart stays on air after they open a trade */
const TERMINAL_HOLD = 12_000;
const STANDINGS_EVERY = 120_000;
/** a realised profit this large (or 1% of the start) is a "bank" */
const BANK_USD = 100;

/** what a held alert says in the queue */
function alertLabel(kind: string, data: unknown): string {
  const d = data as Record<string, unknown>;
  const nm = String(d.name ?? '');
  switch (kind) {
    case 'lead':
      return `${nm} takes #1`;
    case 'bank':
      return `${nm} banks $${Math.round(Number(d.realized) || 0)}`;
    case 'out':
      return `${nm} is out`;
    case 'stopped':
      return `${nm}: ${String(d.why)} on ${String(d.sym)}`;
    case 'combo':
      return `${nm}: ${String(d.wins)} wins in a row`;
    case 'comeback':
      return `${nm} climbs to #${String(d.to)}`;
    case 'lastMinute':
      return 'The last minute';
    case 'photoFinish':
      return 'A photo finish';
    case 'hold':
      return d.paused ? 'The show is held' : 'The show resumes';
    case 'video':
      return `${nm}: video ${String(d.state)}`;
    default:
      return kind;
  }
}

export interface DirectorDeps {
  clock: () => number;
  emit: (cue: Cue) => void;
  /** the program cut to a seat (the actor tells that seat "you're on air") */
  onCut?: (seat: string | null) => void;
  /** the director's mode or pin changed (the actor saves it) */
  onState?: (s: DirectorState) => void;
  startBalance: number;
  /** a seat's chart, trades and risk for the programme's window (null: no prices or no account yet) */
  terminal?: (seat: string) => TerminalOut | null;
  /** every open trade, the latest fills and each trader's risk, for the data cards (null: no prices or no trading yet) */
  floor?: () => FloorOut | null;
  /** the market's move over the last two minutes, when it is worth a line (V7 C25); null when it is quiet */
  regime?: () => { sym: string; line: string } | null;
}

export class Director {
  state: DirectorState = { mode: 'auto', onAir: null, pinned: null };
  private room!: Room;
  private onAir = new Map<Layer, Cue>();
  private n = 0;
  private cool = new Map<string, number>();
  private lastAlertAt = -1e15;
  private lastCutAt = -1e15;
  private hostHoldUntil = 0;
  private later: Array<{ at: number; fire: () => void }> = [];
  private waiting: Array<() => void> = [];
  /* per heat */
  private heat: string | null = null;
  private leader: string | null = null;
  private ranks: Array<{ at: number; rank: Map<string, number> }> = [];
  private nets = new Map<string, number>();
  private flags = new Set<string>();
  private lastStandingsAt = 0;
  private board: StandingsState | null = null;
  /* V7's L5 alert queue: alerts the host is holding back, to fire or skip */
  private held: Array<{ id: string; kind: string; label: string; fire: () => void }> = [];
  private alertN = 0;
  /* per seat: winning closes in a row (V7 C11) */
  private wins = new Map<string, number>();

  /* V7's round caller: the Quad home, the colour visits, the news rules (caller.ts) */
  private readonly caller: Caller;
  /* V7's pre-show cue sheet while the doors are open (preshow.ts) */
  private readonly pre: PreShow;
  /* per heat: the best closing trade (V7 C19, the trade of the round) */
  private bestTrade: { seat: string; sym: string; side: 'buy' | 'sell'; realized: number; px: number } | null = null;
  private leadPend: { seat: string; at: number } | null = null;
  private leadSpotAt = -1e15;
  private lastRegimeAt = 0;

  constructor(private readonly d: DirectorDeps) {
    this.pre = new PreShow({ emit: (c) => this.preCue(c) });
    this.caller = new Caller({ clock: d.clock, name: (c) => this.name(c), emit: (c) => this.card(c) });
  }

  /** a pre-show cue goes out; it stays up until the next one (the 4 s gap is covered) */
  private preCue(c: PreOut) {
    this.cue('preshow', 'graphic', c.seat ?? null, c.holdMs + 4_000, {
      q: c.q,
      label: c.label,
      ...(c.view ? { view: c.view } : {}),
      ...(c.table ? { table: c.table } : {}),
      ...(c.seed != null ? { seed: c.seed } : {}),
      ready: c.ready,
      of: c.of,
    });
  }
  /** a colour card goes out (the stage draws it beside the camera it is about) */
  private card(c: CardOut) {
    /* the data cards need the floor's trading; without it (a venue room, no prices yet) the leaderboard airs instead, and
       a race where nobody has moved is not worth airing either */
    if ((FLOOR_CARDS as readonly string[]).includes(c.card)) {
      /* a Paper round never leaves the watch view for these. The trader the card is about is cut to, so their chart
         is the picture under the tape. The old card beside a round profile stays a venue room. */
      if (this.room.play === 'paper') {
        if (c.seat && this.auto && !this.state.pinned) this.cut(c.seat, 'auto');
        return;
      }
      const f = this.d.floor?.();
      const usable =
        !!f &&
        (c.card === 'battle'
          ? f.candles.length > 1 && f.entries.length > 0
          : c.card === 'tape'
            ? f.tape.length > 0
            : c.card === 'longshort'
              ? f.entries.length > 0
              : f.risk.length > 0);
      if (f && usable) {
        this.cue('floor', 'graphic', c.seat, c.holdMs, {
          ...f,
          view: c.card as 'battle' | 'longshort' | 'danger' | 'tape',
          heat: c.heat,
          label: c.label,
        });
        return;
      }
      c = { ...c, card: 'board' };
    } else if (c.card === 'race' && !(c.series ?? []).some((s) => s.pts.some((v) => Math.abs(v) > 0.004))) {
      /* a flat race is the leaderboard. One trader moving is still a race. */
      c = { ...c, card: 'board' };
    }
    /* V7 C23: the caller's line under the card, at most one every two minutes */
    const now = this.d.clock();
    if (
      c.card !== 'focus' &&
      c.card !== 'gap' &&
      this.auto &&
      (this.cool.get('caller') ?? 0) <= now &&
      !this.l3Up(now)
    ) {
      this.cool.set('caller', now + 120_000);
      this.cue('lowerThird', 'l3', c.seat, HOLD.l3, { name: 'The caller', line: c.label, kind: 'caller' });
    }
    /* a focus visit airs the trader's own window when it has prices (V7 Split · screen); else the public card.
       A Paper round already has that screen as the picture, so the visit stays the centred camera on the tape,
       and the cut makes it that trader's chart. */
    if (this.room.play === 'paper' && c.seat && this.auto && !this.state.pinned) this.cut(c.seat, 'auto');
    if (c.card === 'focus' && c.seat && this.room.play !== 'paper' && this.terminalCue(c.seat, c.holdMs)) return;
    this.cue('card', 'graphic', c.seat, c.holdMs, {
      /* a data card without the floor's trading was turned into the leaderboard above */
      card: c.card as Exclude<CardKind, (typeof FLOOR_CARDS)[number]>,
      heat: c.heat,
      label: c.label,
      rows: c.rows,
      ...(c.keep != null ? { keep: c.keep } : {}),
      ...(c.series ? { series: c.series } : {}),
      ...(c.moves ? { moves: c.moves } : {}),
      ...(c.pair ? { pair: c.pair } : {}),
      ...(c.big ? { big: true } : {}),
      ...(c.score ? { score: c.score } : {}),
    });
  }
  /** the founder's window: one trader's terminal beside their camera. False when there is nothing to show yet. */
  private terminalCue(seat: string, holdMs: number | null): boolean {
    const t = this.d.terminal?.(seat);
    if (!t || t.candles.length < 2) return false;
    const heat = this.room.heats.find((h) => h.id === this.heat);
    this.cue('terminal', 'graphic', seat, holdMs, {
      ...t,
      name: this.name(seat),
      heat: this.heat ?? '',
      label: heat?.name ?? '',
    });
    return true;
  }
  /** a card on air gives way (a spotlight on a new leader, the host's own cut) */
  private endCard() {
    const g = this.onAir.get('graphic');
    if (g?.kind !== 'card' && g?.kind !== 'terminal' && g?.kind !== 'preshow' && g?.kind !== 'floor') return;
    this.onAir.delete('graphic');
    this.cue('clear', 'state', null, null, {});
  }
  private otherGraphicUp(now: number) {
    const g = this.onAir.get('graphic');
    return (
      !!g &&
      g.kind !== 'card' &&
      g.kind !== 'terminal' &&
      g.kind !== 'floor' &&
      (g.holdMs == null || g.at + g.holdMs > now)
    );
  }

  /** the saved mode and pin, after a restart */
  restore(s: Partial<DirectorState> | null) {
    if (s?.mode) this.state.mode = s.mode;
    if (s?.pinned !== undefined) this.state.pinned = s.pinned;
    if (s?.layers) this.state.layers = s.layers;
    if (s?.hold !== undefined) this.state.hold = s.hold;
    if (s?.layout !== undefined) this.state.layout = s.layout;
    if (s?.cameras !== undefined) this.state.cameras = s.cameras;
  }
  init(room: Room) {
    this.room = room;
  }

  /** the cues on air now: the last cut, and every graphic, alert and lower third not yet expired */
  live(now = this.d.clock()): Cue[] {
    return [...this.onAir.values()].filter((c) => c.layer === 'program' || c.holdMs == null || c.at + c.holdMs > now);
  }

  /* ---------------- making cues ---------------- */
  private cue<K extends CueKind>(
    kind: K,
    layer: Layer,
    seat: string | null,
    holdMs: number | null,
    data: DataOf<K>,
  ): Cue {
    const c = { id: 'cue_' + ++this.n, kind, layer, at: this.d.clock(), seat, holdMs, data } as Cue;
    if (layer !== 'state') this.onAir.set(layer, c);
    this.d.emit(c);
    return c;
  }
  private get auto() {
    return this.state.mode === 'auto';
  }
  /** an automatic alert, through the guards: one at a time, and a cooldown per kind and seat */
  private alert<K extends CueKind>(kind: K, seat: string | null, data: DataOf<K>, coolMs: number, always = false) {
    if (!this.auto) return;
    const now = this.d.clock();
    const key = kind + ':' + (seat ?? '');
    if ((this.cool.get(key) ?? 0) > now) return;
    this.cool.set(key, now + coolMs);
    /* one alert at a time: a later one waits its turn (at most three wait; the oldest is dropped) */
    const fire = () => {
      this.lastAlertAt = this.d.clock();
      this.cue(kind, 'alert', seat, HOLD.alert, data);
    };
    /* the host is holding alerts: this one waits in the queue to be fired or skipped (at most eight wait) */
    if (this.state.hold) {
      this.held.push({ id: 'al_' + ++this.alertN, kind, label: alertLabel(kind, data), fire });
      if (this.held.length > 8) this.held.shift();
      return this.syncQueue();
    }
    if (always || now - this.lastAlertAt >= ALERT_GAP) return fire();
    this.waiting.push(fire);
    if (this.waiting.length > 3) this.waiting.shift();
  }
  private name(code: string) {
    return this.room.seats.find((s) => s.code === code)?.name ?? code;
  }
  private setState(patch: Partial<DirectorState>, why: 'auto' | 'event' | 'host' = 'auto') {
    const before = this.state;
    this.state = { ...this.state, ...patch };
    if (before.onAir !== this.state.onAir || why === 'host') {
      this.lastCutAt = this.d.clock();
      this.cue('cut', 'program', this.state.onAir, null, { why });
      if (before.onAir !== this.state.onAir) this.d.onCut?.(this.state.onAir);
    }
    /* any change the host's controls or the stage follow: mode, program, pin, layers, the hold, the queue, the layout */
    if (JSON.stringify(before) !== JSON.stringify(this.state)) {
      this.cue('director', 'state', null, null, { ...this.state });
      this.d.onState?.(this.state);
    }
  }
  /** the queue the host sees follows what is held */
  private syncQueue() {
    this.setState({ queue: this.held.map(({ id, kind, label }) => ({ id, kind, label })) });
  }
  private cut(seat: string | null, why: 'auto' | 'event' | 'host') {
    if (why !== 'host' && seat === this.state.onAir) return;
    this.setState({ onAir: seat }, why);
  }

  /* ---------------- inputs ---------------- */
  /** the room changed: its events become cues */
  roomChanged(room: Room, events: ReadonlyArray<readonly [string, Record<string, unknown>]>) {
    this.room = room;
    const now = this.d.clock();
    for (const [type, data] of events) {
      switch (type) {
        case 'room.doors':
          if (this.auto) this.title();
          break;
        case 'room.bell':
        case 'heat.bell': {
          this.pre.reset();
          const heat = liveHeat(room);
          if (!heat) break;
          this.newHeat(heat.id);
          const c = clockOf(room, now);
          if (this.auto)
            this.cue('bell', 'graphic', null, HOLD.bell, {
              heat: heat.id,
              label: heat.name,
              round: c.segment.round ?? 1,
              of: c.segment.of ?? 1,
              endsAt: c.endsAt ?? now,
            });
          if (this.auto && !this.state.pinned) this.cut(null, 'auto');
          break;
        }
        case 'round.hold':
          this.alert('hold', null, { paused: true }, 0, true);
          break;
        case 'round.start':
          if (data.resumed) this.alert('hold', null, { paused: false }, 0, true);
          break;
        case 'round.end': {
          const heat = room.heats.find((h) => h.id === data.heat);
          if (!heat || !this.auto) break;
          this.cue('time', 'graphic', null, HOLD.time, { heat: heat.id, label: heat.name });
          this.later.push({ at: now + HOLD.time, fire: () => this.result(heat.id) });
          if (!this.state.pinned) this.cut(null, 'auto');
          break;
        }
        case 'room.break':
          if (this.auto) {
            const T0 = now + HOLD.time + HOLD.result;
            const extra = this.tradeOfRound(T0);
            this.later.push({
              at: T0 + extra,
              fire: () => {
                const next = this.room.heats.find((h) => h.state === 'doors');
                const go = () => {
                  this.cue('break', 'graphic', null, null, { next: next ? { heat: next.id, label: next.name } : null });
                  if (next) {
                    /* V7 C17: up next, then the table's faces (versus) */
                    this.later.push({
                      at: this.d.clock() + 5_000,
                      fire: () => {
                        if (this.room.state === 'break' && !this.l3Up(this.d.clock()))
                          this.cue('lowerThird', 'l3', null, HOLD.l3, {
                            name: 'Up next',
                            line: `${next.name} · ${next.seats.length} traders`,
                            kind: 'next',
                          });
                      },
                    });
                    this.later.push({
                      at: this.d.clock() + 14_000,
                      fire: () => {
                        if (this.room.state !== 'break' || this.graphicUp(this.d.clock()) !== true) return;
                        this.versus(next.id);
                      },
                    });
                  }
                };
                /* the chairs first, while the call is still open; then who is next */
                if (this.room.play === 'paper') this.queueTalks(false, go);
                else go();
              },
            });
          }
          break;
        case 'room.ended':
          if (this.auto && data.why === 'result') {
            const T0 = now + HOLD.time + HOLD.result;
            const extra = this.tradeOfRound(T0);
            this.later.push({
              at: T0 + extra,
              fire: () => {
                this.champion();
                if (this.room.play !== 'paper') {
                  /* V7 C21: the podium, then the recap */
                  this.later.push({ at: this.d.clock() + 11_000, fire: () => this.podium() });
                  this.later.push({ at: this.d.clock() + 23_000, fire: () => this.recap() });
                  return;
                }
                /* the winner card, then the chairs. The last one stays: the call is still open and people can talk. */
                this.later.push({ at: this.d.clock() + 5_500, fire: () => this.queueTalks(true) });
              },
            });
          }
          break;
        case 'seat.media': {
          if (!['live', 'break'].includes(room.state) || typeof data.seat !== 'string') break;
          const was = data.was as string | null;
          const state = data.state as 'on' | 'left' | 'dropped';
          if (state === 'on' && was !== 'left' && was !== 'dropped') break;
          this.alert('video', data.seat, { name: this.name(data.seat), state }, 5000);
          /* a camera that is gone is not left on program */
          if (state !== 'on' && this.state.onAir === data.seat && this.auto) this.cut(null, 'event');
          break;
        }
        case 'seat.left':
          if (data.live && typeof data.seat === 'string')
            this.alert('out', data.seat, { name: this.name(data.seat), why: 'left' }, 60_000, true);
          break;
      }
    }
  }

  /** the engine's events: a seat locked out, a big bank */
  engine(e: PaperEvent) {
    /* V7 C10: the engine closed a trade on its own (the stop, the take profit or a liquidation) */
    if (e.type === 'stop' || e.type === 'take' || e.type === 'liq')
      this.alert(
        'stopped',
        e.seat,
        { name: this.name(e.seat), sym: e.sym, why: e.type, px: e.px },
        e.type === 'liq' ? 20_000 : 60_000,
        e.type === 'liq',
      );
    if (e.type === 'fill') this.onFill(e.seat, e.fill);
    if (e.type === 'lock') this.alert('out', e.seat, { name: this.name(e.seat), why: 'drawdown' }, 60_000, true);
  }

  /** A partner venue's moments (a venue room has no engine; its signed events say what happened): the same cues as the
   *  engine's (a stop, a take profit or a liquidation; a bank; a combo; the trade alert for the trader on air; a seat out),
   *  and two of its own: a big realised loss and a flip from long to short (or back) on one market. */
  venue(m: VenueMoment) {
    switch (m.kind) {
      case 'fill': {
        const trade = m.action === 'open' || m.action === 'add';
        const side: 'buy' | 'sell' = (m.side === 'long') === trade ? 'buy' : 'sell';
        this.onFill(
          m.seat,
          { sym: m.market, side, qty: m.qty, px: m.price, realized: m.realized },
          tapeLine({ ...m, handle: undefined, seat: undefined }).replace(/^@\S+ (\w)/, (_, c: string) =>
            c.toUpperCase(),
          ),
        );
        const big = Math.max(BANK_USD, this.d.startBalance * 0.01);
        const now = this.d.clock();
        if (m.realized <= -big && this.auto && (this.cool.get('loss:' + m.seat) ?? 0) <= now && !this.l3Up(now)) {
          this.cool.set('loss:' + m.seat, now + 60_000);
          this.cue('lowerThird', 'l3', m.seat, HOLD.l3, {
            name: this.name(m.seat),
            line: `Gives back $${Math.abs(m.realized).toFixed(2)} on ${m.side.toUpperCase()} ${m.market}`,
            kind: 'trade',
          });
        }
        return;
      }
      case 'closed': {
        const why =
          m.trigger === 'stop'
            ? 'stop'
            : m.trigger === 'take_profit'
              ? 'take'
              : m.trigger === 'liquidation'
                ? 'liq'
                : null;
        if (why)
          this.alert(
            'stopped',
            m.seat,
            { name: this.name(m.seat), sym: m.market, why, px: m.exit },
            why === 'liq' ? 20_000 : 60_000,
            why === 'liq',
          );
        return;
      }
      case 'flip': {
        const now = this.d.clock();
        if (!this.auto || (this.cool.get('flip:' + m.seat) ?? 0) > now || this.l3Up(now)) return;
        this.cool.set('flip:' + m.seat, now + 60_000);
        this.cue('lowerThird', 'l3', m.seat, HOLD.l3, {
          name: this.name(m.seat),
          line: `Flips ${m.from.toUpperCase()} → ${m.to.toUpperCase()} on ${m.market}`,
          kind: 'trade',
        });
        return;
      }
      case 'out':
        this.alert('out', m.seat, { name: this.name(m.seat), why: 'drawdown' }, 60_000, true);
        return;
    }
  }

  /** a fill: V7 C11 (three winning closes in a row), C8 (a trade alert for the trader on air, with their numbers) and a
   *  big bank */
  private onFill(
    seat: string,
    f: { sym: string; side: 'buy' | 'sell'; qty: number; px: number; realized: number },
    words?: string,
  ) {
    if (f.realized > 0 && (!this.bestTrade || f.realized > this.bestTrade.realized))
      this.bestTrade = { seat, sym: f.sym, side: f.side, realized: f.realized, px: f.px };
    if (f.realized !== 0) {
      const run = f.realized > 0 ? (this.wins.get(seat) ?? 0) + 1 : 0;
      this.wins.set(seat, run);
      if (run >= 3) {
        this.wins.set(seat, 0);
        this.alert('combo', seat, { name: this.name(seat), wins: run, realized: f.realized }, 90_000);
      }
    }
    if (f.realized >= Math.max(BANK_USD, this.d.startBalance * 0.01))
      this.alert('bank', seat, { name: this.name(seat), realized: f.realized }, 20_000);
    const at = this.d.clock();
    /* a trader opening a trade is cut to, so their chart becomes the picture: once a minute for each trader and once
       every 30 s for the show. A Paper round stays on the watch view (the tape, their chart under it). The old split,
       the chart beside a profile, is a venue room, or a host who asks for that window. It never replaces a title,
       result or champion, and not while the host has pinned the director */
    if (
      this.auto &&
      f.realized === 0 &&
      this.room.state === 'live' &&
      !this.state.pinned &&
      (this.cool.get('chart:' + seat) ?? 0) <= at &&
      (this.cool.get('chart') ?? 0) <= at &&
      !this.otherGraphicUp(at) &&
      this.d.terminal?.(seat)
    ) {
      this.cool.set('chart:' + seat, at + 60_000);
      this.cool.set('chart', at + 30_000);
      this.cut(seat, 'event');
      if (this.room.play !== 'paper') this.terminalCue(seat, TERMINAL_HOLD);
    }
    const now = this.d.clock();
    if (this.auto && this.state.onAir === seat && (this.cool.get('trade:' + seat) ?? 0) <= now && !this.l3Up(now)) {
      this.cool.set('trade:' + seat, now + 45_000);
      const q = Number(f.qty.toPrecision(4));
      this.cue('lowerThird', 'l3', seat, HOLD.l3, {
        name: this.name(seat),
        line: (
          words ??
          `${f.side === 'buy' ? 'BUY' : 'SELL'} ${q} ${f.sym} @ ${Number(f.px.toPrecision(7))}${f.realized ? ' · ' + (f.realized > 0 ? '+$' : '−$') + Math.abs(f.realized).toFixed(2) : ''}`
        ).slice(0, 80),
        kind: 'trade',
      });
    }
  }
  private l3Up(now: number) {
    const l = this.onAir.get('l3');
    return !!l && (l.holdMs == null || l.at + l.holdMs > now);
  }
  /** V7 C13: a trader near the loss limit gets the drawdown on air (60% of the way, then every two minutes) */
  private drawdownWatch(rows: StandingsState['rows'], now: number) {
    if (!this.auto) return;
    for (const r of rows) {
      if (r.out || (this.cool.get('dd:' + r.seat) ?? 0) > now || this.l3Up(now)) continue;
      const t = this.d.terminal?.(r.seat);
      if (!t || t.lockPct <= 0 || t.drawdownPct < t.lockPct * 0.6) continue;
      this.cool.set('dd:' + r.seat, now + 120_000);
      this.cue('lowerThird', 'l3', r.seat, HOLD.l3, {
        name: this.name(r.seat),
        line: `Drawdown ${t.drawdownPct.toFixed(1)}% of the ${t.lockPct}% limit`,
        kind: 'stat',
      });
      return;
    }
  }

  /** the standings, every second while a round runs: leader changes, comebacks, the photo finish */
  standings(s: StandingsState) {
    this.board = s;
    const now = this.d.clock();
    if (!s.heat || s.final || this.room.state !== 'live') return;
    if (s.heat !== this.heat) this.newHeat(s.heat);
    const c = clockOf(this.room, now);
    const rows = s.rows.filter((r) => !r.out);
    const top = rows[0];
    /* a new leader is news (V7 L5): held 2 s, $5 clear and $10 up or down, or $20 clear; a lead change aired under 45 s ago
       is not; none in the first 20 s. A spotlight for 12 s, then back to the faces. */
    this.caller.sample(now, s);
    if (c.startedAt != null) this.drawdownWatch(rows, now);
    /* V7 C25: the market moved: a market lower third, once in five minutes */
    if (c.startedAt != null && this.auto && now - this.lastRegimeAt >= 30_000) {
      this.lastRegimeAt = now;
      const m = (this.cool.get('regime') ?? 0) <= now && !this.l3Up(now) ? this.d.regime?.() : null;
      if (m) {
        this.cool.set('regime', now + 300_000);
        this.cue('lowerThird', 'l3', null, HOLD.l3, { name: `${m.sym}-PERP`, line: m.line, kind: 'market' });
      }
    }
    /* a first leader counts too (there is money in the lead), so a tie at $0 is nobody's lead */
    if (top && top.net !== 0 && top.seat !== this.leader) {
      if (!this.leadPend || this.leadPend.seat !== top.seat) this.leadPend = { seat: top.seat, at: now };
    }
    if (this.leadPend && now - this.leadPend.at >= 2_000) {
      const p = this.leadPend;
      this.leadPend = null;
      const two = rows[1];
      const margin = top && two ? top.net - two.net : 99;
      const news = !!top && top.seat === p.seat && (margin >= 20 || (margin >= 5 && Math.abs(top.net) >= 10));
      const from = this.leader;
      if (top) this.leader = top.seat;
      if (news && top && c.startedAt != null && now - c.startedAt >= 20_000 && now - this.leadSpotAt >= 45_000) {
        this.leadSpotAt = now;
        this.alert('lead', top.seat, { name: this.name(top.seat), net: top.net, from }, 15_000);
        if (this.auto && !this.state.pinned && now >= this.hostHoldUntil) {
          this.endCard();
          this.cut(top.seat, 'event');
          const seat = top.seat;
          this.later.push({
            at: now + 12_000,
            fire: () => {
              if (this.auto && !this.state.pinned && this.state.onAir === seat && this.d.clock() >= this.hostHoldUntil)
                this.cut(null, 'auto');
            },
          });
        }
      }
    }
    /* a comeback: two places or more in the last 30 s (a field of four or more) */
    const rank = new Map(s.rows.map((r) => [r.seat, r.rank]));
    this.ranks.push({ at: now, rank });
    while (this.ranks.length && this.ranks[0]!.at < now - 30_000) this.ranks.shift();
    const then = this.ranks[0]?.rank;
    if (then && s.rows.length >= 4)
      for (const r of s.rows) {
        const was = then.get(r.seat);
        if (was && was - r.rank >= 2 && !r.out)
          this.alert('comeback', r.seat, { name: this.name(r.seat), from: was, to: r.rank }, 60_000);
      }
    /* the last minute; the photo finish (last 30 s, the top two within $10) */
    const left = c.endsAt != null ? c.endsAt - now : null;
    if (left != null && left <= 60_000 && left > 0 && !this.flags.has('lastMinute')) {
      this.flags.add('lastMinute');
      this.alert('lastMinute', null, { heat: s.heat, endsAt: c.endsAt! }, 0, true);
    }
    const [a, b] = rows;
    if (
      left != null &&
      left <= 30_000 &&
      left > 0 &&
      a &&
      b &&
      Math.abs(a.net - b.net) <= 10 &&
      !this.flags.has('photo')
    ) {
      this.flags.add('photo');
      this.alert(
        'photoFinish',
        null,
        {
          seats: [a.seat, b.seat],
          names: [this.name(a.seat), this.name(b.seat)],
          gap: Math.round(Math.abs(a.net - b.net) * 100) / 100,
        },
        0,
        true,
      );
    }
    for (const r of s.rows) this.nets.set(r.seat, r.net);
  }

  /** the heartbeat: what was scheduled, the camera rotation, the board now and then */
  tick(now = this.d.clock()) {
    const due = this.later.filter((x) => x.at <= now);
    this.later = this.later.filter((x) => x.at > now);
    for (const x of due) x.fire();
    if (this.waiting.length && now - this.lastAlertAt >= ALERT_GAP) this.waiting.shift()!();
    /* the doors are open: the pre-show cue sheet runs until the bell */
    if (this.auto && this.room.state === 'doors' && !this.state.pinned) {
      const g = this.onAir.get('graphic');
      const busy = !!g && g.kind !== 'preshow' && (g.holdMs == null || g.at + g.holdMs > now);
      this.pre.tick(now, this.room, now >= this.hostHoldUntil && !busy);
      return;
    }
    if (!this.auto || this.room.state !== 'live') return;
    const heat = liveHeat(this.room);
    if (!heat) return;
    if (this.state.pinned) {
      if (this.state.onAir !== this.state.pinned) this.cut(this.state.pinned, 'auto');
      return;
    }
    /* the round caller: faces, then a visit, then faces (V7's rhythm), unless the host holds the program */
    const c = clockOf(this.room, now);
    this.caller.tick(now, {
      room: this.room,
      heat,
      board: this.board,
      endsAt: c.paused ? null : c.endsAt,
      free: now >= this.hostHoldUntil && !this.otherGraphicUp(now),
      faces: this.state.cameras !== false,
    });
    if (now - this.lastStandingsAt >= STANDINGS_EVERY && this.board?.rows.length && !this.graphicUp(now)) {
      this.lastStandingsAt = now;
      this.fireStandings();
    }
  }

  /** the host's controls */
  command(a: DirectorArgs) {
    const now = this.d.clock();
    const seatIn = (code: string) => {
      if (!this.room.seats.some((s) => s.code === code)) fail(404, 'no_seat', 'no such seat: ' + code);
    };
    switch (a.action) {
      case 'mode':
        return this.setState({ mode: a.mode }, 'auto');
      case 'cut':
        if (a.seat) seatIn(a.seat);
        this.hostHoldUntil = now + HOST_CUT_HOLD;
        this.endCard();
        return this.setState({ onAir: a.seat, pinned: a.seat && a.seat === this.state.pinned ? a.seat : null }, 'host');
      case 'pin':
        seatIn(a.seat);
        this.endCard();
        return this.setState({ pinned: a.seat, onAir: a.seat }, 'host');
      case 'unpin':
        return this.setState({ pinned: null });
      case 'clear':
        for (const l of ['graphic', 'alert', 'l3'] as const) this.onAir.delete(l);
        this.later = [];
        this.waiting = [];
        return void this.cue('clear', 'state', null, null, {});
      case 'layer':
        return this.setState({
          layers: { bug: true, scorebug: true, ticker: true, ...this.state.layers, [a.layer]: a.on },
        });
      case 'cameras':
        return this.setState({ cameras: a.on });
      case 'hold':
        if (!a.on) this.held = [];
        this.setState({ hold: a.on });
        return this.syncQueue();
      case 'alert': {
        const i = this.held.findIndex((x) => x.id === a.id);
        if (i < 0) fail(404, 'no_alert', 'that alert is no longer waiting');
        const [item] = this.held.splice(i, 1);
        if (a.do === 'fire') item!.fire();
        return this.syncQueue();
      }
      case 'layout':
        return this.setState({ layout: a.layout });
      case 'fire':
        switch (a.graphic) {
          case 'title':
            return this.title();
          case 'standings':
            if (!this.board?.heat || !this.board.rows.length) fail(409, 'no_standings', 'there is no board yet');
            return this.fireStandings();
          case 'result': {
            const done = [...this.room.heats].reverse().find((h) => h.rounds[0]?.result);
            if (!done) fail(409, 'no_result', 'no round has finished yet');
            return this.result(done!.id);
          }
          case 'lowerThird': {
            if (!a.seat) fail(400, 'no_seat', 'say whose lower third');
            seatIn(a.seat!);
            const row = this.board?.rows.find((r) => r.seat === a.seat);
            const money = (v: number) => (v >= 0 ? '+$' : '−$') + Math.abs(v).toFixed(2);
            const line = a.line
              ? cleanLine(a.line)
              : row
                ? `${a.seat} · #${row.rank} of ${this.board!.rows.length} · ${money(row.net)}`
                : a.seat!;
            return void this.cue('lowerThird', 'l3', a.seat!, HOLD.l3, {
              name: this.name(a.seat!),
              line,
              ...(a.kind ? { kind: a.kind } : {}),
            });
          }
          case 'terminal': {
            if (!a.seat) fail(400, 'no_seat', 'say whose terminal');
            seatIn(a.seat!);
            if (!this.terminalCue(a.seat!, 20_000))
              fail(409, 'no_terminal', `${this.name(a.seat!)} has no prices or account on air yet`);
            return;
          }
          case 'champion': {
            const final = this.room.heats.find((h) => h.stage === 'final' && h.state === 'done');
            if (!final?.through?.[0]) fail(409, 'no_champion', 'the final has not finished yet');
            return this.champion();
          }
        }
    }
  }

  /* ---------------- the graphics ---------------- */
  private newHeat(heat: string) {
    if (this.heat === heat) return;
    this.heat = heat;
    this.leader = null;
    this.ranks = [];
    this.nets.clear();
    this.flags.clear();
    this.lastStandingsAt = this.d.clock();
    this.leadPend = null;
    this.wins.clear();
    this.bestTrade = null;
    this.caller.reset();
  }
  private graphicUp(now: number) {
    const g = this.onAir.get('graphic');
    return !!g && (g.holdMs == null || g.at + g.holdMs > now);
  }
  private title() {
    const r = this.room;
    const place = [r.place?.venue, r.place?.city].filter(Boolean).join(', ') || null;
    this.cue('title', 'graphic', null, HOLD.title, {
      name: r.name,
      play: r.play,
      size: r.size,
      heats: r.heats.length,
      place,
    });
  }
  private fireStandings() {
    const s = this.board!;
    const heat = this.room.heats.find((h) => h.id === s.heat);
    this.cue('standings', 'graphic', null, HOLD.standings, {
      heat: s.heat!,
      label: heat?.name ?? '',
      rows: s.rows.slice(0, 8),
      ...(s.score ? { score: s.score } : {}),
    });
  }
  private result(heatId: string) {
    const heat = this.room.heats.find((h) => h.id === heatId);
    const res = heat?.rounds.find((r) => r.result)?.result;
    if (!heat || !res) return;
    const through = new Set(heat.through ?? []);
    this.cue('result', 'graphic', null, HOLD.result, {
      heat: heat.id,
      label: heat.name,
      final: heat.stage === 'final',
      rows: res.map((x) => ({
        seat: x.seat,
        name: this.name(x.seat),
        rank: x.rank,
        net: x.net ?? 0,
        through: through.has(x.seat),
        ...(x.openPct != null ? { openPct: x.openPct } : {}),
        ...(x.dq ? { dq: true } : {}),
      })),
    });
  }
  /** V7 C19: the round's best closing trade, aired once before the break or the champion; returns the time it takes */
  private tradeOfRound(at: number): number {
    const b = this.bestTrade;
    this.bestTrade = null;
    if (!b || b.realized <= 0) return 0;
    this.later.push({
      at,
      fire: () =>
        this.cue('moment', 'graphic', b.seat, 8_000, {
          moment: 'trade',
          title: 'Trade of the round',
          kicker: this.name(b.seat),
          lines: [
            { k: 'Closed', v: `${b.side === 'buy' ? 'BUY' : 'SELL'} ${b.sym} at ${Number(b.px.toPrecision(7))}` },
            { k: 'Realised', v: `+$${b.realized.toFixed(2)}`, tone: 'long' },
          ],
        }),
    });
    return 9_000;
  }
  /** a table's faces before its bell: who trades against whom */
  private versus(heatId: string) {
    const h = this.room.heats.find((x) => x.id === heatId);
    if (!h || !h.seats.length) return;
    this.cue('moment', 'graphic', null, 8_000, {
      moment: 'versus',
      title: h.name,
      kicker: `${h.seats.length} traders · top ${h.seats.length <= 1 ? 1 : Math.min(2, h.seats.length - 1)} go through`,
      lines: h.seats.map((c, i) => ({ k: `Seed ${i + 1}`, v: this.name(c) })),
    });
    this.later.push({
      at: this.d.clock() + 8_500,
      fire: () => {
        const next = this.room.heats.find((x) => x.state === 'doors');
        if (this.room.state === 'break')
          this.cue('break', 'graphic', null, null, { next: next ? { heat: next.id, label: next.name } : null });
      },
    });
  }
  /** V7 C21: the podium of the final */
  private podium() {
    const final = this.room.heats.find((h) => h.stage === 'final' && h.state === 'done');
    const res = final?.rounds.find((r) => r.result)?.result;
    if (!final || !res) return;
    this.cue('moment', 'graphic', null, 10_000, {
      moment: 'podium',
      title: 'The podium',
      kicker: this.room.name,
      lines: [...res]
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 3)
        .map((x) => {
          const net = x.net ?? 0;
          /* the colour is the money's: a profit green, a loss red (a winner can finish down) */
          const tone = net > 0.004 ? ('long' as const) : net < -0.004 ? ('short' as const) : null;
          return {
            k: x.dq ? 'Out' : `#${x.rank}`,
            v: `${this.name(x.seat)} · ${net >= 0 ? '+$' : '−$'}${Math.abs(net).toFixed(2)}`,
            ...(tone ? { tone } : {}),
          };
        }),
    });
  }
  /** V7 C21: the recap, round by round, from the room's own results */
  private recap() {
    const lines = this.room.heats
      .filter((h) => h.state === 'done')
      .slice(-8)
      .map((h) => ({ k: h.name, v: (h.through ?? []).map((c) => this.name(c)).join(', ') || '—' }));
    if (!lines.length) return;
    this.cue('moment', 'graphic', null, 10_000, {
      moment: 'recap',
      title: 'The recap',
      kicker: 'Who went through',
      lines,
    });
  }
  private champion() {
    const final = this.room.heats.find((h) => h.stage === 'final' && h.state === 'done');
    const code = final?.through?.[0];
    if (!final || !code) return;
    const net = final.rounds[0]?.result?.find((x) => x.seat === code)?.net ?? 0;
    this.cue('champion', 'graphic', code, null, { name: this.name(code), net });
    this.cut(code, 'event');
  }

  /** After the bell, while the call is still open: one lobby, everyone who played and the host.
   *  `holdLast` leaves it up (the show is over and people can keep talking). Otherwise `then` runs
   *  when the hold is done (a break: who is next). */
  private queueTalks(holdLast: boolean, then?: () => void) {
    const heat = [...this.room.heats].reverse().find((h) => h.state === 'done' && h.seats.length > 0);
    const res = heat?.rounds.find((r) => r.result)?.result;
    if (!heat || !res?.length) {
      then?.();
      return;
    }
    const ranked = [...res].sort((a, b) => a.rank - b.rank);
    const win = ranked[0]!;
    const BUMP = 1_000;
    const TALK = 5_000;
    const hold = holdLast ? null : BUMP + TALK;
    this.cue('talk', 'graphic', win.seat, hold, {
      who: 'winner',
      name: this.name(win.seat),
      net: win.net ?? 0,
      rank: win.rank,
      field: ranked.length,
      fills: win.fills ?? 0,
      ddPct: win.ddPct ?? null,
      bump: true,
      final: heat.stage === 'final',
    });
    this.cut(win.seat, 'event');
    if (hold != null && then) this.later.push({ at: this.d.clock() + hold, fire: then });
  }
}
