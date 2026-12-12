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

/** Shows an admin took off the public Live lists (one row per room, gone when unhidden). The show itself is untouched: it keeps
 *  running and its own people keep their pages. Who hid it, when and why; the audit list keeps the history. */
export const liveHides = pgTable('live_hides', {
  roomId: text('room_id')
    .primaryKey()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  by: text('by').notNull(),
  why: text('why').notNull(),
  at: bigint('at', { mode: 'number' }).notNull(),
});

/** People an admin took off the public boards (one row per person, gone when put back). Boards only: their results, points
 *  and profile are untouched. */
export const boardExclusions = pgTable('board_exclusions', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  by: text('by').notNull(),
  why: text('why').notNull(),
  at: bigint('at', { mode: 'number' }).notNull(),
});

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
    /** what traded in it, in the market's base unit: from the history source (Hyperliquid), 0 until it has filled it
     *  (our own record is the book's mid, which has no volume) */
    v: doublePrecision('v').notNull().default(0),
  },
  (x) => [primaryKey({ columns: [x.sym, x.t] })],
);

/** Each market's hours, folded from its minutes as they are written and kept for good (the 1H, 4H and 1D charts; about
 *  9,000 rows a market a year). Only the live book is recorded, as for the minutes. */
export const marketHours = pgTable(
  'market_hours',
  {
    sym: text('sym').notNull(),
    /** the hour's start, ms */
    t: bigint('t', { mode: 'number' }).notNull(),
    o: doublePrecision('o').notNull(),
    h: doublePrecision('h').notNull(),
    l: doublePrecision('l').notNull(),
    c: doublePrecision('c').notNull(),
    /** what traded in it, in the market's base unit: from the history source (Hyperliquid), 0 until it has filled it
     *  (our own record is the book's mid, which has no volume) */
    v: doublePrecision('v').notNull().default(0),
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
    /** connected (their own, by a signed message) or created (made by a wallet provider for them) */
    kind: text('kind').notNull().default('connected'),
    provider: text('provider').notNull().default('other'),
    /** the provider's id for the person, for a created wallet */
    providerUserId: text('provider_user_id'),
  },
  (t) => [uniqueIndex('wallets_user_idx').on(t.userId)],
);

/** Every wallet put on or taken off an account. */
export const walletEvents = pgTable(
  'wallet_events',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    address: text('address').notNull(),
    kind: text('kind').notNull(),
    provider: text('provider').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('wallet_events_user_idx').on(t.userId, t.at)],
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

/** The paper desk's journal (seam 2 of the Callout integration): every change to the everyday paper accounts, in order,
 *  hash-chained like a room's (`engine_ops`). With the latest saved state (`desk_state`) it rebuilds the desk after a
 *  restart; entries the saved state already holds are pruned after 7 days. Private: a person's trades are theirs. */
export const deskOps = pgTable('desk_ops', {
  n: integer('n').primaryKey(),
  at: bigint('at', { mode: 'number' }).notNull(),
  kind: text('kind').notNull(),
  doc: json('doc').notNull(),
  prev: text('prev').notNull(),
  hash: text('hash').notNull(),
});

/** The paper desk's saved state (one row): the engine's snapshot, the journal entry it holds up to, and that entry's hash
 *  (the chain goes on from it). */
export const deskState = pgTable('desk_state', {
  id: text('id').primaryKey(),
  at: bigint('at', { mode: 'number' }).notNull(),
  opN: integer('op_n').notNull(),
  hash: text('hash').notNull(),
  snapshot: json('snapshot').notNull(),
});

/** Each person's paper trades, open and closed (his Trade screen's positions and history). Written by the desk as trades
 *  open and close; a reset deletes the person's rows (his reset clears the history too). */
export const paperTrades = pgTable(
  'paper_trades',
  {
    /** the engine's trade id */
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sym: text('sym').notNull(),
    side: text('side').notNull(),
    lev: doublePrecision('lev').notNull(),
    margin: doublePrecision('margin').notNull(),
    qty: doublePrecision('qty').notNull(),
    entry: doublePrecision('entry').notNull(),
    meta: jsonb('meta').notNull(),
    openedAt: bigint('opened_at', { mode: 'number' }).notNull(),
    exit: doublePrecision('exit'),
    pnl: doublePrecision('pnl'),
    why: text('why'),
    closedAt: bigint('closed_at', { mode: 'number' }),
  },
  (t) => [index('paper_trades_user').on(t.userId, t.closedAt)],
);

/* ---------------- Callout points (seam 4): Edge, Rating, season points, coins ---------------- */

/** Every scored thing a person did, as his Edge log: a trade with a stop and a take, a call, a bout. A row is made when
 *  the thing starts (its line and whether it takes one of the day's three slots, `scored`) and settled when it ends
 *  (`edge`, and `sp`, its season points when fixed by place). Rating and season points are worked out from these rows. */
export const edgeItems = pgTable(
  'edge_items',
  {
    /** what it is, e.g. `trade:t12` */
    ref: text('ref').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    sub: text('sub'),
    /** the line it is scored on (trades and calls) */
    line: jsonb('line'),
    /** took one of the day's three slots; false: practice */
    scored: boolean('scored').notNull(),
    /** when it started (the slot's day) */
    startedAt: bigint('started_at', { mode: 'number' }).notNull(),
    edge: integer('edge'),
    /** luck (the Rating's margin) */
    lk: doublePrecision('lk'),
    /** season points fixed when it settled (bouts: by place); null: by Edge */
    sp: integer('sp'),
    settledAt: bigint('settled_at', { mode: 'number' }),
  },
  (t) => [
    index('edge_items_user').on(t.userId, t.settledAt),
    index('edge_items_slots').on(t.userId, t.kind, t.startedAt),
  ],
);

/** A person's coin wallet: the balance (the sum of the ledger, kept here so a spend is one checked update), the daily
 *  bonus streak, and what they own from the shop. */
export const coinWallets = pgTable('coin_wallets', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  balance: integer('balance').notNull().default(0),
  streak: integer('streak').notNull().default(0),
  /** the UTC day of the last daily bonus (taken or refused above the ceiling) */
  lastDay: integer('last_day'),
  owned: jsonb('owned').$type<Record<string, number>>().notNull().default({}),
});

/** Every coin that moved, append-only (docs/COINS.md). Since the books opened (5 Dec 2026) each row is one move between two
 *  accounts, `from` and `to`: a person (their user id), a system account (`treasury`, `rewards`, `play`, `burned`), a
 *  game's own account while it holds coins (`bout:<id>`, `call:<id>`, `market:<id>`), or, once, `genesis` (the 10B made)
 *  and `wallets` (the coins already in wallets at the opening). A row with a person on one side has `user_id` set and
 *  `amt` signed from their side (the wallet's view, as before); a row between accounts has no `user_id` and a positive
 *  `amt`. `flow`: source (paid out of Rewards or Play), sink (back to Play), transfer, fee. `of`: what it belongs to
 *  (`bout:<id>`, `call:<id>`, `market:<id>`, `shop:<item>`, `daily`, `signup`). Rows before the opening have no
 *  from, to or flow. A `ref` makes a move happen once (`signup`, `daily:<day>`; for rows between accounts, unique alone). */
export const coinLedger = pgTable(
  'coin_ledger',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    amt: bigint('amt', { mode: 'number' }).notNull(),
    /** tap (sign-up, daily) · prize · stake · burn · spend · pool · edge · fix (an operator's correction); between
     *  accounts: genesis · opening · topup · fee · burn · cover · result · close · seed · feeback */
    kind: text('kind').notNull(),
    label: text('label').notNull(),
    ref: text('ref'),
    at: bigint('at', { mode: 'number' }).notNull(),
    from: text('from_acct'),
    to: text('to_acct'),
    flow: text('flow'),
    of: text('of'),
  },
  (t) => [
    index('coin_ledger_user').on(t.userId, t.at),
    uniqueIndex('coin_ledger_once').on(t.userId, t.ref),
    uniqueIndex('coin_ledger_sys_once')
      .on(t.ref)
      .where(sql`${t.userId} is null`),
    index('coin_ledger_at').on(t.at),
    index('coin_ledger_from').on(t.from, t.at),
    index('coin_ledger_to').on(t.to, t.at),
  ],
);

/** Every account that is not a person's wallet, with its balance (the fast figure; the ledger is the record): the four
 *  system accounts and each game's own account (`bout:<id>`, `call:<id>`, `market:<id>`). A system account never goes
 *  below zero; Burned only grows. Wallets and these together always hold 10,000,000,000 coins. */
export const coinAccounts = pgTable('coin_accounts', {
  name: text('name').primaryKey(),
  /** system · game */
  kind: text('kind').notNull(),
  balance: bigint('balance', { mode: 'number' }).notNull().default(0),
  at: bigint('at', { mode: 'number' }).notNull(),
});

/** One row a week (its Monday, a UTC day number): what the Treasury topped the pools up with, and why. Written once by
 *  the Monday job; its key is what keeps a second run from topping up twice. */
export const coinWeeks = pgTable('coin_weeks', {
  monday: integer('monday').primaryKey(),
  at: bigint('at', { mode: 'number' }).notNull(),
  treasury: bigint('treasury', { mode: 'number' }).notNull(),
  rewardsNeed: bigint('rewards_need', { mode: 'number' }).notNull(),
  rewardsTop: bigint('rewards_top', { mode: 'number' }).notNull(),
  playBudget: bigint('play_budget', { mode: 'number' }).notNull(),
  playTop: bigint('play_top', { mode: 'number' }).notNull(),
});

/** The daily snapshot of the coins (docs/COINS.md section 6), one row a UTC day, with the coin index (section 5). Admin
 *  only. `data` holds the figures (supply per account, holders, spread, paid out, fees, burned, velocity, dormant). */
export const coinDays = pgTable('coin_days', {
  day: integer('day').primaryKey(),
  at: bigint('at', { mode: 'number' }).notNull(),
  index: doublePrecision('index').notNull(),
  data: jsonb('data').notNull(),
});

/* ---------------- Callout bouts (seam 5) ---------------- */

/** A bout: his format on a Paper room (one heat per round). `state`: lobby until the bell, live, done (placed and paid),
 *  cancelled (fewer than two seated at the start, or the host left before it: stakes back in full). */
export const bouts = pgTable(
  'bouts',
  {
    id: text('id').primaryKey(),
    hostId: text('host_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roomId: text('room_id').notNull(),
    title: text('title').notNull(),
    state: text('state').notNull(),
    solo: boolean('solo').notNull(),
    open: boolean('open').notNull(),
    market: text('market'),
    rounds: integer('rounds').notNull(),
    roundMin: integer('round_min').notNull(),
    seats: integer('seats').notNull(),
    startAt: bigint('start_at', { mode: 'number' }).notNull(),
    msg: text('msg').notNull(),
    stake: integer('stake').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    settledAt: bigint('settled_at', { mode: 'number' }),
    /** when everyone in the lobby was told the planned time had come (once; the creator still starts it) */
    nudgedAt: bigint('nudged_at', { mode: 'number' }),
    /** why it ended (BoutEnd): finished, host, admin, halt or fault; empty while it has not */
    endReason: text('end_reason'),
  },
  (t) => [index('bouts_state_start').on(t.state, t.startAt), index('bouts_room').on(t.roomId)],
);

/** Who is in a bout: the host, invited friends, players who took an open seat. Their seat and pass once seated; their
 *  stake once held; their place, Edge and coins once the bout is placed. `ip` is a hash of the address they joined from
 *  (the linked-seat rule for prizes; never shown). */
export const boutPlayers = pgTable(
  'bout_players',
  {
    boutId: text('bout_id')
      .notNull()
      .references(() => bouts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    host: boolean('host').notNull(),
    state: text('state').notNull(),
    seat: text('seat'),
    passId: text('pass_id'),
    ip: text('ip'),
    staked: integer('staked'),
    place: integer('place'),
    edge: integer('edge'),
    coins: integer('coins'),
    /** realised profit over the bout's rounds, dollars (once placed) */
    pnl: doublePrecision('pnl'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.boutId, t.userId] }), index('bout_players_user').on(t.userId, t.at)],
);

/* ---------------- Callout alerts and saved settings (seam 8) ---------------- */

/** His alerts, checked on the server. `rule` is his rule (packages/contract/src/alerts.ts); `fact` what happened. */
export const calloutAlerts = pgTable(
  'callout_alerts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    rule: jsonb('rule').notNull(),
    status: text('status').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    firedAt: bigint('fired_at', { mode: 'number' }),
    fact: text('fact'),
  },
  (t) => [index('callout_alerts_user').on(t.userId, t.status), index('callout_alerts_status').on(t.status)],
);

/** His saved settings, followed coins and analysts and what was seen (his `store`), on the person's profile. */
export const calloutPrefs = pgTable('callout_prefs', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

/* ---------------- Callout Live predictions (seam 6) ---------------- */

/** A yes-or-no question on a live round (his templates), its pools and its result. */
export const showMarkets = pgTable(
  'show_markets',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id').notNull(),
    heat: text('heat').notNull(),
    kind: text('kind').notNull(),
    q: text('q').notNull(),
    a: text('a'),
    b: text('b'),
    sym: text('sym'),
    strike: doublePrecision('strike'),
    status: text('status').notNull(),
    yes: doublePrecision('yes').notNull(),
    no: doublePrecision('no').notNull(),
    byUser: text('by_user'),
    byHandle: text('by_handle'),
    hist: jsonb('hist').$type<Array<[number, number]>>().notNull(),
    t0: bigint('t0', { mode: 'number' }).notNull(),
    settledAt: bigint('settled_at', { mode: 'number' }),
  },
  (t) => [index('show_markets_room').on(t.roomId, t.status)],
);

/** A person's coins on one side of a question, and what it paid. */
export const showBets = pgTable(
  'show_bets',
  {
    marketId: text('market_id')
      .notNull()
      .references(() => showMarkets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    side: text('side').notNull(),
    amt: integer('amt').notNull(),
    paid: integer('paid'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.marketId, t.userId] })],
);

/* ---------------- Callout analysts' calls (seam 3) ---------------- */

/** A call an analyst posted from their paper trade, and how it settled. */
export const calls = pgTable(
  'calls',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** the paper trade it was made from */
    tradeId: text('trade_id').notNull(),
    sym: text('sym').notNull(),
    side: text('side').notNull(),
    tf: text('tf').notNull(),
    entry: doublePrecision('entry').notNull(),
    tp: doublePrecision('tp').notNull(),
    sl: doublePrecision('sl').notNull(),
    /** the line it is scored on: the trade's own when it had a stop and a take, else from the price at posting */
    line: jsonb('line').$type<{ entry: number; tp: number; sl: number }>().notNull(),
    text: text('text').notNull(),
    dur: doublePrecision('dur').notNull().default(0),
    status: text('status').notNull(),
    result: doublePrecision('result'),
    exit: doublePrecision('exit'),
    edge: integer('edge'),
    stake: integer('stake').notNull().default(0),
    stakePaid: integer('stake_paid'),
    /** the house's seed and the players' coins on each side of its pool */
    back: integer('back').notNull(),
    fade: integer('fade').notNull(),
    listens: integer('listens').notNull().default(0),
    copies: integer('copies').notNull().default(0),
    t0: bigint('t0', { mode: 'number' }).notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    closedAt: bigint('closed_at', { mode: 'number' }),
    /** when its coins were paid (stake and pool); null until then, so a restart finishes the job */
    paidAt: bigint('paid_at', { mode: 'number' }),
    /** once settled: whether Zuby's forecast at the entry pointed the way the price went (seam 7); null: too little history */
    krRight: boolean('kr_right'),
  },
  (t) => [
    index('calls_open').on(t.status, t.sym),
    index('calls_user').on(t.userId, t.t0),
    /* one call per trade, held by the database: two quick posts of the same trade never make two calls */
    uniqueIndex('calls_trade').on(t.tradeId),
  ],
);

/** A call's voice clip: uploaded first, then attached when the call is posted (an unattached one is dropped after an hour). */
export const callClips = pgTable(
  'call_clips',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    callId: text('call_id').references(() => calls.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    dur: doublePrecision('dur').notNull(),
    data: bytea('data').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  /* a call's clip is found by its call (each play), at most one a call */
  (t) => [uniqueIndex('call_clips_call').on(t.callId)],
);

/** Coins on one side of a call's pool, and what they paid. */
export const callPoolBets = pgTable(
  'call_pool_bets',
  {
    callId: text('call_id')
      .notNull()
      .references(() => calls.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    side: text('side').notNull(),
    amt: integer('amt').notNull(),
    paid: integer('paid'),
    /** a hash of the network address it came from (coin rule 7: linked accounts never take opposite sides) */
    ip: text('ip'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.callId, t.userId] })],
);

/** Who played a call (each person counts once). */
export const callListens = pgTable(
  'call_listens',
  {
    callId: text('call_id')
      .notNull()
      .references(() => calls.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.callId, t.userId] })],
);

/** A comment under a call (his reel's comments). */
export const callComments = pgTable(
  'call_comments',
  {
    id: text('id').primaryKey(),
    callId: text('call_id')
      .notNull()
      .references(() => calls.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [
    index('call_comments_call').on(t.callId, t.at),
    /* the one-comment-every-two-seconds check reads a person's latest */
    index('call_comments_user').on(t.userId, t.at),
  ],
);

/* ---------------- Live chat (Callout, 28 Nov 2026; modules/chat) ---------------- */

/** A room's chat: real people's lines (a show, a hosted show or a bout). The room stays a jsonb document, so no key to it. */
export const roomChat = pgTable(
  'room_chat',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [
    index('room_chat_room').on(t.roomId, t.at),
    /* the one-line-every-two-seconds check reads a person's latest */
    index('room_chat_user').on(t.userId, t.at),
  ],
);

/* ---------------- Share links (Callout, 28 Nov 2026; modules/shares) ---------------- */

/** What was shared, as it stood then (a trade, a session), or which call (its page reads it fresh). */
export const shares = pgTable(
  'shares',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    ref: text('ref').notNull(),
    card: jsonb('card').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('shares_ref').on(t.userId, t.kind, t.ref)],
);

/* ---------------- Zuby (seam 7 of the Callout integration) ---------------- */

/** Zuby's graded forecasts: each listed market's 1-minute forecast, made from the candle starting at `t` and graded 24
 *  candles later. A day's first three are scored for its Rating (`edge`, `lk`) and kept 180 days; the rest, 7 days. */
export const zubyGrades = pgTable(
  'zuby_grades',
  {
    sym: text('sym').notNull(),
    tf: text('tf').notNull(),
    t: bigint('t', { mode: 'number' }).notNull(),
    pred: doublePrecision('pred').notNull(),
    act: doublePrecision('act').notNull(),
    hit: boolean('hit').notNull(),
    gradedAt: bigint('graded_at', { mode: 'number' }).notNull(),
    scored: boolean('scored').notNull().default(false),
    edge: integer('edge'),
    lk: doublePrecision('lk'),
  },
  (t) => [primaryKey({ columns: [t.sym, t.tf, t.t] }), index('zuby_grades_at').on(t.gradedAt)],
);

/** A fade: a paper trade opened against Zuby's forecast, decided after 24 candles of its timeframe or when it closes. */
export const zubyDuels = pgTable(
  'zuby_duels',
  {
    tradeId: text('trade_id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sym: text('sym').notNull(),
    tf: text('tf').notNull(),
    /** the move the forecast saw, in percent */
    chg: doublePrecision('chg').notNull(),
    openedAt: bigint('opened_at', { mode: 'number' }).notNull(),
    decideAt: bigint('decide_at', { mode: 'number' }).notNull(),
    won: boolean('won'),
    pnl: doublePrecision('pnl'),
    decidedAt: bigint('decided_at', { mode: 'number' }),
  },
  (t) => [index('zuby_duels_open').on(t.decidedAt, t.decideAt), index('zuby_duels_user').on(t.userId, t.decidedAt)],
);

/** Zuby's ghost in a Live room's round: its own call on the room's market at 10×, scored at the bell by his formula. */
export const zubyGhosts = pgTable(
  'zuby_ghosts',
  {
    roomId: text('room_id').notNull(),
    heat: text('heat').notNull(),
    round: integer('round').notNull(),
    sym: text('sym').notNull(),
    side: text('side').notNull(),
    entry: doublePrecision('entry').notNull(),
    sc: integer('sc'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.heat, t.round] })],
);

/** The markets priced by CoinGecko (modules/databank): the tabs beside Perps. A market keeps its symbol for good, since
 *  trades and candles are filed under it; one that falls below the floors is closed to new trades, not removed. */
export const spotMarkets = pgTable('spot_markets', {
  sym: text('sym').primaryKey(),
  /** CoinGecko's id */
  id: text('id').notNull().unique(),
  name: text('name').notNull(),
  tab: text('tab').notNull(),
  dec: integer('dec').notNull(),
  open: boolean('open').notNull().default(true),
  /** its place in the tab, by market size */
  rank: integer('rank').notNull().default(0),
  price: doublePrecision('price'),
  mcap: doublePrecision('mcap'),
  vol24: doublePrecision('vol24'),
  /** the deepest on-chain pool, for minute candles: network and pool address; null: none found */
  network: text('network'),
  token: text('token'),
  pool: text('pool'),
  /** when its chart history was fetched, ms; null: not yet */
  historyAt: bigint('history_at', { mode: 'number' }),
  refreshedAt: bigint('refreshed_at', { mode: 'number' }).notNull(),
});

/** The Nigerian stocks (modules/ngx): the NGX equity tab, priced in naira. Kept apart from spot_markets so the CoinGecko
 *  refresh never closes one. A stock keeps its ticker for good, since trades and candles are filed under it; one NGX stops
 *  listing is closed to new trades, not removed. */
export const ngxMarkets = pgTable('ngx_markets', {
  sym: text('sym').primaryKey(),
  name: text('name').notNull(),
  board: text('board'),
  sector: text('sector'),
  dec: integer('dec').notNull(),
  open: boolean('open').notNull().default(true),
  /** its place in the tab, by market value */
  rank: integer('rank').notNull().default(0),
  price: doublePrecision('price'),
  mcap: doublePrecision('mcap'),
  /** shares traded on the day of the last read */
  volume: doublePrecision('volume'),
  tradeDate: text('trade_date'),
  /** when its daily history was fetched, ms; null: not yet */
  historyAt: bigint('history_at', { mode: 'number' }),
  refreshedAt: bigint('refreshed_at', { mode: 'number' }).notNull(),
});

/** The markets whose page somebody opened lately: only their holders and traders are read hourly (modules/marketdesk). */
export const deskWatch = pgTable('desk_watch', {
  sym: text('sym').primaryKey(),
  viewedAt: bigint('viewed_at', { mode: 'number' }).notNull(),
  network: text('network').notNull(),
  token: text('token').notNull(),
});

/** One hourly reading of a token's largest holders and most profitable traders: what "since yesterday" is measured
 *  against. Kept eight days. */
export const deskSnapshots = pgTable(
  'desk_snapshots',
  {
    sym: text('sym').notNull(),
    t: bigint('t', { mode: 'number' }).notNull(),
    holders: jsonb('holders').notNull(),
    traders: jsonb('traders').notNull(),
  },
  (t) => [primaryKey({ columns: [t.sym, t.t] })],
);

/* ---------------- coin predictions (modules/pmarkets) ---------------- */

/** One yes-or-no question and the house's pm-AMM pool behind it. */
export const pmarkets = pgTable(
  'pmarkets',
  {
    id: text('id').primaryKey(),
    /** what opened it, once: `r:<room>:<heat>:<round>:<n>` or `m:<sym>:<end>` */
    key: text('key').notNull(),
    kind: text('kind').notNull(),
    currency: text('currency').notNull().default('coins'),
    question: text('question').notNull(),
    rule: text('rule').notNull(),
    roomId: text('room_id'),
    heat: text('heat'),
    round: integer('round'),
    sym: text('sym'),
    strike: doublePrecision('strike'),
    /** the seats asked about */
    seatA: text('seat_a'),
    seatB: text('seat_b'),
    /** open · yes · no · void */
    status: text('status').notNull().default('open'),
    openedAt: bigint('opened_at', { mode: 'number' }).notNull(),
    closesAt: bigint('closes_at', { mode: 'number' }).notNull(),
    settlesAt: bigint('settles_at', { mode: 'number' }).notNull(),
    /** the round's clock is stopped since */
    heldAt: bigint('held_at', { mode: 'number' }),
    /** the pool on the curve, the house's own shares beside it, and when it was last decayed */
    x: doublePrecision('x').notNull(),
    y: doublePrecision('y').notNull(),
    l: doublePrecision('l').notNull(),
    spareYes: doublePrecision('spare_yes').notNull(),
    spareNo: doublePrecision('spare_no').notNull(),
    decayedAt: bigint('decayed_at', { mode: 'number' }).notNull(),
    /** the house's seed, the coins the market holds, the fees taken and the coins traded */
    seed: integer('seed').notNull(),
    pot: integer('pot').notNull(),
    fees: integer('fees').notNull().default(0),
    volume: integer('volume').notNull().default(0),
    /** [time, price of YES in cents] */
    hist: jsonb('hist').$type<Array<[number, number]>>().notNull(),
    resolvedAt: bigint('resolved_at', { mode: 'number' }),
    resolvedPrice: doublePrecision('resolved_price'),
    voidWhy: text('void_why'),
    /** coins that went back to the house at the end */
    returned: integer('returned'),
    /** the same question in the other currency */
    twin: text('twin'),
    /** the call asked about (kind call) */
    callId: text('call_id'),
  },
  (t) => [
    uniqueIndex('pmarkets_key').on(t.key),
    index('pmarkets_status').on(t.status, t.settlesAt),
    index('pmarkets_room').on(t.roomId),
  ],
);

/** What a person holds on a market: one side, and what they put in and took out. */
export const pmarketPositions = pgTable(
  'pmarket_positions',
  {
    marketId: text('market_id')
      .notNull()
      .references(() => pmarkets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    side: text('side').notNull(),
    shares: doublePrecision('shares').notNull(),
    /** coins spent buying (fees included), coins received selling, fees paid */
    paid: integer('paid').notNull(),
    got: integer('got').notNull().default(0),
    fees: integer('fees').notNull().default(0),
    /** the address bought from, hashed: two accounts at one address cannot hold opposite sides */
    ip: text('ip'),
    /** paid at the end (winnings, or what a void gave back) */
    payout: integer('payout'),
  },
  (t) => [primaryKey({ columns: [t.marketId, t.userId] }), index('pmarket_positions_user').on(t.userId)],
);

export const pmarketTrades = pgTable(
  'pmarket_trades',
  {
    id: text('id').primaryKey(),
    marketId: text('market_id')
      .notNull()
      .references(() => pmarkets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    side: text('side').notNull(),
    shares: doublePrecision('shares').notNull(),
    /** coins out of (buy) or into (sell) the wallet */
    coins: integer('coins').notNull(),
    fee: integer('fee').notNull(),
    /** the browser's own id for the order: sent again, it is not done again */
    key: text('key').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [uniqueIndex('pmarket_trades_once').on(t.userId, t.key), index('pmarket_trades_market').on(t.marketId, t.at)],
);

/** A USDC question on the pm-AMM program (modules/pmarkets/usdc.ts). Amounts are USDC base units. */
export const pmChainMarkets = pgTable(
  'pm_chain_markets',
  {
    id: text('id').primaryKey(),
    /** what it was made from, once: `call:<id>` or `price:<coin question>` */
    key: text('key').notNull(),
    kind: text('kind').notNull(),
    cluster: text('cluster').notNull(),
    question: text('question').notNull(),
    rule: text('rule').notNull(),
    sym: text('sym').notNull(),
    strike: doublePrecision('strike'),
    callId: text('call_id'),
    /** the same question in coins */
    twin: text('twin').notNull(),
    /** who asked for it (null: the server), an admin's reason, and the analyst whose call it is (who may not trade it) */
    openedBy: text('opened_by'),
    why: text('why'),
    analystId: text('analyst_id'),
    marketNo: bigint('market_no', { mode: 'number' }).notNull(),
    address: text('address').notNull(),
    /** creating · open · yes · no · failed */
    status: text('status').notNull(),
    /** our record already holds the answer: trading is over, the chain is resolved after the end */
    decided: text('decided'),
    openedAt: bigint('opened_at', { mode: 'number' }).notNull(),
    closesAt: bigint('closes_at', { mode: 'number' }).notNull(),
    settlesAt: bigint('settles_at', { mode: 'number' }).notNull(),
    seed: bigint('seed', { mode: 'number' }).notNull(),
    /** as last read from the chain: the price of YES in cents and the USDC held */
    yes: doublePrecision('yes').notNull(),
    pot: bigint('pot', { mode: 'number' }),
    readAt: bigint('read_at', { mode: 'number' }),
    hist: jsonb('hist').$type<Array<[number, number]>>().notNull(),
    createTx: text('create_tx'),
    resolveTx: text('resolve_tx'),
    resolvedAt: bigint('resolved_at', { mode: 'number' }),
    /** the server's liquidity taken back */
    recoveredAt: bigint('recovered_at', { mode: 'number' }),
    tries: integer('tries').notNull().default(0),
    error: text('error'),
  },
  (t) => [uniqueIndex('pm_chain_markets_key').on(t.key), index('pm_chain_markets_status').on(t.status, t.settlesAt)],
);

/** A transaction built for a person's wallet on a USDC question, and what became of it. */
export const pmChainOrders = pgTable(
  'pm_chain_orders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    marketId: text('market_id')
      .notNull()
      .references(() => pmChainMarkets.id, { onDelete: 'cascade' }),
    wallet: text('wallet').notNull(),
    /** buy · sell · claim */
    action: text('action').notNull(),
    side: text('side'),
    /** USDC to spend (buy) or shares to sell, and the least to get */
    amount: bigint('amount', { mode: 'number' }).notNull(),
    minOut: bigint('min_out', { mode: 'number' }).notNull(),
    /** the unsigned transaction, base64 */
    tx: text('tx').notNull(),
    /** built · sending · confirmed · failed */
    status: text('status').notNull(),
    signature: text('signature'),
    error: text('error'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (t) => [index('pm_chain_orders_user').on(t.userId, t.createdAt), index('pm_chain_orders_market').on(t.marketId)],
);
