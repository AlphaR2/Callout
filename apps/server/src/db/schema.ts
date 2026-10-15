// The tables. A room is one JSONB document with a version for optimistic writes; passes are found by token hash only;
// the ledger is append-only with (room_id, seq) unique, so two writers can never fork the chain.
import {
  bigint,
  boolean,
  customType,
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

/** raw bytes (postgres-js hands back a Buffer, PGlite a Uint8Array) */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => 'bytea',
  toDriver: (v) => v,
  fromDriver: (v) => Buffer.from(v),
});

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
  /** who may call this person out: people they follow or who follow them · anyone · no one */
  callouts: text('callouts').$type<'connections' | 'anyone' | 'off'>().notNull().default('connections'),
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
    /** hosted · callout · match · ladder · solo (only hosted exists yet) */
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
    /** same_device or same_address: another person in this room signed in from the same place. Only a signal for the
     *  admin; it changes no score. */
    flag: text('flag'),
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
    source: text('source').$type<'score' | 'admin' | 'system'>().notNull().default('score'),
    roomId: text('room_id'),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badge] })],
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

/** the interests a person chose to show (a short fixed list: packages/contract/src/profiles.ts `TAGS`) */
export const userTags = pgTable(
  'user_tags',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tag] }), index('user_tags_tag').on(t.tag)],
);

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
  (t) => [primaryKey({ columns: [t.follower, t.followee] }), index('follows_followee').on(t.followee)],
);

/* ---------------- callouts, notifications, play (modules/social, modules/play) ---------------- */

/** Which kind of play a room was, when it was not a plain hosted show. Scoring reads it (`results.mode`). */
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
    /** callout · match · solo · ladder */
    mode: text('mode').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('plays_user').on(t.userId, t.mode, t.at)],
);

/** One person challenges one to three others to a duel. The room is made when they accept. */
export const callouts = pgTable(
  'callouts',
  {
    id: text('id').primaryKey(),
    challenger: text('challenger')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** open · countered · accepted · live · done · declined · cancelled · expired */
    state: text('state').notNull(),
    roundMin: integer('round_min').notNull(),
    /** now: as soon as it is accepted · at: at one of the `slots` */
    when: text('when').$type<'now' | 'at'>().notNull(),
    slots: jsonb('slots').$type<number[]>().notNull().default([]),
    /** when it is set to start (ms): the accepted slot, or the moment it was accepted for "now" */
    startAt: bigint('start_at', { mode: 'number' }),
    trash: text('trash').notNull().default(''),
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
    slot: bigint('slot', { mode: 'number' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.calloutId, t.userId] }), index('callout_players_user').on(t.userId, t.state)],
);

/** What was answered, in order: accept, decline, counter (with the new times). */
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
    slots: jsonb('slots').$type<number[]>().notNull().default([]),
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

/* ---------------- play every day (modules/play) ---------------- */

/** A day (UTC, counted from 1970) on which a person played: any room with other people, or a solo session. The engine
 *  writes `play` rows from the results (a rebuild writes them again); `revive` rows are the one-time bridge over a missed day. */
export const streakDays = pgTable(
  'streak_days',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: integer('day').notNull(),
    source: text('source').$type<'play' | 'revive'>().notNull().default('play'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** The streak email goes out once a person a day. */
export const streakMail = pgTable(
  'streak_mail',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: integer('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** "Find a match": who is waiting for a room with people near their rating, and who has been given one. */
export const matchQueue = pgTable(
  'match_queue',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** the room they want: 2 or 4 players */
    size: integer('size').notNull(),
    /** their rating's score when they joined (1000 for a new person) */
    score: integer('score').notNull(),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
    /** waiting · matched */
    state: text('state').notNull().default('waiting'),
    roomId: text('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    /** the one whose room it is (the longest waiter) */
    host: boolean('host').notNull().default(false),
  },
  (t) => [index('match_queue_state').on(t.state, t.size, t.joinedAt)],
);

/* ---------------- community: kudos, clubs, series, referrals (modules/social) ---------------- */

/** A "well played" on someone's finished result. Never on an open position, never on your own. */
export const kudos = pgTable(
  'kudos',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    /** whose result */
    owner: text('owner')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    giver: text('giver')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.owner, t.giver] }), index('kudos_owner').on(t.owner, t.at)],
);

/** A club, a class or a university's trading society. A teacher or owner sees how their members are doing. */
export const clubs = pgTable('clubs', {
  id: text('id').primaryKey(),
  /** the address: /c/<slug> */
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  /** club · university · class */
  kind: text('kind').notNull(),
  description: text('description').notNull().default(''),
  /** set: only people with this code can join; null: anyone can */
  joinCode: text('join_code'),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});

export const clubMembers = pgTable(
  'club_members',
  {
    clubId: text('club_id')
      .notNull()
      .references(() => clubs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** owner · teacher · member */
    role: text('role').notNull(),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.userId] }), index('club_members_user').on(t.userId)],
);

/** A creator's recurring show. Followers hear when an episode is announced. */
export const series = pgTable('series', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  owner: text('owner')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
});
export const seriesFollows = pgTable(
  'series_follows',
  {
    seriesId: text('series_id')
      .notNull()
      .references(() => series.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.seriesId, t.userId] }), index('series_follows_user').on(t.userId)],
);
export const seriesEpisodes = pgTable(
  'series_episodes',
  {
    roomId: text('room_id')
      .primaryKey()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    seriesId: text('series_id')
      .notNull()
      .references(() => series.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('series_episodes_series').on(t.seriesId, t.at)],
);

/** Who brought whom: the code is the referrer's handle. Cosmetic rewards only (badges). */
export const referrals = pgTable(
  'referrals',
  {
    referred: text('referred')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    referrer: text('referrer')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [index('referrals_referrer').on(t.referrer)],
);

/* ---------------- the weekly ladder and learning (modules/play) ---------------- */

/** A league of about thirty people for one week, ranked by risk-adjusted return over their ladder sessions. */
export const ladderLeagues = pgTable(
  'ladder_leagues',
  {
    id: text('id').primaryKey(),
    /** the week, counted from Monday 5 October 2026 (UTC) */
    week: integer('week').notNull(),
    /** the rating tier its people were in when they joined (or `new`) */
    band: text('band').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    /** set when the week was settled: everyone told their place */
    closedAt: bigint('closed_at', { mode: 'number' }),
    winner: text('winner'),
  },
  (t) => [index('ladder_leagues_week').on(t.week, t.band)],
);
export const ladderMembers = pgTable(
  'ladder_members',
  {
    week: integer('week').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    leagueId: text('league_id')
      .notNull()
      .references(() => ladderLeagues.id, { onDelete: 'cascade' }),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.week, t.userId] }), index('ladder_members_league').on(t.leagueId)],
);

/** Lessons a person finished (the quiz answered right). */
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lesson: text('lesson').notNull(),
    at: bigint('at', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lesson] })],
);
