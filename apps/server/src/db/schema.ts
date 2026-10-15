// The tables. A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
import {
  bigint,
  boolean,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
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

/* ---------------- people (modules/users) ---------------- */
// Better Auth's four tables, in its own shape (its Drizzle adapter reads and writes them). A user's id is an EarnDuel id
// (ed_…, made by modules/users/auth.ts), so it fills a room's `host` and a pass's `person` as it is.

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** the cookie's value is signed; this is what it names */
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [index('sessions_user').on(t.userId)],
);

/** one row per way a user signs in: Google, or their email code */
export const accounts = pgTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('accounts_user').on(t.userId)],
);

/** sign-in codes and OAuth state, short-lived */
export const verifications = pgTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('verifications_identifier').on(t.identifier)],
);

/** What a user shows of themselves. Made with the user; `handle` is null until they choose one (first sign-in). */
export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** lower-case, unique, the address of their profile (/u/<handle>) */
  handle: text('handle').unique(),
  displayName: text('display_name').notNull(),
  bio: text('bio').notNull().default(''),
  links: jsonb('links').$type<Record<string, string>>().notNull().default({}),
  privacy: text('privacy').$type<'public' | 'private'>().notNull().default('public'),
  notify: jsonb('notify').$type<Record<string, boolean>>().notNull().default({}),
  /** when they said they are 18 or over, and accepted the terms (ms); null until onboarding is done */
  adultAt: bigint('adult_at', { mode: 'number' }),
  termsAt: bigint('terms_at', { mode: 'number' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/** Who was in which room: the host, and every seat whose pass is linked to a user. Rooms are documents; this is how a
 *  person's rooms are found without reading every one. Deleting a user removes their rows (the room keeps an id that no
 *  longer leads anywhere). */
export const roomPeople = pgTable(
  'room_people',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'host' | 'seat'>().notNull(),
    /** the seat code, or the pass id before a seat is given */
    seat: text('seat'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.userId, t.role] }), index('room_people_user').on(t.userId, t.at)],
);
