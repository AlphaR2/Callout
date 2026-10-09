// The tables. A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
import { bigint, index, integer, json, jsonb, pgTable, primaryKey, real, text } from 'drizzle-orm/pg-core';
import type { LedgerEvent, Room } from '@earnduel/contract';

export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
  doc: jsonb('doc').$type<Room>().notNull(),
  ver: integer('ver').notNull().default(1),
  state: text('state').notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/** A leaked table opens no seat: only the hash of each pass token is kept. */
export const passTokens = pgTable('pass_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  roomId: text('room_id')
    .notNull()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  passId: text('pass_id').notNull(),
});

export const events = pgTable(
  'events',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
    type: text('type').notNull(),
    /** json, not jsonb: the ledger hashes the exact text, and jsonb reorders keys. */
    doc: json('doc').$type<LedgerEvent>().notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.seq] }), index('events_type').on(t.roomId, t.type)],
);

/** Side documents kept apart from the room (a venue's folded state changes every few seconds and must not fight the room's writes). */
export const roomDocs = pgTable(
  'room_docs',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    doc: jsonb('doc').notNull(),
    /** bumped on every write: a versioned write lands only on the version it read (two servers never lose an update) */
    ver: integer('ver').notNull().default(1),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.kind] })],
);

/** The nonces of a venue's signed requests, kept until they could no longer be fresh: a replay is refused even after a
 *  restart or on another server. */
export const venueNonces = pgTable(
  'venue_nonces',
  {
    key: text('key').primaryKey(),
    until: bigint('until', { mode: 'number' }).notNull(),
  },
  (t) => [index('venue_nonces_until').on(t.until)],
);

/** The Paper engine's journal: every change to a live room's accounts (fills, brackets, locks, round starts and ends),
 *  append-only and hash-chained like the ledger. It is private (a player's trades are never shown to another person);
 *  with the latest snapshot (room_docs kind "engine") it rebuilds a room after a restart. */
export const engineOps = pgTable(
  'engine_ops',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    n: integer('n').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
    kind: text('kind').notNull(),
    doc: json('doc').notNull(),
    prev: text('prev').notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.n] })],
);

/** What an operator did in the admin area (end a room, resend a pass, evict an engine): append-only, who and when. */
export const adminAudit = pgTable(
  'admin_audit',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    at: bigint('at', { mode: 'number' }).notNull(),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    target: text('target').notNull(),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [index('admin_audit_at').on(t.at)],
);

/** The server's own numbers, sampled every 15 s for the admin graphs; kept seven days so a restart does not empty them. */
export const adminMetrics = pgTable('admin_metrics', {
  t: bigint('t', { mode: 'number' }).primaryKey(),
  heapMb: integer('heap_mb').notNull(),
  rssMb: integer('rss_mb').notNull(),
  loopP99Ms: real('loop_p99_ms').notNull(),
  sockets: integer('sockets').notNull(),
  rooms: integer('rooms').notNull(),
});
