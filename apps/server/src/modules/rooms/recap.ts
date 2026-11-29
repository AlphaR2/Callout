// The wrap-up of a show, worked out from the room's own facts: who won, and every round's result. Nothing here is
// made up: names, ranks and profits come from the heats the room saved.
import type { Recap, Room } from '@earnduel/contract';

export function recapOf(room: Room): Recap {
  const name = (code: string) => room.seats.find((s) => s.code === code)?.name ?? code;
  const rounds: Recap['rounds'] = room.heats
    .filter((h) => h.rounds.some((r) => r.result))
    .map((h) => {
      const res = h.rounds.find((r) => r.result)!.result!;
      const through = new Set(h.through ?? []);
      return {
        heat: h.id,
        name: h.name,
        final: h.stage === 'final',
        rows: [...res]
          .sort((a, b) => a.rank - b.rank)
          .map((x) => ({
            rank: x.rank,
            seat: x.seat,
            name: name(x.seat),
            net: x.net ?? 0,
            through: through.has(x.seat),
            ...(x.openPct != null ? { openPct: x.openPct } : {}),
            ...(x.dq ? { dq: true } : {}),
            ...(x.edgeOk !== undefined ? { edge: x.edge ?? null, edgeOk: x.edgeOk } : {}),
          })),
      };
    });
  const final = rounds.find((r) => r.final);
  const top = final?.rows.find((r) => r.rank === 1);
  const first = room.heats.flatMap((h) => h.rounds).find((r) => r.from != null)?.from;
  return {
    name: room.name,
    state: room.state,
    traders: room.seats.filter((s) => s.state !== 'empty').length,
    durationMs: first != null && room.endedAt != null ? Math.max(0, room.endedAt - first) : null,
    champion: top ? { seat: top.seat, name: top.name, net: top.net } : null,
    rounds,
  };
}
