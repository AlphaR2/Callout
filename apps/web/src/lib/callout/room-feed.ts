// One real room as his show reads it (`RemoteShow`, src/callout/types/show.ts), from the room's live socket state: the
// seats in the server's order (on Edge), each seat's profit, Edge and largest open trade, the round and its clock, how many
// are watching. Shared by watching (lib/callout/live.ts) and your own bout (lib/callout/bouts.ts).
import { zubyGhost, type ClockState, type StandingsState, type ZubyGhost } from '@earnduel/contract';
import { z } from 'zod';
import { MEDIA } from '@/callout/core/assets';
import { initials } from '@/callout/core/calls';
import type { RemoteSeat, RemoteShow } from '@/callout/types/show';

export interface RoomState {
  clock: ClockState | null;
  standings: StandingsState | null;
  /** server ms − this device's ms (from the socket's hello) */
  offset: number;
  /** a round's length in seconds (the room's setting): the show's clock is the round's end less this, so a hold and a resume are followed */
  roundLen?: number;
  /** the last round's trading start on the show clock (kept through the bell and the break) */
  lastLive?: number;
  /** your seat, when you are seated in this room */
  you?: string | null;
  /** to find seats' profile pictures: our server, this room, and how to ask */
  faces?: { api: string; room: string; fetch: typeof fetch };
  /** Zuby's ghost this round (seam 7), asked of the server until it has it */
  ghost?: { g: ZubyGhost | null; asking: boolean; next: number };
}

const ghostsSchema = z.object({ ghosts: z.array(zubyGhost) });
/** a round's ghost is taken when it starts: one from before this round's start (less this) is an earlier round's */
const GHOST_GRACE_MS = 30_000;
const GHOST_RETRY_MS = 2_000;
/** Zuby's ghost for the round in progress, as the server took it; null until it has (asked again every two seconds) */
function ghostOf(f: RoomState): { side: 'long' | 'short'; sym: string; entry: number } | null {
  const c = f.clock;
  if (!f.faces || !c || c.segment.kind !== 'round' || c.startedAt == null) return null;
  const since = c.startedAt - GHOST_GRACE_MS;
  const st = (f.ghost ??= { g: null, asking: false, next: 0 });
  if (st.g && st.g.at >= since) return { side: st.g.side, sym: st.g.sym, entry: st.g.entry };
  const now = Date.now();
  if (!st.asking && now >= st.next) {
    st.asking = true;
    const { api, room, fetch: doFetch } = f.faces;
    void doFetch(`${api}/v1/rooms/${encodeURIComponent(room)}/ghost`, { credentials: 'include' })
      .then(async (r) => (r.ok ? ghostsSchema.parse(await r.json()).ghosts : []))
      .then((gs) => {
        const g = gs.filter((x) => x.at >= since).at(-1);
        if (g) st.g = g;
      })
      .catch(() => undefined)
      .finally(() => {
        st.asking = false;
        st.next = Date.now() + GHOST_RETRY_MS;
      });
  }
  return null;
}

/* seats' profile pictures: a seat's picture is drawn only once it is known to exist (no broken image; initials until then) */
const known = new Map<string, boolean | 'asking'>();
function faceOf(f: RoomState, seat: string): string | undefined {
  if (!f.faces) return undefined;
  const url = `${f.faces.api}/v1/rooms/${encodeURIComponent(f.faces.room)}/faces/${encodeURIComponent(seat)}`;
  const k = known.get(url);
  if (k === true) {
    const key = 'face:' + f.faces.room + ':' + seat;
    MEDIA[key] = url;
    return key;
  }
  if (k === undefined) {
    known.set(url, 'asking');
    void f.faces
      .fetch(url, { method: 'HEAD' })
      .then((r) => known.set(url, r.ok))
      .catch(() => known.delete(url));
  }
  return undefined;
}

export function roomRemote(f: RoomState): RemoteShow {
  return {
    liveAt() {
      const c = f.clock;
      if (!c || c.segment.kind !== 'round' || c.startedAt == null) return f.lastLive ?? null;
      if (f.roundLen && (c.paused ? c.leftMs != null : c.endsAt != null)) {
        /* by the server's end time, not the bell: a pause freezes the clock and a resume moves the end, but the bell stays */
        const left = c.paused ? c.leftMs! / 1000 : (c.endsAt! - f.offset) / 1000 - Date.now() / 1000;
        return (f.lastLive = Date.now() / 1000 - (f.roundLen - left));
      }
      return (f.lastLive = (c.startedAt - f.offset) / 1000);
    },
    round: () => f.clock?.segment.round ?? 0,
    rounds: () => f.clock?.segment.of ?? 1,
    seats: () =>
      (f.standings?.rows ?? []).map((r): RemoteSeat => ({
        id: r.seat,
        /* an account's name on a show is its @handle: his show writes the @ itself, so it is kept off here */
        name: r.seat === f.you ? 'You' : r.name.replace(/^@/, ''),
        ini: initials(r.name.replace(/^@/, '')),
        ...(r.seat === f.you ? { you: true } : {}),
        ...((): { face?: string } => {
          const face = faceOf(f, r.seat);
          return face ? { face } : {};
        })(),
        net: r.net,
        open: r.open,
        out: r.out,
        edge: r.edge ?? null,
        edgeOk: r.edgeOk ?? false,
        top: r.top ?? null,
      })),
    watching: () => f.clock?.watching ?? 0,
    /* paper trades opened from this seat's copy button this round, as the room counted them */
    copies: (seat: string) => f.standings?.rows.find((r) => r.seat === seat)?.copies ?? 0,
    ghost: () => ghostOf(f),
  };
}
