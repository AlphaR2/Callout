// The tables. A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { LedgerEvent, Room, RoomResult } from '@earnduel/contract';

/** raw bytes (postgres-js hands back a Buffer, PGlite a Uint8Array) */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => 'bytea',
  toDriver: (v) => v,
  fromDriver: (v) => Buffer.from(v),
});

export const rooms = pgTable(
  'rooms',
  {
    id: text('id').primaryKey(),
    doc: jsonb('doc').$type<Room>().notNull(),
    ver: integer('ver').notNull().default(1),
    state: text('state').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (t) => [index('rooms_created_at').on(t.createdAt)],
);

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
/** The admin area's accounts beyond the super admin (who lives in the server settings, ADMIN_EMAIL and its passcode hash).
 *  The super admin invites an address; the person sets their own passcode from the invite link. Only hashes are kept: the
 *  passcode's (scrypt) and the invite token's (SHA-256). A session issued before `sessions_since` is refused, which is how
 *  "end their sessions", a disable and a passcode change take effect at once. */
export const adminAccounts = pgTable('admin_accounts', {
  /** lower-case */
  email: text('email').primaryKey(),
  role: text('role').$type<'super' | 'admin' | 'analyst'>().notNull().default('admin'),
  passcodeHash: text('passcode_hash'),
  inviteHash: text('invite_hash'),
  inviteExpiresAt: bigint('invite_expires_at', { mode: 'number' }),
  addedBy: text('added_by').notNull(),
  addedAt: bigint('added_at', { mode: 'number' }).notNull(),
  disabledAt: bigint('disabled_at', { mode: 'number' }),
  sessionsSince: bigint('sessions_since', { mode: 'number' }).notNull().default(0),
  lastLoginAt: bigint('last_login_at', { mode: 'number' }),
});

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

/** One email address, one account: unique as written and unique whatever its case (Ada@x.com is ada@x.com). Emails are
 *  stored lower-case (modules/users/auth.ts); the database refuses a second account for the same address regardless. */
export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_lower').on(sql`lower(${t.email})`), index('users_created_at').on(t.createdAt)],
);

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
export const profiles = pgTable(
  'profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** lower-case, unique, the address of their profile (/u/<handle>) */
    handle: text('handle').unique(),
    displayName: text('display_name').notNull(),
    bio: text('bio').notNull().default(''),
    links: jsonb('links').$type<Record<string, string>>().notNull().default({}),
    privacy: text('privacy').$type<'public' | 'private'>().notNull().default('public'),
    /** who may call this person out: people they follow or who follow them · anyone · no one */
    callouts: text('callouts').$type<'connections' | 'anyone' | 'off'>().notNull().default('connections'),
    notify: jsonb('notify').$type<Record<string, boolean>>().notNull().default({}),
    /** when they said they are 18 or over, and accepted the terms (ms); null until onboarding is done */
    adultAt: bigint('adult_at', { mode: 'number' }),
    termsAt: bigint('terms_at', { mode: 'number' }),
    /** where they first came from (a tag in the link they arrived by: ?src=, utm_source, or the site that sent them); set once,
     *  the first time the browser tells us after sign-in. Null: not known. Only ever counted in the admin area, never shown. */
    signupSource: text('signup_source'),
    /** who sent them: the user whose ?ref= link they arrived by (set once, never themselves) */
    invitedBy: text('invited_by'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  /* one handle, one profile, whatever its case (handles are stored lower-case by modules/users) */
  (t) => [uniqueIndex('profiles_handle_lower').on(sql`lower(${t.handle})`)],
);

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

/* ---------------- scoring (modules/scoring) ---------------- */
// Everything below the `results` table is derived from it: any rating, point or badge can be rebuilt by replaying the
// results in order (scoring `recompute`). `results` is what a finished room said about each real person in it.

/** One real person's finish in one room. Seats with no account, and simulated seats, have no row. */
export const results = pgTable(
  'results',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seat: text('seat').notNull(),
    roomName: text('room_name').notNull(),
    /** when the room ended (ms): the order results are replayed in */
    at: bigint('at', { mode: 'number' }).notNull(),
    /** hosted · callout · solo */
    mode: text('mode').notNull().default('hosted'),
    /** the seat's place among every player in the room, simulated seats included (1 = champion) */
    finish: integer('finish').notNull(),
    /** how many players the room had (the denominator of "3rd of 8") */
    players: integer('players').notNull(),
    /** the deepest stage reached: heat, semi or final */
    stage: text('stage').notNull().default('heat'),
    /** realised profit after fees in that stage's round */
    net: real('net').notNull().default(0),
    openPct: real('open_pct'),
    dq: boolean('dq').notNull().default(false),
    /** how the seat traded in that round (null for rounds scored before these were kept): return on the starting balance and
     *  the deepest fall from its peak, in per cent; closing fills, and how many made money; whether it hit the drawdown lock */
    retPct: real('ret_pct'),
    ddPct: real('dd_pct'),
    fills: integer('fills'),
    wins: integer('wins'),
    losses: integer('losses'),
    locked: boolean('locked').notNull().default(false),
    voidedAt: bigint('voided_at', { mode: 'number' }),
    voidedBy: text('voided_by'),
    voidWhy: text('void_why'),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index('results_user').on(t.userId, t.at),
    index('results_at').on(t.at, t.roomId),
  ],
);

/** A person's skill rating (OpenSkill: mean mu, uncertainty sigma) and record. Rebuilt from `results`. */
export const ratings = pgTable('ratings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mu: real('mu').notNull(),
  sigma: real('sigma').notNull(),
  /** contests against 2 or more real people: what the rating has seen */
  rated: integer('rated').notNull().default(0),
  contests: integer('contests').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  podiums: integer('podiums').notNull().default(0),
  /** when they last played a rated contest (ms): idle time raises sigma */
  lastAt: bigint('last_at', { mode: 'number' }),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/** Six-week seasons. Rows are made as results land in them. 0 is everything before the first season. */
export const seasons = pgTable('seasons', {
  id: integer('id').primaryKey(),
  startsAt: bigint('starts_at', { mode: 'number' }).notNull(),
  endsAt: bigint('ends_at', { mode: 'number' }).notNull(),
});

export const seasonPoints = pgTable(
  'season_points',
  {
    season: integer('season')
      .notNull()
      .references(() => seasons.id),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    points: real('points').notNull().default(0),
    contests: integer('contests').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.season, t.userId] }), index('season_points_rank').on(t.season, t.points)],
);

/** Badges a person holds. `score`: awarded by the scoring engine (rebuilt with it). `admin`: granted by an operator
 *  (verified creator, partner; audited in admin_audit), never touched by a rebuild. */
export const userBadges = pgTable(
  'user_badges',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badge: text('badge').notNull(),
    source: text('source').$type<'score' | 'admin'>().notNull().default('score'),
    roomId: text('room_id'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badge] })],
);

/** What an admin let a person do beyond the defaults (contract GRANTS): 'broadcast', a live public stream of their battles.
 *  Who granted it, when and why are kept with it; taking it away deletes the row (the audit list keeps the history). */
export const userGrants = pgTable(
  'user_grants',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    grant: text('grant').notNull(),
    grantedBy: text('granted_by').notNull(),
    note: text('note').notNull().default(''),
    at: bigint('at', { mode: 'number' }).notNull(),
    /** broadcast: this person's monthly limit in recorder minutes (null: the server's default, ED_BROADCAST_MONTHLY_MIN) */
    limitMin: integer('limit_min'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.grant] }), index('user_grants_grant').on(t.grant, t.at)],
);

/** What an admin wrote about a person, for the next admin (the admin area's person sheet). Private to admins; append-only. */
export const adminNotes = pgTable(
  'admin_notes',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
    by: text('by').notNull(),
    text: text('text').notNull(),
  },
  (t) => [index('admin_notes_user').on(t.userId, t.at)],
);

/** One row per person per day (UTC, counted from 1970) they used the app signed in. Written at most once a day per person (an
 *  insert that does nothing when it is there). It is what "daily/weekly/monthly active" and "came back" are counted from; it
 *  says nothing about what they did. */
export const activeDays = pgTable(
  'active_days',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: integer('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] }), index('active_days_day').on(t.day)],
);

/** Visits to the public pages, as counters only: nothing that identifies a visitor is kept. `views` counts page loads; `visitors`
 *  counts the loads that were the first of the day on that browser (the browser says so itself), so it is "about how many
 *  different browsers". `path` is one of a fixed list of page kinds, never a real address (those can carry secrets). */
export const siteHits = pgTable(
  'site_hits',
  {
    /** YYYY-MM-DD (UTC) */
    day: text('day').notNull(),
    path: text('path').notNull(),
    src: text('src').notNull(),
    views: integer('views').notNull().default(0),
    visitors: integer('visitors').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path, t.src] })],
);

/** Every change the scoring engine made, in order: why a rating, a point total or a badge is what it is. Rebuilt with
 *  the rest (a rebuild replays the results and writes these again). */
export const scoreEvents = pgTable(
  'score_events',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    at: bigint('at', { mode: 'number' }).notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roomId: text('room_id'),
    /** rating · points · badge */
    kind: text('kind').notNull(),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [index('score_events_user').on(t.userId, t.at), index('score_events_room').on(t.roomId)],
);

/* ---------------- profiles beyond the basics (modules/users) ---------------- */

/** a picture, resized on the server (256×256 WebP); served at /v1/avatars/<user id> */
export const avatars = pgTable('avatars', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  data: bytea('data').notNull(),
  type: text('type').notNull().default('image/webp'),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/** Sponsor logos a host uploaded (a room's sponsor points at one by its address). Fitted inside 600×240 as PNG, so a
 *  transparent logo stays transparent on air. Kept when the uploader's account goes: rooms still show them. */
export const logos = pgTable('logos', {
  id: text('id').primaryKey(),
  owner: text('owner').references(() => users.id, { onDelete: 'set null' }),
  data: bytea('data').notNull(),
  type: text('type').notNull().default('image/png'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

/** who follows whom. A person never follows themselves (the service refuses it). */
export const follows = pgTable(
  'follows',
  {
    follower: text('follower')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followee: text('followee')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.follower, t.followee] }),
    index('follows_followee').on(t.followee),
    index('follows_at').on(t.at),
  ],
);

/* ---------------- callouts, notifications, play (modules/social, modules/play) ---------------- */

/** Which kind of play a room was, when it was not a plain hosted show (a callout, a solo session). Scoring reads it (`results.mode`). */
export const plays = pgTable(
  'plays',
  {
    roomId: text('room_id')
      .primaryKey()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    /** who started it */
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** callout · solo */
    mode: text('mode').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('plays_user').on(t.userId, t.mode, t.at)],
);

/** One person challenges another to a duel. The room is made when they accept. */
export const callouts = pgTable(
  'callouts',
  {
    id: text('id').primaryKey(),
    challenger: text('challenger')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** open · accepted · live · done · declined · cancelled · expired */
    state: text('state').notNull(),
    roundMin: integer('round_min').notNull(),
    /** Easy or Hard (see roomMode in the contract): the room it makes plays by it */
    mode: text('mode').$type<'easy' | 'hard'>().notNull().default('easy'),
    /** the challenger chose to broadcast the battle (they had broadcast access then; it is checked again at Go live) */
    broadcast: boolean('broadcast').notNull().default(false),
    /** now: as soon as it is accepted · at: at `startAt` */
    when: text('when').$type<'now' | 'at'>().notNull(),
    /** when it starts (ms): the time proposed, or the moment it was accepted for "now" */
    startAt: bigint('start_at', { mode: 'number' }),
    roomId: text('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    rematchOf: text('rematch_of'),
    /** the person who won (a user id), once it is done */
    winner: text('winner'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
    /** an unanswered callout ends here */
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    remindedAt: bigint('reminded_at', { mode: 'number' }),
    liveAt: bigint('live_at', { mode: 'number' }),
    endedAt: bigint('ended_at', { mode: 'number' }),
  },
  (t) => [
    index('callouts_challenger').on(t.challenger, t.createdAt),
    index('callouts_state').on(t.state, t.expiresAt),
    index('callouts_room').on(t.roomId),
    index('callouts_created_at').on(t.createdAt),
  ],
);

/** Everyone in a callout, the challenger too (state accepted from the start). */
export const calloutPlayers = pgTable(
  'callout_players',
  {
    calloutId: text('callout_id')
      .notNull()
      .references(() => callouts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** invited · accepted · declined · played · no_show */
    state: text('state').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.calloutId, t.userId] }), index('callout_players_user').on(t.userId, t.state)],
);

/** What was answered, in order: accept or decline. */
export const calloutReplies = pgTable(
  'callout_replies',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    calloutId: text('callout_id')
      .notNull()
      .references(() => callouts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    note: text('note').notNull().default(''),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('callout_replies_callout').on(t.calloutId, t.at)],
);

/** Said in the app and, for a person's own events, by email. The words are written when the event happens. */
export const notifications = pgTable(
  'notifications',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    /** where it leads: a path on this site */
    href: text('href').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
    readAt: bigint('read_at', { mode: 'number' }),
  },
  (t) => [index('notifications_user').on(t.userId, t.at)],
);

/** Someone who may not call a person out, and whom that person does not see. Blocking also unfollows both ways. */
export const blocks = pgTable(
  'blocks',
  {
    blocker: text('blocker')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blocked: text('blocked')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.blocker, t.blocked] }), index('blocks_blocked').on(t.blocked)],
);

/** What a person reported: a callout or a profile. The operator reads and settles them. */
export const reports = pgTable(
  'reports',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    at: bigint('at', { mode: 'number' }).notNull(),
    reporter: text('reporter').references(() => users.id, { onDelete: 'set null' }),
    /** callout · profile */
    kind: text('kind').notNull(),
    /** the callout id, or the handle */
    target: text('target').notNull(),
    why: text('why').notNull(),
    /** open · dismissed · actioned */
    state: text('state').notNull().default('open'),
    resolvedBy: text('resolved_by'),
    resolvedAt: bigint('resolved_at', { mode: 'number' }),
    note: text('note'),
  },
  (t) => [index('reports_state').on(t.state, t.at)],
);

/* ---------------- the streak (modules/play) ---------------- */

/** A day (UTC, counted from 1970) on which a person played: any room with other people, or a solo session. The scoring
 *  engine writes these from the results (a rebuild writes them again). */
export const streakDays = pgTable(
  'streak_days',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: integer('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** The markets' price history as this server saw it on the live book: one row a market a minute (the mid's open, high,
 *  low and close), kept 7 days. Recorded all the time, show or no show, so a desk's chart has hours behind it (only from
 *  the live book: rehearsal prices are never recorded). */
export const marketCandles = pgTable(
  'market_candles',
  {
    sym: text('sym').notNull(),
    /** the minute's start, ms */
    t: bigint('t', { mode: 'number' }).notNull(),
    o: doublePrecision('o').notNull(),
    h: doublePrecision('h').notNull(),
    l: doublePrecision('l').notNull(),
    c: doublePrecision('c').notNull(),
  },
  (x) => [primaryKey({ columns: [x.sym, x.t] })],
);

/** A show's final result, frozen when it is first published (modules/predictions/results.ts): the page and the JSON that a
 *  prediction market names as its source of truth. A later void of a score never changes it. */
export const roomResults = pgTable('room_results', {
  roomId: text('room_id')
    .primaryKey()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  doc: jsonb('doc').$type<RoomResult>().notNull(),
  /** the result as a compact JWS, when the server has a result key */
  jws: text('jws'),
  kid: text('kid'),
  publishedAt: bigint('published_at', { mode: 'number' }).notNull(),
});

/** A Solana wallet linked to an account by signing a message with it: one wallet belongs to one account, and an account
 *  has one wallet. Prediction markets build transactions for a linked wallet only. */
export const wallets = pgTable(
  'wallets',
  {
    address: text('address').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    linkedAt: bigint('linked_at', { mode: 'number' }).notNull(),
  },
  (t) => [uniqueIndex('wallets_user_idx').on(t.userId)],
);

/** A message a person was asked to sign to link a wallet: used once, expires in minutes. */
export const walletChallenges = pgTable('wallet_challenges', {
  nonce: text('nonce').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  address: text('address').notNull(),
  message: text('message').notNull(),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
});

/** A prediction market on a duel, on Panta. One per question (`key`): the first spectator to ask it creates and pays for it,
 *  everyone else bets on it. Times are Unix seconds, as Panta takes them; money is USDC base units (6 decimals) as text. */
export const predictionMarkets = pgTable(
  'prediction_markets',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    /** room|template|subject|other|n: the question, so it is asked once */
    key: text('key').notNull(),
    template: text('template').notNull(),
    subject: text('subject').notNull(),
    other: text('other'),
    n: integer('n'),
    creatorId: text('creator_id').references(() => users.id, { onDelete: 'set null' }),
    creatorWallet: text('creator_wallet').notNull(),
    title: text('title').notNull(),
    question: text('question').notNull(),
    rule: text('rule').notNull(),
    sources: jsonb('sources').$type<string[]>().notNull(),
    /** the cover's public address on Panta's image host (the market pass, or the plain one when that could not be uploaded) */
    imageUrl: text('image_url'),
    marketType: text('market_type').notNull(),
    startTime: bigint('start_time', { mode: 'number' }).notNull(),
    endTime: bigint('end_time', { mode: 'number' }).notNull(),
    resolutionTime: bigint('resolution_time', { mode: 'number' }).notNull(),
    /** quoted → built → registered (on Panta), or failed */
    state: text('state').notNull(),
    pantaCreateId: text('panta_create_id'),
    /** the signature of the create transaction, kept as soon as the browser reports it: if the tab closes before Panta is
     *  told, the minute sweep tells it (Panta's create session lasts about 5 minutes) */
    signature: text('signature'),
    pantaId: text('panta_id'),
    feeUsdc: text('fee_usdc'),
    /** read from Panta by the sync job */
    phase: text('phase'),
    yesPrice: text('yes_price'),
    noPrice: text('no_price'),
    volumeUsdc: text('volume_usdc'),
    primaryEndsAt: bigint('primary_ends_at', { mode: 'number' }),
    outcome: text('outcome'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
    syncedAt: bigint('synced_at', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('prediction_markets_key_idx').on(t.key),
    uniqueIndex('prediction_markets_panta_idx').on(t.pantaId),
    index('prediction_markets_room_idx').on(t.roomId),
  ],
);

/** Small values the server keeps for itself, by name (the plain market cover's address, uploaded once). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/** A buy on a market, from the quote to Panta's confirmation. */
export const predictionOrders = pgTable(
  'prediction_orders',
  {
    id: text('id').primaryKey(),
    marketId: text('market_id')
      .notNull()
      .references(() => predictionMarkets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    wallet: text('wallet').notNull(),
    side: text('side').notNull(),
    amountUsdc: text('amount_usdc').notNull(),
    pantaOrderId: text('panta_order_id'),
    expectedShares: text('expected_shares'),
    feeUsdc: text('fee_usdc'),
    signature: text('signature'),
    /** built → submitted → confirmed, or failed or expired */
    status: text('status').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (t) => [index('prediction_orders_user_idx').on(t.userId)],
);
