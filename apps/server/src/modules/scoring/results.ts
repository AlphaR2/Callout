// What a finished room says about each person in it, read from the room's own heats (never typed in): where each seat
// finished, in which stage, with what profit. Pure: a Room in, rows out.
import type { Room } from '@earnduel/contract';

const DEPTH = { heat: 1, semi: 2, final: 3, round: 3 } as const;
const STAGE = ['heat', 'heat', 'semi', 'final'] as const;

export interface Finish {
  seat: string;
  /** place among everyone who played, simulated seats included (1 = champion); disqualified seats are last */
  finish: number;
  players: number;
  stage: 'heat' | 'semi' | 'final';
  net: number;
  openPct: number | null;
  dq: boolean;
  /** how the seat traded (absent in rounds scored before these were kept) */
  retPct: number | null;
  ddPct: number | null;
  fills: number | null;
  wins: number | null;
  losses: number | null;
  locked: boolean;
  /** a Paper round: the Edge that placed the seat, and whether it counts (absent in a round scored without Edge) */
  edge: number | null | undefined;
  edgeOk: boolean | undefined;
}

/** When the room ended (ms), or null if it has not. */
export function endedAt(room: Room): number | null {
  if (room.state !== 'ended') return null;
  if (room.endedAt != null) return room.endedAt;
  const ends = room.heats.flatMap((h) => h.rounds).map((r) => r.to ?? r.from ?? 0);
  return Math.max(room.createdAt, ...ends);
}

/** Every seat that played, ordered: the deepest stage first, then rank in its round, then profit; disqualified last (unless
 *  `dqLast` is off: the order the broadcast announces, where the 75% open-time mark does not change a place). */
export function finishesOf(room: Room, dqLast = true): Finish[] {
  /* a Callout bout is placed and scored by Callout's points (modules/bouts), never by this book (it ranks no one now) */
  if (room.origin?.kind === 'bout') return [];
  const best = new Map<
    string,
    {
      depth: number;
      rank: number;
      net: number;
      openPct: number | null;
      dq: boolean;
      x: (typeof room.heats)[number]['rounds'][number]['result'] extends (infer R)[] | undefined ? R : never;
    }
  >();
  for (const h of room.heats) {
    /* the round that decided the heat is the last one scored */
    const round = [...h.rounds].reverse().find((r) => r.result?.length);
    if (!round?.result) continue;
    for (const x of round.result) {
      const depth = DEPTH[h.stage];
      const had = best.get(x.seat);
      if (had && had.depth >= depth) continue;
      best.set(x.seat, { depth, rank: x.rank, net: x.net ?? 0, openPct: x.openPct ?? null, dq: !!x.dq, x });
    }
  }
  const rows = [...best].map(([seat, b]) => ({ seat, ...b }));
  rows.sort(
    (a, b) =>
      (dqLast ? Number(a.dq) - Number(b.dq) : 0) ||
      b.depth - a.depth ||
      a.rank - b.rank ||
      b.net - a.net ||
      (a.seat < b.seat ? -1 : 1),
  );
  return rows.map((b, i) => ({
    seat: b.seat,
    finish: i + 1,
    players: rows.length,
    stage: STAGE[b.depth]!,
    net: Math.round(b.net * 100) / 100,
    openPct: b.openPct,
    dq: b.dq,
    retPct: b.x.retPct ?? null,
    ddPct: b.x.ddPct ?? null,
    fills: b.x.fills ?? null,
    wins: b.x.wins ?? null,
    losses: b.x.losses ?? null,
    locked: !!b.x.locked,
    edge: b.x.edge,
    edgeOk: b.x.edgeOk,
  }));
}

/** The people who count: a seat with a linked account that is not simulated. */
export function realFinishes(room: Room): Array<Finish & { user: string }> {
  const out: Array<Finish & { user: string }> = [];
  /* a quick duel (no accounts) is practice: it never scores */
  if (room.origin?.kind === 'quick') return out;
  for (const f of finishesOf(room)) {
    const seat = room.seats.find((s) => s.code === f.seat);
    if (seat?.person && !seat.sim) out.push({ ...f, user: seat.person });
  }
  return out;
}
