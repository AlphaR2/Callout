// Building the stage's input from what a page has: the room (live or REST), the live clock, standings, the director's
// cues and state, and the camera pictures. Only the room's facts: a seat without a standing has no rank, a seat
// without a picture has none.
import type { Room, StandingsState } from '@earnduel/contract';
import type { StageHeat, StageInput, StageSeat } from '@earnduel/stage';
import type { LiveState } from './live';

const heatTitle = (h: Room['heats'][number], size: number) => {
  const i = Number(/\d+$/.exec(h.id)?.[0] ?? 1);
  return size === 1
    ? 'Solo session'
    : h.stage === 'final'
      ? 'Final'
      : h.stage === 'semi'
        ? `Semi-final ${i}`
        : `Heat ${i}`;
};

export function stageInput(
  room: Pick<Room, 'name' | 'play' | 'size' | 'drum' | 'state' | 'seats' | 'heats'> & {
    sponsor?: Room['sponsor'];
    place?: Room['place'];
    /** a host who plays is one of the field (seat C-01); their camera is the host's own, not a seat's */
    hostPlays?: boolean | undefined;
    host?: string | undefined;
  },
  live: Pick<LiveState, 'clock' | 'standings' | 'cues' | 'offset' | 'director'>,
  videos: Map<string, HTMLVideoElement>,
  speaking: Set<string>,
  pin: StageInput['pin'] = null,
): StageInput {
  const rows: StandingsState['rows'] = live.standings?.rows ?? [];
  const seats: StageSeat[] = room.seats
    .filter((s) => (s.role === 'player' || (s.role === 'host' && !!room.hostPlays)) && s.state !== 'left')
    .map((s) => {
      const r = rows.find((x) => x.seat === s.code);
      return {
        code: s.code,
        name: s.name,
        rank: r?.rank ?? null,
        net: r?.net ?? 0,
        open: r?.open ?? 0,
        ...(r?.pct != null ? { pct: r.pct } : {}),
        fills: r?.fills ?? 0,
        out: r?.out ?? s.state === 'out',
        locked: r?.locked ?? false,
        ...(r?.held ? { held: true } : {}),
        ...(r?.prev != null && r.movedAt != null ? { prev: r.prev, movedAt: r.movedAt } : {}),
        /* a host who plays publishes from the console as host:<id>; every other seat is seat:<code> */
        video:
          videos.get('seat:' + s.code) ??
          (s.role === 'host' && room.host ? videos.get('host:' + room.host) : null) ??
          null,
        speaking:
          speaking.has('seat:' + s.code) || (s.role === 'host' && !!room.host && speaking.has('host:' + room.host)),
      };
    });
  const heats: StageHeat[] = room.heats.map((h) => ({
    id: h.id,
    stage: h.stage,
    title: heatTitle(h, room.size),
    seats: h.seats,
    state: h.state,
    through: h.through ?? [],
    keep: h.rounds[0]?.keep ?? (h.stage === 'final' ? 1 : 2),
  }));
  const place =
    room.place && (room.place.venue || room.place.city)
      ? [room.place.venue, room.place.city].filter(Boolean).join(', ')
      : null;
  return {
    now: Date.now() + live.offset,
    room: {
      name: room.name,
      play: room.play,
      size: room.size,
      drum: room.drum,
      state: room.state,
      sponsor: room.sponsor?.name ?? null,
      place,
      heats,
    },
    clock: live.clock,
    seats,
    ...(live.standings?.score ? { score: live.standings.score } : {}),
    cues: live.cues,
    director: live.director,
    pin,
  };
}
