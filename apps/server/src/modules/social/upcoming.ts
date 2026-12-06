// The public list of duels coming up or on air, and the public page of one. A duel is on the list when it is a callout's room
// (accepted callouts make one) or a show its host chose to list; both have a set time (or are on air now). A Callout bout
// (a solo session too, from 1 Dec 2026) is on it too while it is on air (decided 28 Nov 2026: anyone can watch a bout in
// Live; viewers never get the players' video). A bout of two seats or more that its host listed (5 Dec 2026) is on it
// like a listed show, with its public page, so a market can be made on it. What a stranger
// sees is what a public profile shows of each person (a handle and a picture; a private profile shows no name), the time,
// the format and the number of seats. People with no account are counted, never named. Every fact comes from the room.
import { sql } from 'drizzle-orm';
import { modeOf, type Room, type ShowView, type UpcomingRow } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { liveHides, rooms } from '../../db/schema';
import { fail } from '../../core/errors';
import { involved, listable } from '../rooms/involved';
import { publicPeople, type PublicPerson } from './people';

const HOUR = 3_600_000;
/** a scheduled duel stays on the list this long after its start time (it may begin late) */
const GRACE = 2 * HOUR;
const LIVE = ['live', 'break'];
/** not taken off the public Live lists by an admin (modules/admin/hides.ts); a room's own people are not on their own
 *  list anyway, and their pages do not ask here */
const shown = sql`not exists (select 1 from ${liveHides} where ${liveHides.roomId} = ${rooms.id})`;
/** a Callout bout on air, a solo session included (1 Dec 2026): listed for anyone to watch; the player's own list leaves it out */
const onAirBout = (room: Room): boolean => room.origin?.kind === 'bout' && LIVE.includes(room.state);

export interface UpcomingDeps {
  db: Db;
  clock: () => number;
}

type Person = PublicPerson;

export function createUpcoming(d: UpcomingDeps) {
  const { db, clock } = d;

  const people = (ids: string[]) => publicPeople(db, ids);

  /** the account holders on a room (host first), and how many seats are held by people with no account */
  function whoIsIn(room: Room, known: Map<string, Person>) {
    const ids: string[] = [];
    const add = (id: string | undefined) => {
      if (id && known.has(id) && !ids.includes(id)) ids.push(id);
    };
    add(room.host);
    for (const s of room.seats) add(s.person);
    for (const p of room.passes) if (p.status !== 'revoked') add(p.person);
    const seatsHeld = room.seats.filter((s) => s.role !== 'host' || room.hostPlays).length;
    const heldByAccounts = room.seats.filter((s) => s.person && known.has(s.person)).length;
    return { players: ids.map((id) => known.get(id)!), guests: Math.max(0, seatsHeld - heldByAccounts) };
  }
  const idsOf = (room: Room) => [
    room.host,
    ...room.seats.map((s) => s.person ?? ''),
    ...room.passes.map((p) => p.person ?? ''),
  ];

  const startOf = (room: Room): number | null =>
    room.timing.mode === 'at' && room.timing.at ? room.timing.at : (room.bellAt ?? null);

  return {
    /** Live and upcoming duels, soonest first, on air before the rest. Signed in, a person's own duels are left out. */
    async list(viewer: string | null, limit = 24): Promise<UpcomingRow[]> {
      const now = clock();
      const found = await db
        .select({ doc: rooms.doc })
        .from(rooms)
        .where(
          sql`${rooms.state} in ('draft', 'doors', 'live', 'break')
            and (${rooms.doc}->'origin'->>'kind' in ('callout', 'bout') or ${rooms.doc}->>'listed' = 'true')
            and (${rooms.state} in ('live', 'break')
              or (${rooms.doc}->'timing'->>'mode' = 'at' and (${rooms.doc}->'timing'->>'at')::bigint > ${now - GRACE}))
            and ${shown}`,
        )
        .limit(200);
      const open = found
        .map((r) => r.doc)
        .filter((room) => (listable(room) || onAirBout(room)) && !(viewer && involved(room, viewer)))
        .sort((a, b) => {
          const al = LIVE.includes(a.state) ? 0 : 1,
            bl = LIVE.includes(b.state) ? 0 : 1;
          return al - bl || (startOf(a) ?? 0) - (startOf(b) ?? 0);
        })
        .slice(0, limit);
      const known = await people([...new Set(open.flatMap(idsOf))].filter(Boolean));
      return open.map((room) => {
        const w = whoIsIn(room, known);
        const callout = room.origin?.kind === 'callout' ? room.origin.id : undefined;
        return {
          room: room.id,
          kind: callout ? ('callout' as const) : ('show' as const),
          name: room.name,
          state: LIVE.includes(room.state) ? ('live' as const) : ('upcoming' as const),
          startAt: startOf(room),
          roundMin: room.drum.roundMin,
          mode: modeOf(room),
          size: room.size,
          play: room.play,
          players: w.players,
          guests: w.guests,
          /* a listed bout has the show's public page until it is on air, then the bout's watch page */
          href: callout ? `/x/${callout}` : onAirBout(room) ? `/w/${room.id}` : `/s/${room.id}`,
        };
      });
    },

    /** The public page of a listed show or a callout's room. Anything else is "no such show". */
    async view(room: Room, viewer: string | null): Promise<ShowView> {
      if (!listable(room)) fail(404, 'no_show', 'no such show');
      const known = await people([...new Set(idsOf(room))].filter(Boolean));
      const w = whoIsIn(room, known);
      const live = LIVE.includes(room.state);
      return {
        room: room.id,
        name: room.name,
        state: room.state === 'ended' || room.state === 'closed' ? 'ended' : live ? 'live' : 'upcoming',
        startAt: startOf(room),
        roundMin: room.drum.roundMin,
        mode: modeOf(room),
        size: room.size,
        play: room.play,
        host: known.get(room.host) ?? null,
        hostPlays: !!room.hostPlays,
        players: w.players,
        guests: w.guests,
        sponsor: room.sponsor
          ? { name: room.sponsor.name, logo: room.sponsor.logo ?? null, url: room.sponsor.url ?? null }
          : null,
        callout: room.origin?.kind === 'callout' && room.origin.id ? (room.origin.id as ShowView['callout']) : null,
        watch: `/w/${room.id}`,
        involved: !!viewer && involved(room, viewer),
      };
    },
  };
}
export type UpcomingService = ReturnType<typeof createUpcoming>;
