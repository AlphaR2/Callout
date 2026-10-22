// The stage's own brain (V7 R250): one layout per moment, with its reason, for when the server's director has not
// spoken (no cues yet, or a page without the live socket), so the program is never empty. The server's cues lead
// (renderer.ts); a host's pin comes next; this brain last.
// News rules carried from V7: a new leader is news only after holding 2 s and being $5 clear and $10 up or down, or
// $20 clear; at most one lead spotlight every 45 s, for 12 s. In the last part of a round a close cut line is a duel.
import type { Decision, LayoutId, StageInput, StageSeat } from './types';

const ranked = (s: StageSeat[]) => s.filter((x) => x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
const alive = (s: StageSeat[]) => ranked(s).filter((x) => !x.out);
const first = (name: string) => name.split(/\s+/)[0] ?? name;

export class Brain {
  private leader: string | null = null;
  private leadPend: { seat: string; at: number } | null = null;
  private leadSpotAt = -1e12;
  private spot: { seat: string; until: number } | null = null;
  private quad: { ids: string[]; at: number } = { ids: [], at: -1e12 };

  decide(input: StageInput): Decision {
    const { now, clock, room, seats } = input;
    const seatOrder = (ids: string[]) =>
      ids.sort((a, b) => seats.findIndex((s) => s.code === a) - seats.findIndex((s) => s.code === b));

    if (input.pin) return this.withSeats(input.pin.layout, input, input.pin.seat ?? null, 'pinned by the host');

    const kind =
      clock?.segment.kind ??
      (room.state === 'live' ? 'round' : room.state === 'break' ? 'break' : room.state === 'ended' ? 'result' : 'idle');
    if (room.state === 'ended' || kind === 'result')
      return this.withSeats('champ', input, null, 'the result: the winner');

    /* the bell: the last 5 s before a round, and the GO. A Paper show keeps the watch view and draws the digits over the chart */
    const left = clock?.endsAt ? clock.endsAt - now : null;
    const paper = input.room.play === 'paper';
    if (kind === 'pre' && left != null && left <= 5_000)
      return this.withSeats(
        paper ? 'tape' : 'bell',
        input,
        null,
        paper ? 'the bell: the count on the tape' : 'the bell: the count to the first trade',
      );
    if (kind === 'round' && clock?.startedAt && now - clock.startedAt < (paper ? 1_800 : 2_400))
      return this.withSeats(
        paper ? 'tape' : 'bell',
        input,
        null,
        paper ? 'the bell: trade, on the tape' : 'the bell: trade',
      );

    if (room.state === 'draft') return this.withSeats('soon', input, null, 'before the doors: starting soon');
    if (kind === 'idle')
      return this.withSeats(
        seats.length > 4 ? 'lineup' : 'walk',
        input,
        null,
        'the doors are open: the field walks in',
      );
    if (kind === 'pre') {
      const flip = Math.floor(now / 15_000) % 2 === 1 && room.size > 2;
      return this.withSeats(
        flip ? 'bracket' : seats.length > 4 ? 'lineup' : 'walk',
        input,
        null,
        flip ? 'the pre-show: the path to the final' : 'the pre-show: who is in',
      );
    }
    if (kind === 'break') {
      const flip = Math.floor(now / 15_000) % 2 === 1 && room.size > 2;
      return this.withSeats(
        flip ? 'bracket' : 'board',
        input,
        null,
        flip ? 'the break: who goes on' : 'the break: the standings',
      );
    }

    /* a live round with the screen of the trader on program: the watch view */
    if (input.screen && seats.some((s) => s.code === input.screen!.seat))
      return this.withSeats('tape', input, null, `the round is live: ${first(input.screen.name)}’s screen`);
    const a = alive(seats);
    const top = a[0] ?? null;
    if (top && top.code !== this.leader) {
      if (this.leader && (!this.leadPend || this.leadPend.seat !== top.code))
        this.leadPend = { seat: top.code, at: now };
      if (!this.leader) this.leader = top.code;
    }
    if (this.leadPend && now - this.leadPend.at >= 2_000) {
      const p = this.leadPend;
      this.leadPend = null;
      const two = a[1];
      const margin = top && two ? top.net - two.net : 99;
      const news = top && top.code === p.seat && (margin >= 20 || (margin >= 5 && Math.abs(top.net) >= 10));
      if (top) this.leader = top.code;
      if (news && now - this.leadSpotAt >= 45_000) {
        this.leadSpotAt = now;
        this.spot = { seat: top!.code, until: now + 12_000 };
      }
    }
    if (this.spot && now < this.spot.until) {
      const s = seats.find((x) => x.code === this.spot!.seat);
      return this.withSeats(
        'spot',
        input,
        this.spot.seat,
        `a new leader: ${s ? first(s.name) : this.spot.seat} for 12 s, then back`,
      );
    }
    /* the cut-line fight in the last part of a round */
    const heat = room.heats.find((h) => h.state === 'live');
    const keep = heat ? heat.keep : keepOf(room.size, a.length);
    const roundMs = room.drum.roundMin * 60_000;
    if (left != null && keep > 0 && a.length > keep && a.length >= 3 && left <= Math.min(5 * 60_000, roundMs * 0.3)) {
      const A = a[keep - 1]!,
        B = a[keep]!;
      const gap = Math.abs(A.net - B.net);
      if (gap <= Math.max(150, Math.abs(A.net) * 0.25))
        return {
          layout: 'duel',
          seats: [A.code, B.code],
          reason: `the cut-line fight: ${first(A.name)} vs ${first(B.name)}, $${gap.toFixed(0)} apart`,
        };
    }
    /* every trader on camera: the top four, re-picked at most every 10 s so tiles never chase every tick */
    if (seats.length > 4) {
      if (
        !this.quad.ids.length ||
        now - this.quad.at > 10_000 ||
        this.quad.ids.some((id) => !seats.find((s) => s.code === id))
      ) {
        this.quad = { ids: (a.length ? a : seats).slice(0, 4).map((s) => s.code), at: now };
      }
      return {
        layout: 'quad',
        seats: seatOrder([...this.quad.ids]),
        reason: 'the round is live: the top four on camera',
      };
    }
    return { layout: 'quad', seats: seats.map((s) => s.code), reason: 'the round is live: every trader on camera' };
  }

  private withSeats(layout: LayoutId, input: StageInput, seat: string | null, reason: string): Decision {
    const { seats } = input;
    const r = ranked(seats);
    let ids: string[];
    switch (layout) {
      case 'spot': {
        const hero = seat ?? r[0]?.code ?? seats[0]?.code;
        ids = [hero, ...(r.length ? r : seats).map((s) => s.code).filter((c) => c !== hero)]
          .filter((c): c is string => !!c)
          .slice(0, 4);
        break;
      }
      case 'duel':
        ids = (r.length >= 2 ? r : seats).slice(0, 2).map((s) => s.code);
        break;
      case 'champ':
      case 'solo':
        ids = (r.length ? r : seats).slice(0, 1).map((s) => s.code);
        break;
      case 'screen': {
        const hero = seat ?? r[0]?.code ?? seats[0]?.code;
        ids = hero ? [hero] : [];
        break;
      }
      case 'desk':
        ids = (r.length ? r : seats).slice(0, 3).map((s) => s.code);
        break;
      /* every camera best first; the unranked after them */
      case 'tape':
        ids = [...r, ...seats.filter((s) => s.rank == null)].slice(0, 4).map((s) => s.code);
        break;
      default:
        ids = seats.slice(0, 4).map((s) => s.code);
    }
    return { layout, seats: ids, reason };
  }
}

/** how many go through from a table of `n` in a field of `size`: a final has one winner, a heat sends its top two */
export function keepOf(size: number, n: number) {
  if (n <= 1 || size <= 1) return 0;
  return size <= 4 ? 1 : 2;
}
