// Building the stage's input from what a page has: the room (live or REST), the live clock, standings, the director's
// cues and state, the camera pictures and the seats' profile pictures. Only the room's facts: a seat without a standing
// has no rank, a seat without a picture has none.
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
  live: Pick<LiveState, 'clock' | 'standings' | 'cues' | 'offset' | 'director' | 'screen'>,
  videos: Map<string, HTMLVideoElement>,
  speaking: Set<string>,
  /** the sponsor's logo, once the page has loaded it */
  sponsorLogo: HTMLImageElement | null = null,
  pin: StageInput['pin'] = null,
  /** the seats' profile pictures by seat code, once loaded: shown when a camera is off */
  faces: Map<string, HTMLImageElement> | null = null,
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
        ...(r?.edgeOk && r.edge != null ? { edge: r.edge } : {}),
        out: r?.out ?? s.state === 'out',
        locked: r?.locked ?? false,
        ...(r?.held ? { held: true } : {}),
        ...(r?.openPct != null ? { openPct: r.openPct } : {}),
        ...(r?.dq ? { dq: true } : {}),
        ...(r?.prev != null && r.movedAt != null ? { prev: r.prev, movedAt: r.movedAt } : {}),
        /* a host who plays publishes from the console as host:<id>; every other seat is seat:<code> */
        video:
          videos.get('seat:' + s.code) ??
          (s.role === 'host' && room.host ? videos.get('host:' + room.host) : null) ??
          null,
        face: faces?.get(s.code) ?? null,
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
  const hostRow = room.seats.find((s) => s.role === 'host' && s.state !== 'left');
  const host =
    hostRow && room.host
      ? {
          name: hostRow.name,
          video:
            videos.get('host:' + room.host) ?? (room.hostPlays ? (videos.get('seat:' + hostRow.code) ?? null) : null),
          face: faces?.get(hostRow.code) ?? null,
          speaking: speaking.has('host:' + room.host) || speaking.has('seat:' + hostRow.code),
        }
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
      sponsorLogo,
      place,
      heats,
    },
    clock: live.clock,
    seats,
    ...(live.standings?.score ? { score: live.standings.score } : {}),
    /* every Paper heat is ranked on Edge (Callout's engine) */
    ...(room.play === 'paper' ? { edge: true } : {}),
    cues: live.cues,
    director: live.director,
    screen: live.screen,
    host,
    pin,
  };
}

/**
 * The seats whose camera and sound the broadcast needs right now: the heat on now (or about to be), the seat the director
 * has on air, and any seat a cue on screen is about (a visit, a duel, a pre-show table, a terminal). The recorder
 * subscribes to these only: decoding every seat's camera at full quality (up to 16) for a picture that shows at most four
 * was the heaviest load on the Egress runner, and a dropped frame there is a dropped frame in the recording.
 * A small room (up to four seats) wants everyone.
 */
export function wantedSeats(
  room: Pick<Room, 'size' | 'seats' | 'heats'>,
  live: Pick<LiveState, 'cues' | 'director' | 'screen'>,
): string[] {
  const all = room.seats.map((s) => s.code);
  if (room.size <= 4) return all;
  const want = new Set<string>();
  const heat =
    room.heats.find((h) => h.state === 'live') ??
    room.heats.find((h) => h.state === 'doors') ??
    [...room.heats].reverse().find((h) => h.state === 'done' && h.seats.length > 0);
  for (const c of heat?.seats ?? []) want.add(c);
  if (live.director?.onAir) want.add(live.director.onAir);
  if (live.screen) want.add(live.screen.seat);
  for (const cue of live.cues) {
    const d = cue.data as { pair?: readonly string[]; table?: { seats?: readonly string[] } } | undefined;
    if (cue.seat) want.add(cue.seat);
    for (const c of d?.pair ?? []) want.add(c);
    for (const c of d?.table?.seats ?? []) want.add(c);
  }
  /* nothing known yet (the heat has not been drawn): everyone, as before */
  return want.size ? all.filter((c) => want.has(c)) : all;
}
