// The pre-show cue sheet (V7 R259–R262, ed-stagegrid.js `CUES`): while the doors are open the programme is a run of
// numbered cues, in order, each held for its time, never starting within 4 s of the last one:
//   Q1 Starting soon · Q2 Lineup · Q3 Bracket, how it works · Q4 Full bracket · then for each table of four:
//   Q5 the table's lineup · Q6 the table's Quad · Q7 each ready player (their card beside their camera) · Q5 the
//   bracket with the table lit · and round again, with the colour cues first. Q8 (they have met) needs the ledger of earlier
//   rooms, which a room does not have yet, so it is skipped and said so in the log; Q9, the bell, is the bell cue itself.
// Tables of four are snake-seeded, so every table has a top and a bottom seed. Everything a cue says is the room's:
// seats, names, tables, who is ready.
import type { Room } from '@earnduel/contract';

export type PreQ = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Q5' | 'Q6' | 'Q7';
export interface PreOut {
  q: PreQ;
  label: string;
  holdMs: number;
  /** which view of the table: its lineup, or the bracket with it lit */
  view?: 'lineup' | 'bracket';
  table?: { id: string; seats: string[] };
  /** Q7: the seat shown, with its seed */
  seat?: string;
  seed?: number;
  ready: number;
  of: number;
}
export interface PreDeps {
  emit(c: PreOut): void;
}

const DEF: Record<PreQ, { name: string; hold: number }> = {
  Q1: { name: 'Starting soon', hold: 20_000 },
  Q2: { name: 'Lineup', hold: 12_000 },
  Q3: { name: 'Bracket · how it works', hold: 10_000 },
  Q4: { name: 'Full bracket', hold: 12_000 },
  Q5: { name: 'Table lineup', hold: 8_000 },
  Q6: { name: 'Quad of the table', hold: 15_000 },
  Q7: { name: 'The player', hold: 8_000 },
};
const GAP = 4_000;

/** tables of four, snake-seeded: seed 1 to A, 2 to B, 3 to B, 4 to A … */
export function tablesOf(codes: string[]): Array<{ id: string; seats: string[] }> {
  const k = Math.max(1, Math.ceil(codes.length / 4));
  const T = Array.from({ length: k }, (_, i) => ({ id: String.fromCharCode(65 + i), seats: [] as string[] }));
  codes.forEach((c, i) => {
    const lap = Math.floor(i / k),
      j = i % k;
    T[lap % 2 ? k - 1 - j : j]!.seats.push(c);
  });
  return T;
}

export class PreShow {
  private steps: Array<() => PreOut | null> = [];
  private i = 0;
  private nextAt = 0;
  private started = false;
  /** what happened, newest first: for the host's log */
  readonly log: Array<{ q: PreQ | 'Q8'; at: number; text: string; skipped?: boolean }> = [];

  constructor(private readonly d: PreDeps) {}

  reset() {
    this.started = false;
    this.steps = [];
    this.i = 0;
    this.nextAt = 0;
  }

  private build(room: Room) {
    const out = (q: PreQ, extra: Partial<PreOut> = {}): PreOut => {
      const seats = room.seats.filter((s) => s.state !== 'empty');
      return {
        q,
        label: DEF[q].name,
        holdMs: DEF[q].hold,
        ready: seats.filter((s) => ['ready', 'live'].includes(s.state)).length,
        of: Math.max(seats.length, 1),
        ...extra,
      };
    };
    const codes = () => room.seats.filter((s) => s.state !== 'empty').map((s) => s.code);
    const steps: Array<() => PreOut | null> = [() => out('Q1'), () => out('Q2')];
    const n = () => tablesOf(codes()).length;
    steps.push(
      () => (n() > 1 ? out('Q3') : null),
      () => (codes().length >= 2 ? out('Q4') : null),
    );
    const tabs = tablesOf(codes());
    tabs.forEach((_, ti) => {
      const T = () => tablesOf(codes())[ti];
      const ready = (t: { seats: string[] }) =>
        t.seats.filter((c) => ['ready', 'live'].includes(room.seats.find((s) => s.code === c)?.state ?? ''));
      steps.push(
        () => {
          const t = T();
          return t && t.seats.length ? out('Q5', { view: 'lineup', table: t, label: `Table ${t.id} lineup` }) : null;
        },
        () => {
          const t = T();
          if (!t || ready(t).length < 2) {
            if (t) this.skip('Q6', `Table ${t.id}: fewer than two ready, no quad yet`);
            return null;
          }
          return out('Q6', { table: t, label: `Quad · Table ${t.id}` });
        },
      );
      for (let s = 0; s < 4; s++)
        steps.push(() => {
          const t = T();
          const code = t?.seats[s];
          if (!t || !code) return null;
          if (!ready(t).includes(code)) return null;
          const nm = room.seats.find((x) => x.code === code)?.name ?? code;
          const seed = codes().indexOf(code) + 1;
          return out('Q7', { table: t, seat: code, seed, label: `${nm} · seed ${seed}, Table ${t.id}` });
        });
      steps.push(() => {
        const t = T();
        return t && n() > 1
          ? out('Q5', { view: 'bracket', table: t, label: `Bracket · Table ${t.id} lit`, holdMs: 10_000 })
          : null;
      });
    });
    this.steps = steps;
    this.i = 0;
  }
  private skip(q: PreQ | 'Q8', text: string) {
    this.log.unshift({ q, at: Date.now(), text, skipped: true });
    if (this.log.length > 60) this.log.length = 60;
  }

  /** the doors are open and nothing else is on the programme: run the sheet. `free` is false while the host holds. */
  tick(now: number, room: Room, free: boolean) {
    if (!free) return;
    if (!this.started) {
      this.started = true;
      this.build(room);
      this.nextAt = now;
      this.skip('Q8', 'they have met: needs earlier rooms on the ledger, which this room does not have');
    }
    if (now < this.nextAt) return;
    for (let guard = 0; guard < this.steps.length + 1; guard++) {
      if (this.i >= this.steps.length) {
        /* round again, colour cues first (the sheet repeats until the bell) */
        this.build(room);
        this.i = 2;
      }
      const c = this.steps[this.i++]!();
      if (!c) continue;
      this.nextAt = now + c.holdMs + GAP;
      this.log.unshift({ q: c.q, at: now, text: c.label });
      if (this.log.length > 60) this.log.length = 60;
      this.d.emit(c);
      return;
    }
  }
}
