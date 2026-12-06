// How a bout places its seats, from the room alone and who left: the stage reached, then the rank in the last heat played
// (the engine ranks a Paper heat on Edge), then Edge; anyone who left is placed last. Pure. The bout's own places and the
// public result a market settles from (predictions/results.ts) are both this.
import type { Room } from '@earnduel/contract';

const STAGE: Record<string, number> = { heat: 0, semi: 1, final: 2 };

export interface BoutPlace<T> {
  who: T;
  stage: number;
  rank: number;
  /** the Edge of the last heat played; null: it did not count */
  edge: number | null;
  /** left, or locked out */
  out: boolean;
  left: boolean;
  /** realised profit over every heat played, and in the last one */
  pnl: number;
  lastNet: number;
}

export function placeBout<T>(room: Pick<Room, 'heats'>, seats: Array<{ who: T; seat: string; left: boolean }>) {
  const last = new Map<string, { stage: number; rank: number; edge: number | null; out: boolean; net: number }>();
  const pnl = new Map<string, number>();
  for (const h of room.heats)
    for (const x of h.rounds[0]?.result ?? []) {
      pnl.set(x.seat, (pnl.get(x.seat) ?? 0) + (x.net ?? 0));
      const stage = STAGE[h.stage] ?? 0;
      const was = last.get(x.seat);
      if (!was || stage >= was.stage)
        last.set(x.seat, {
          stage,
          rank: x.rank,
          edge: x.edgeOk && x.edge != null ? x.edge : null,
          out: !!x.locked,
          net: x.net ?? 0,
        });
    }
  const rows: BoutPlace<T>[] = seats.map((p) => {
    const s = last.get(p.seat) ?? { stage: -1, rank: 99, edge: null, out: true, net: 0 };
    return {
      who: p.who,
      stage: s.stage,
      rank: s.rank,
      edge: s.edge,
      out: s.out || p.left,
      left: p.left,
      pnl: Math.round((pnl.get(p.seat) ?? 0) * 100) / 100,
      lastNet: Math.round(s.net * 100) / 100,
    };
  });
  return rows.sort(
    (a, z) =>
      Number(a.left) - Number(z.left) || z.stage - a.stage || a.rank - z.rank || (z.edge ?? -1e4) - (a.edge ?? -1e4),
  );
}
