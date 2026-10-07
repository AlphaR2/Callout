// The tables. A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
import { bigint, index, integer, json, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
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
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.kind] })],
);

/* ---- Track A · M2 ---- */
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
/* ---- end Track A · M2 ---- */
