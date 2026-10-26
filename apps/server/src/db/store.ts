// What the room service persists, over Drizzle. The service holds the rules; the store only reads and writes.
import { and, asc, desc, eq, gt, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import type { LedgerEvent, Room } from '@earnduel/contract';
import type { Db } from './client';
import { adminAudit, adminMetrics, engineOps, events, passTokens, roomDocs, rooms, venueNonces } from './schema';

export interface EngineOpRow {
  n: number;
  at: number;
  kind: string;
  doc: unknown;
  prev: string;
  hash: string;
}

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
  let claims = 0;
  return {
    async getRoom(id: string): Promise<{ room: Room; ver: number } | null> {
      const rows = await db.select({ doc: rooms.doc, ver: rooms.ver }).from(rooms).where(eq(rooms.id, id)).limit(1);
      const r = rows[0];
      return r ? { room: r.doc, ver: r.ver } : null;
    },

    /** the room and everything that hangs off it (passes, the ledger, results). True when a row was there. */
    async deleteRoom(id: string): Promise<boolean> {
      const rows = await db.delete(rooms).where(eq(rooms.id, id)).returning({ id: rooms.id });
      return rows.length > 0;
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
        .onConflictDoUpdate({
          target: [roomDocs.roomId, roomDocs.kind],
          set: { doc, ver: sql`${roomDocs.ver} + 1`, updatedAt: now },
        });
    },

    /** every room's side document of one kind written since `since` (ms), newest first (the admin area's broadcasts) */
    async docsOfKind<T>(
      kind: string,
      since = 0,
      limit = 2000,
    ): Promise<Array<{ roomId: string; doc: T; updatedAt: number }>> {
      const rows = await db
        .select({ roomId: roomDocs.roomId, doc: roomDocs.doc, updatedAt: roomDocs.updatedAt })
        .from(roomDocs)
        .where(and(eq(roomDocs.kind, kind), gte(roomDocs.updatedAt, since)))
        .orderBy(desc(roomDocs.updatedAt))
        .limit(Math.min(limit, 5000));
      return rows.map((r) => ({ roomId: r.roomId, doc: r.doc as T, updatedAt: r.updatedAt }));
    },

    /** a side document with its version, for a write that must not lose another's update */
    async getDocVer<T>(roomId: string, kind: string): Promise<{ doc: T; ver: number } | null> {
      const rows = await db
        .select({ doc: roomDocs.doc, ver: roomDocs.ver })
        .from(roomDocs)
        .where(and(eq(roomDocs.roomId, roomId), eq(roomDocs.kind, kind)))
        .limit(1);
      const r = rows[0];
      return r ? { doc: r.doc as T, ver: r.ver } : null;
    },

    /** ver null: the document is new. Otherwise the write lands only if it is still at ver (StaleWriteError if another
     *  writer got there first). Returns the new version. */
    async putDocVer(roomId: string, kind: string, doc: unknown, ver: number | null): Promise<number> {
      const now = Date.now();
      const rows =
        ver == null
          ? await db
              .insert(roomDocs)
              .values({ roomId, kind, doc, ver: 1, updatedAt: now })
              .onConflictDoNothing()
              .returning({ ver: roomDocs.ver })
          : await db
              .update(roomDocs)
              .set({ doc, ver: ver + 1, updatedAt: now })
              .where(and(eq(roomDocs.roomId, roomId), eq(roomDocs.kind, kind), eq(roomDocs.ver, ver)))
              .returning({ ver: roomDocs.ver });
      if (!rows[0]) throw new StaleWriteError();
      return rows[0].ver;
    },

    /** Take a signed request's nonce until `until`: false when it is already taken and not yet expired (a replay).
     *  Expired nonces are swept as it goes. */
    async claimNonce(key: string, until: number, now: number): Promise<boolean> {
      const rows = await db
        .insert(venueNonces)
        .values({ key, until })
        .onConflictDoUpdate({ target: venueNonces.key, set: { until }, setWhere: lt(venueNonces.until, now) })
        .returning({ key: venueNonces.key });
      if (++claims % 50 === 0) await db.delete(venueNonces).where(lt(venueNonces.until, now));
      return rows.length > 0;
    },

    /** the rooms in these states (the engine reloads the live ones at start-up) */
    async roomsIn(states: string[]): Promise<Room[]> {
      const rows = await db.select({ doc: rooms.doc }).from(rooms).where(inArray(rooms.state, states));
      return rows.map((r) => r.doc);
    },
    /** the most recently touched rooms (the admin area's list) */
    async recentRooms(limit = 100): Promise<Array<{ room: Room; updatedAt: number }>> {
      const rows = await db
        .select({ doc: rooms.doc, updatedAt: rooms.updatedAt })
        .from(rooms)
        .orderBy(desc(rooms.updatedAt))
        .limit(Math.min(limit, 500));
      return rows.map((r) => ({ room: r.doc, updatedAt: r.updatedAt }));
    },
    /** how many rooms are in each state */
    async roomCounts(): Promise<Record<string, number>> {
      const rows = await db
        .select({ state: rooms.state, n: sql<number>`count(*)::int` })
        .from(rooms)
        .groupBy(rooms.state);
      return Object.fromEntries(rows.map((r) => [r.state, Number(r.n)]));
    },
    /* ---- the admin area ---- */
    async appendAudit(a: {
      at: number;
      actor: string;
      action: string;
      target: string;
      detail?: Record<string, unknown>;
    }) {
      await db.insert(adminAudit).values({ ...a, detail: a.detail ?? {} });
    },
    async recentAudit(limit = 200, f: { actor?: string; action?: string; q?: string } = {}) {
      const like = (t: string) => '%' + t.replace(/[%_\\]/g, (c) => '\\' + c) + '%';
      const where = and(
        f.actor ? eq(adminAudit.actor, f.actor.trim().toLowerCase()) : undefined,
        f.action ? ilike(adminAudit.action, like(f.action).replace(/^%/, '')) : undefined,
        f.q
          ? or(
              ilike(adminAudit.target, like(f.q)),
              sql`${adminAudit.detail}::text ilike ${like(f.q)}`,
              ilike(adminAudit.actor, like(f.q)),
            )
          : undefined,
      );
      return db
        .select({
          at: adminAudit.at,
          actor: adminAudit.actor,
          action: adminAudit.action,
          target: adminAudit.target,
          detail: adminAudit.detail,
        })
        .from(adminAudit)
        .where(where)
        .orderBy(desc(adminAudit.at), desc(adminAudit.id))
        .limit(Math.min(limit, 500));
    },
    /** every admin action on one of these targets (a person's "@handle" or id), newest first */
    async auditFor(targets: string[], limit = 30) {
      if (!targets.length) return [];
      return db
        .select({
          at: adminAudit.at,
          actor: adminAudit.actor,
          action: adminAudit.action,
          target: adminAudit.target,
          detail: adminAudit.detail,
        })
        .from(adminAudit)
        .where(inArray(adminAudit.target, targets))
        .orderBy(desc(adminAudit.at), desc(adminAudit.id))
        .limit(Math.min(limit, 100));
    },
    async putMetric(m: {
      t: number;
      heapMb: number;
      rssMb: number;
      loopP99Ms: number;
      sockets: number;
      rooms: number;
    }) {
      await db.insert(adminMetrics).values(m).onConflictDoNothing();
    },
    async metricsSince(t: number) {
      return db.select().from(adminMetrics).where(gte(adminMetrics.t, t)).orderBy(asc(adminMetrics.t));
    },
    async pruneMetrics(before: number) {
      await db.delete(adminMetrics).where(lt(adminMetrics.t, before));
    },

    async lastOp(roomId: string): Promise<EngineOpRow | null> {
      const rows = await db
        .select()
        .from(engineOps)
        .where(eq(engineOps.roomId, roomId))
        .orderBy(desc(engineOps.n))
        .limit(1);
      return rows[0] ?? null;
    },
    async appendOps(roomId: string, ops: EngineOpRow[]): Promise<void> {
      if (ops.length) await db.insert(engineOps).values(ops.map((o) => ({ roomId, ...o })));
    },
    async opsAfter(roomId: string, after: number): Promise<EngineOpRow[]> {
      return db
        .select()
        .from(engineOps)
        .where(and(eq(engineOps.roomId, roomId), gt(engineOps.n, after)))
        .orderBy(asc(engineOps.n));
    },
  };
}
export type Store = ReturnType<typeof createStore>;
