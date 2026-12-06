// The public result of a show: what a prediction market on it settles from. It is worked out from the room alone (who
// finished where, with what realised profit), frozen the first time it is published, signed with the server's result key,
// and served at a stable address (GET /v1/results/rooms/:id, and the page /r/<room>). A later void of a score changes the
// leaderboard, never this: a market that has been bet on must settle from the result the bettors could read.
import { eq } from 'drizzle-orm';
import { modeOf, type PublishedResult, type Room, type RoomResult } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { roomResults } from '../../db/schema';
import { placeBout } from '../bouts/placing';
import { finishesOf } from '../scoring/results';

/** A bout's rows and winner, placed as the bout places itself (`left`: the seats of those who left). Stopped before its
 *  last bell, nobody is placed. */
function boutResult(room: Room, left: ReadonlySet<string>) {
  const names = new Map(room.seats.map((s) => [s.code, s.name]));
  if (room.state !== 'ended' || room.stoppedBy) return { rows: [], winner: null, tie: false };
  const played = new Set(room.heats.flatMap((h) => h.rounds[0]?.result ?? []).map((x) => x.seat));
  const placed = placeBout(
    room,
    [...played].map((seat) => ({ who: seat, seat, left: left.has(seat) })),
  );
  const rows = placed.map((p, i) => ({
    place: i + 1,
    seat: p.who,
    name: names.get(p.who) ?? p.who,
    net: p.pnl,
    openPct: null,
    dq: false,
    edge: p.edge,
    edgeOk: p.edge != null,
  }));
  const [a, b] = placed;
  const tie = !!a && !!b && a.left === b.left && a.stage === b.stage && a.edge === b.edge && a.lastNet === b.lastNet;
  return { rows, winner: a && !a.left && !tie ? a.who : null, tie };
}

/** The result of a room that has ended or closed; null while it is still on. Pure: a Room in, a result out. */
export function resultOf(room: Room, now: number, left: ReadonlySet<string> = new Set()): RoomResult | null {
  if (room.state !== 'ended' && room.state !== 'closed') return null;
  const head = {
    version: 1 as const,
    room: room.id,
    name: room.name,
    roundMin: room.drum.roundMin,
    size: room.size,
    mode: modeOf(room),
    scheduledStart: room.timing.mode === 'at' && room.timing.at ? room.timing.at : null,
    startedAt: room.bellAt ?? null,
    endedAt: room.endedAt ?? now,
  };
  if (room.origin?.kind === 'bout') {
    const stopped = room.state !== 'ended' || !!room.stoppedBy;
    return {
      ...head,
      status: stopped ? 'closed' : 'ended',
      ...(stopped ? {} : { rankedOn: 'bout' as const }),
      ...boutResult(room, left),
    };
  }
  const names = new Map(room.seats.map((s) => [s.code, s.name]));
  const hard = modeOf(room) === 'hard';
  /* the order the broadcast announced. In a Hard contest a trader under the time rule is out of the ranking: after everyone
     still in, with no place. (A room from before modes carries the mark on a seat that kept its place.) */
  const rows =
    room.state === 'ended'
      ? finishesOf(room, hard).map((f, i) => ({
          place: hard && f.dq ? null : i + 1,
          seat: f.seat,
          name: names.get(f.seat) ?? f.seat,
          net: f.net,
          openPct: f.openPct,
          dq: f.dq,
          ...(f.edgeOk !== undefined ? { edge: f.edge ?? null, edgeOk: f.edgeOk } : {}),
        }))
      : [];
  /* a Paper contest is placed on Edge (the engine ranks every Paper heat on it): the order above already is, so the winner is
     the top place, and a tie is the same Edge and the same realised profit. A room scored without Edge keeps profit. */
  const byEdge = room.play === 'paper' && rows.some((r) => r.edgeOk !== undefined);
  /* the winner: the highest realised profit among those still in; equal profit is a tie, so no winner */
  const ranked = rows.filter((r) => r.place != null);
  const top = ranked[0];
  const tie =
    !!top &&
    !!ranked[1] &&
    ranked[1].net === top.net &&
    (!byEdge || (ranked[1].edgeOk === top.edgeOk && (ranked[1].edge ?? null) === (top.edge ?? null)));
  return {
    ...head,
    status: room.state,
    ...(room.state === 'ended' ? { rankedOn: byEdge ? ('edge' as const) : ('profit' as const) } : {}),
    winner: top && !tie ? top.seat : null,
    tie,
    rows,
  };
}

export interface ResultsDeps {
  db: Db;
  clock: () => number;
  /** the seats of those who left a bout */
  leftSeats: (room: Room) => Promise<string[]>;
  /** signs the result's JSON (null without a result key) */
  sign: (json: string) => Promise<{ jws: string; kid: string } | null>;
}

export function createResults(d: ResultsDeps) {
  const { db, clock } = d;
  async function read(roomId: string): Promise<PublishedResult | null> {
    const [r] = await db.select().from(roomResults).where(eq(roomResults.roomId, roomId));
    return r ? { result: r.doc, jws: r.jws, kid: r.kid, publishedAt: r.publishedAt } : null;
  }
  return {
    read,
    /** Publish a room's result if it has ended and none is published yet; the first one stands. Null while it is on. */
    async publish(room: Room): Promise<PublishedResult | null> {
      const have = await read(room.id);
      if (have) return have;
      const now = clock();
      const result = resultOf(room, now, new Set(room.origin?.kind === 'bout' ? await d.leftSeats(room) : []));
      if (!result) return null;
      const json = JSON.stringify(result);
      const signed = await d.sign(json);
      await db
        .insert(roomResults)
        .values({
          roomId: room.id,
          doc: JSON.parse(json) as RoomResult,
          jws: signed?.jws ?? null,
          kid: signed?.kid ?? null,
          publishedAt: now,
        })
        .onConflictDoNothing();
      return (await read(room.id))!;
    },
  };
}
export type Results = ReturnType<typeof createResults>;
