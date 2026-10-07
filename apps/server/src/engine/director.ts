// The auto-director: decides what goes on air from the room's state, the standings and the clock, as V7's auto-producer
// did in the host's browser (work/v5/ed-auto.js at v7-final: events → detectors → cue rules → guards → output). It now
// runs on the server, so the stage page Egress renders and the host's preview draw the same cues.
//
// What it watches, and what it fires (the cue kinds are in packages/contract/src/live.ts):
//   the doors → title · a bell → bell · the clock → last minute, photo finish · the end of a round → time, result,
//   then a break or the champion · the standings → a new leader (and a cut to them), a comeback, a big bank · the
//   engine → a seat out (the 15% lock) · LiveKit → a seat's video dropped or back · the host's pause → hold.
// It cuts the program between the heat's cameras (a new leader first; otherwise every 20 s), never for less than 8 s.
// Guards (V7's "traffic"): one alert at a time (4 s apart), a cooldown per kind and seat; the seat out and the photo
// finish always go through. In manual mode it fires nothing on its own: only the host cuts and fires.
//
// What it never does: put a player's positions, orders or account on air. Every cue is built from the room, the clock
// and the standings, which everyone may see.
import type { Cue, CueKind, DirectorState, Room, StandingsState } from '@earnduel/contract';
import type { PaperEvent } from '@earnduel/paper';
import { fail } from '../lib/errors';
import { clockOf, liveHeat } from './clock';

type Layer = Cue['layer'];
type DataOf<K extends CueKind> = Extract<Cue, { kind: K }>['data'];
type DirectorArgs =
  | { action: 'mode'; mode: 'auto' | 'manual' }
  | { action: 'cut'; seat: string | null }
  | { action: 'pin'; seat: string }
  | { action: 'unpin' }
  | { action: 'fire'; graphic: 'title' | 'standings' | 'result' | 'lowerThird'; seat?: string }
  | { action: 'clear' };

const HOLD = { title: 8000, bell: 5000, alert: 4000, time: 3000, result: 10000, standings: 8000, l3: 6000 };
const ALERT_GAP = 4000;
const ROTATE_MS = 20_000;
const MIN_ON_AIR = 8000;
const HOST_CUT_HOLD = 30_000;
const STANDINGS_EVERY = 120_000;
/** a realised profit this large (or 1% of the start) is a "bank" */
const BANK_USD = 100;

export interface DirectorDeps {
  clock: () => number;
  emit: (cue: Cue) => void;
  /** the program cut to a seat (the actor tells that seat "you're on air") */
  onCut?: (seat: string | null) => void;
  /** the director's mode or pin changed (the actor saves it) */
  onState?: (s: DirectorState) => void;
  startBalance: number;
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
  private rotate = 0;
  private board: StandingsState | null = null;

  constructor(private readonly d: DirectorDeps) {}

  /** the saved mode and pin, after a restart */
  restore(s: Partial<DirectorState> | null) {
    if (s?.mode) this.state.mode = s.mode;
    if (s?.pinned !== undefined) this.state.pinned = s.pinned;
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
    if (before.mode !== this.state.mode || before.pinned !== this.state.pinned || before.onAir !== this.state.onAir) {
      this.cue('director', 'state', null, null, { ...this.state });
      this.d.onState?.(this.state);
    }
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
          if (this.auto)
            this.later.push({
              at: now + HOLD.time + HOLD.result,
              fire: () => {
                const next = this.room.heats.find((h) => h.state === 'doors');
                this.cue('break', 'graphic', null, null, { next: next ? { heat: next.id, label: next.name } : null });
              },
            });
          break;
        case 'room.ended':
          if (this.auto && data.why === 'result')
            this.later.push({ at: now + HOLD.time + HOLD.result, fire: () => this.champion() });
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
    if (e.type === 'lock') this.alert('out', e.seat, { name: this.name(e.seat), why: 'drawdown' }, 60_000, true);
    if (e.type === 'fill' && e.fill.realized >= Math.max(BANK_USD, this.d.startBalance * 0.01))
      this.alert('bank', e.seat, { name: this.name(e.seat), realized: e.fill.realized }, 20_000);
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
    /* a new leader (once the round has run 20 s and there is money in it) */
    if (top && top.net !== 0 && top.seat !== this.leader && c.startedAt != null && now - c.startedAt >= 20_000) {
      const from = this.leader;
      this.leader = top.seat;
      if (from !== null || rows.length > 1) {
        this.alert('lead', top.seat, { name: this.name(top.seat), net: top.net, from }, 15_000);
        if (this.auto && !this.state.pinned && now - this.lastCutAt >= MIN_ON_AIR && now >= this.hostHoldUntil)
          this.cut(top.seat, 'event');
      }
    } else if (top && this.leader === null && top.net !== 0) this.leader = top.seat;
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
    if (!this.auto || this.room.state !== 'live') return;
    const heat = liveHeat(this.room);
    if (!heat) return;
    if (this.state.pinned) {
      if (this.state.onAir !== this.state.pinned) this.cut(this.state.pinned, 'auto');
      return;
    }
    if (now < this.hostHoldUntil || now - this.lastCutAt < ROTATE_MS) return;
    const cams = heat.seats.filter((code) => {
      const s = this.room.seats.find((x) => x.code === code);
      return s && s.state !== 'left' && s.state !== 'out' && s.media?.state !== 'left' && s.media?.state !== 'dropped';
    });
    if (cams.length) this.cut(cams[this.rotate++ % cams.length]!, 'auto');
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
        return this.setState({ onAir: a.seat, pinned: a.seat && a.seat === this.state.pinned ? a.seat : null }, 'host');
      case 'pin':
        seatIn(a.seat);
        return this.setState({ pinned: a.seat, onAir: a.seat }, 'host');
      case 'unpin':
        return this.setState({ pinned: null });
      case 'clear':
        for (const l of ['graphic', 'alert', 'l3'] as const) this.onAir.delete(l);
        this.later = [];
        this.waiting = [];
        return void this.cue('clear', 'state', null, null, {});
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
            const line = row ? `${a.seat} · #${row.rank} of ${this.board!.rows.length} · ${money(row.net)}` : a.seat!;
            return void this.cue('lowerThird', 'l3', a.seat!, HOLD.l3, { name: this.name(a.seat!), line });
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
      })),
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
}
