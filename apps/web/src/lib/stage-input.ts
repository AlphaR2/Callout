// Building the stage's input from what a page has: the room (live or REST), the live clock, standings and cues, and the
// camera pictures. Only the room's facts: a seat without a standing has no rank, a seat without a picture has none.
import type { Room, StandingsState } from '@earnduel/contract';
import type { StageInput, StageSeat } from '@earnduel/stage';
import type { LiveState } from './live';

export function stageInput(
  room: Pick<Room, 'name' | 'play' | 'size' | 'drum' | 'state' | 'seats'> & { sponsor?: Room['sponsor'] },
  live: Pick<LiveState, 'clock' | 'standings' | 'cues' | 'offset'>,
  videos: Map<string, HTMLVideoElement>,
  speaking: Set<string>,
  pin: StageInput['pin'] = null,
): StageInput {
  const rows: StandingsState['rows'] = live.standings?.rows ?? [];
  const seats: StageSeat[] = room.seats
    .filter((s) => s.role === 'player' && s.state !== 'left')
    .map((s) => {
      const r = rows.find((x) => x.seat === s.code);
      return {
        code: s.code,
        name: s.name,
        rank: r?.rank ?? null,
        net: r?.net ?? 0,
        open: r?.open ?? 0,
        fills: r?.fills ?? 0,
        out: r?.out ?? s.state === 'out',
        locked: r?.locked ?? false,
        video: videos.get('seat:' + s.code) ?? null,
        speaking: speaking.has('seat:' + s.code),
      };
    });
  return {
    now: Date.now() + live.offset,
    room: {
      name: room.name,
      play: room.play,
      size: room.size,
      drum: room.drum,
      state: room.state,
      sponsor: room.sponsor?.name ?? null,
    },
    clock: live.clock,
    seats,
    cues: live.cues,
    pin,
  };
}
