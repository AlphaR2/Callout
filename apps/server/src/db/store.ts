// What the room service persists, over Drizzle. The service holds the rules; the store only reads and writes.
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import type { LedgerEvent, Room } from '@earnduel/contract';
import type { Db } from './client';
import { events, passTokens, roomDocs, rooms } from './schema';

export interface PassLink {
  tokenHash: string;
  passId: string;
}

export class StaleWriteError extends Error {
  readonly status = 409;
  readonly code = 'stale';
  constructor() {
    super('the room changed underneath this write; read it again');
  }
}

export function createStore(db: Db) {
  return {
    async getRoom(id: string): Promise<{ room: Room; ver: number } | null> {
      const rows = await db.select({ doc: rooms.doc, ver: rooms.ver }).from(rooms).where(eq(rooms.id, id)).limit(1);
      const r = rows[0];
      return r ? { room: r.doc, ver: r.ver } : null;
    },

    /** ver null: a new room. Otherwise the write lands only if the row is still at ver. Returns the new version. */
    async putRoom(room: Room, ver: number | null, links: PassLink[] = []): Promise<number> {
      const now = Date.now();
      let next: number;
      if (ver == null) {
        await db
          .insert(rooms)
          .values({ id: room.id, doc: room, ver: 1, state: room.state, createdAt: room.createdAt, updatedAt: now });
        next = 1;
      } else {
        const rows = await db
          .update(rooms)
          .set({ doc: room, ver: ver + 1, state: room.state, updatedAt: now })
          .where(and(eq(rooms.id, room.id), eq(rooms.ver, ver)))
          .returning({ ver: rooms.ver });
        if (!rows[0]) throw new StaleWriteError();
        next = rows[0].ver;
      }
      if (links.length)
        await db
          .insert(passTokens)
          .values(links.map((l) => ({ tokenHash: l.tokenHash, roomId: room.id, passId: l.passId })))
          .onConflictDoNothing();
      return next;
    },

    async findPass(tokenHash: string): Promise<{ roomId: string; passId: string } | null> {
      const rows = await db
        .select({ roomId: passTokens.roomId, passId: passTokens.passId })
        .from(passTokens)
        .where(eq(passTokens.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    },

    async lastEvent(roomId: string): Promise<LedgerEvent | null> {
      const rows = await db
        .select({ doc: events.doc })
        .from(events)
        .where(eq(events.roomId, roomId))
        .orderBy(desc(events.seq))
        .limit(1);
      return rows[0]?.doc ?? null;
    },

    async appendEvent(e: LedgerEvent): Promise<void> {
      await db.insert(events).values({ roomId: e.room, seq: e.seq, at: e.at, type: e.type, doc: e, hash: e.hash });
    },

    async events(roomId: string, after = 0, limit = 500): Promise<LedgerEvent[]> {
      const rows = await db
        .select({ doc: events.doc })
        .from(events)
        .where(and(eq(events.roomId, roomId), gt(events.seq, after)))
        .orderBy(asc(events.seq))
        .limit(Math.min(limit, 1000));
      return rows.map((r) => r.doc);
    },

    async getDoc<T>(roomId: string, kind: string): Promise<T | null> {
      const rows = await db
        .select({ doc: roomDocs.doc })
        .from(roomDocs)
        .where(and(eq(roomDocs.roomId, roomId), eq(roomDocs.kind, kind)))
        .limit(1);
      return (rows[0]?.doc as T | undefined) ?? null;
    },

    async putDoc(roomId: string, kind: string, doc: unknown): Promise<void> {
      const now = Date.now();
      await db
        .insert(roomDocs)
        .values({ roomId, kind, doc, updatedAt: now })
        .onConflictDoUpdate({ target: [roomDocs.roomId, roomDocs.kind], set: { doc, updatedAt: now } });
    },
  };
}
export type Store = ReturnType<typeof createStore>;
