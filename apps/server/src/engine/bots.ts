// Rehearsal traders (V7's "Add bots", marked SIMULATED): seats the host added with `POST /rooms/:id/rehearse`. They are
// ordinary seats with ordinary Paper accounts; this trades them on the room's real prices with V7's three house styles
// (the style is in the pass name): Momentum buys a rise and sells a fall, Fader does the opposite on bigger moves, Scalper
// flips a coin. They exist so a host can see the whole show, the director, the cues and the terminal, with nobody else in.
import { rng } from '@earnduel/paper';
import type { AccountState, Room } from '@earnduel/contract';

type Persona = 'momentum' | 'fader' | 'scalper';

export interface BotIo {
  sym: string;
  mid(): number | null;
  account(seat: string): AccountState | null;
  order(
    seat: string,
    a: { side: 'buy' | 'sell'; usd: number; leverage: number; stopPct: number; takePct: number },
  ): Promise<unknown>;
  close(seat: string): Promise<unknown>;
}

const EVERY_MS = 6_000;
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** the simulated seats of a room: passes the host rehearsed, with the style their name carries */
export function botSeats(room: Room): Array<{ seat: string; persona: Persona }> {
  const out: Array<{ seat: string; persona: Persona }> = [];
  for (const p of room.passes) {
    if (!p.seat || p.status === 'revoked' || p.left || !p.history.some((h) => h.sim)) continue;
    const persona = /^fader/i.test(p.name) ? 'fader' : /^scalper/i.test(p.name) ? 'scalper' : 'momentum';
    out.push({ seat: p.seat, persona });
  }
  return out;
}

export class Bots {
  private by = new Map<string, { r: () => number; next: number; ref: number | null }>();

  step(now: number, seats: Array<{ seat: string; persona: Persona }>, io: BotIo) {
    const mid = io.mid();
    if (mid == null) return;
    for (const { seat, persona } of seats) {
      let b = this.by.get(seat);
      if (!b) this.by.set(seat, (b = { r: rng(hash(seat)), next: 0, ref: null }));
      if (now < b.next) continue;
      b.next = now + EVERY_MS * (0.6 + b.r() * 0.8);
      const a = io.account(seat);
      if (!a || a.trading.state !== 'open') continue;
      const prev = b.ref;
      b.ref = mid;
      if (prev == null) continue;
      const move = ((mid - prev) / prev) * 1e4;
      const want =
        persona === 'momentum'
          ? move > 2
            ? 1
            : move < -2
              ? -1
              : 0
          : persona === 'fader'
            ? move > 3
              ? -1
              : move < -3
                ? 1
                : 0
            : b.r() < 0.5
              ? 1
              : -1;
      const open = a.trades.find((t) => t.sym === io.sym);
      const sign = open ? (open.side === 'long' ? 1 : -1) : 0;
      if (open && (sign !== want || b.r() < 0.25)) void io.close(seat).catch(() => {});
      else if (!open && want) {
        const usd = Math.min(Math.round(2000 + b.r() * 8000), Math.floor(a.available * 5 * 0.9));
        if (usd >= 100)
          void io
            .order(seat, { side: want > 0 ? 'buy' : 'sell', usd, leverage: 5, stopPct: 0.4, takePct: 0.6 })
            .catch(() => {});
      }
    }
  }
}
