// The admin area's accounts, people and broadcasts. The login, the views and the room actions are in api.ts; the badges are
// in profiles.ts. Every route here needs an admin token except accepting an invite (the invite's own token is the proof),
// and managing admins needs the super role. Every change is written to the audit list with the admin's email.
//
// Three roles, kept deliberately simple:
//   super    the super admin set in the server settings (ADMIN_EMAIL), and anyone they make super: everything, including
//            adding, changing and removing admins, and the emergency controls over a live show
//   admin    sees everything and makes the safe, reversible changes: broadcast access and limits, badges, reports, voiding a
//            result, resending a pass email, notes, revealing an email address (with a reason), making cards
//   analyst  sees everything and makes cards; changes nothing (a marketing or investor-relations teammate)
// Rooms run themselves: ending a room, evicting its engine and stopping a broadcast are emergency controls, super only, each
// with a typed reason.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';
import { badge } from './scoring';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  409: apiError,
  429: apiError,
  503: apiError,
} as const;

export const ADMIN_ROLES = ['super', 'admin', 'analyst'] as const;
export const adminRole = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRole>;

/** every action the admin area writes to the audit list. The guide (apps/web admin help) explains each; a web test fails when
 *  one has no explanation, and the server refuses to write one that is not listed here (in tests). */
export const ADMIN_ACTIONS = [
  'room.end.emergency',
  'engine.evict.emergency',
  'broadcast.stop.emergency',
  'pass.resend',
  'result.void',
  'result.unvoid',
  'report.dismiss',
  'report.cancel_callout',
  'badge.grant',
  'badge.remove',
  'grant.broadcast',
  'revoke.broadcast',
  'limit.broadcast',
  'note.add',
  'email.reveal',
  'card.make',
  'admin.invite',
  'admin.role',
  'admin.disable',
  'admin.enable',
  'admin.reset',
  'admin.sessions',
  'admin.remove',
  'admin.accept',
  'admin.passcode',
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/** why an emergency control is used: typed, kept in the audit list */
export const EMERGENCY_WHY_MIN = 10;
export const adminEmergencyBody = z.object({ why: z.string().min(EMERGENCY_WHY_MIN).max(200) });
export type AdminEmergencyBody = z.infer<typeof adminEmergencyBody>;

/** What an admin may let a person do beyond the defaults. One for now: broadcast their battles. */
export const GRANTS = ['broadcast'] as const;
export const grant = z.enum(GRANTS);
export type Grant = z.infer<typeof grant>;

/** an admin's passcode: long enough that guessing it is hopeless, short enough to type */
export const ADMIN_PASSCODE_MIN = 12;
const passcode = z.string().min(ADMIN_PASSCODE_MIN).max(200);
const email = z.string().email().max(200);

/** the signed-in admin */
export const adminMe = z.object({
  email: z.string(),
  role: adminRole,
  /** the super admin from the server settings: their passcode is changed there, not here */
  fromSettings: z.boolean(),
  /** when this session ends (ms) */
  exp: z.number(),
  /** what this role may do: make safe changes · use the emergency controls over a live show · manage the admins */
  can: z.object({ act: z.boolean(), emergency: z.boolean(), team: z.boolean() }),
});
export type AdminMe = z.infer<typeof adminMe>;

export const adminAccountRow = z.object({
  email: z.string(),
  role: adminRole,
  fromSettings: z.boolean(),
  /** invited: the passcode is not set yet · active · disabled */
  status: z.enum(['invited', 'active', 'disabled']),
  addedBy: z.string().nullable(),
  addedAt: z.number().nullable(),
  lastLoginAt: z.number().nullable(),
  /** when the invite link stops working (ms), while invited */
  inviteExpiresAt: z.number().nullable(),
});
export type AdminAccountRow = z.infer<typeof adminAccountRow>;

/** a change to an admin account; `role` is needed only for action "role" */
export const adminAccountChange = z.object({
  email,
  action: z.enum(['role', 'disable', 'enable', 'reset', 'sessions', 'remove']),
  role: adminRole.optional(),
});
export type AdminAccountChange = z.infer<typeof adminAccountChange>;

/** a person as an admin finds them (the email address is masked: "a***@example.com") */
export const adminPersonRow = z.object({
  id: z.string(),
  handle: z.string().nullable(),
  displayName: z.string(),
  email: z.string(),
  image: z.string().nullable(),
  joinedAt: z.number(),
  /** said they are 18 or over and accepted the terms: the account is ready to host and play */
  onboarded: z.boolean(),
  grants: z.array(grant),
});
export type AdminPersonRow = z.infer<typeof adminPersonRow>;

export const PEOPLE_FILTERS = ['recent', 'access', 'badged', 'reported', 'hosts', 'limited'] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number];

export const adminGrantRow = z.object({
  grant,
  by: z.string(),
  at: z.number(),
  note: z.string(),
});
export type AdminGrantRow = z.infer<typeof adminGrantRow>;

/** one admin action, as the audit list shows it */
export const adminTrailRow = z.object({
  at: z.number(),
  actor: z.string(),
  action: z.string(),
  target: z.string(),
  detail: z.record(z.string(), z.unknown()),
});
export type AdminTrailRow = z.infer<typeof adminTrailRow>;

/** this calendar month's (UTC) recorder minutes of one person, and the limit that applies to them */
export const adminUsage = z.object({
  month: z.string(),
  minutes: z.number(),
  shows: z.number(),
  /** the monthly limit in minutes; null: none */
  limit: z.number().nullable(),
  /** whose limit it is: the person's own (set by an admin) · the server's default · none */
  limitFrom: z.enum(['person', 'default', 'none']),
});
export type AdminUsage = z.infer<typeof adminUsage>;

export const adminNote = z.object({ at: z.number(), by: z.string(), text: z.string() });
export type AdminNote = z.infer<typeof adminNote>;

export const adminPerson = adminPersonRow.extend({
  badges: z.array(badge),
  /** rooms this person hosted, and played in */
  hosted: z.number(),
  played: z.number(),
  /** who granted what, when and why */
  granted: z.array(adminGrantRow),
  profile: z.object({
    privacy: z.enum(['public', 'private']),
    callouts: z.enum(['connections', 'anyone', 'off']),
    bio: z.string(),
  }),
  /** how they have played: scored results, contests rated, wins and podiums */
  record: z.object({ results: z.number(), contests: z.number(), wins: z.number(), podiums: z.number() }),
  follows: z.object({ followers: z.number(), following: z.number() }),
  callouts: z.object({ sent: z.number(), received: z.number() }),
  /** reports about them (any state) and by them */
  reports: z.object({ about: z.number(), openAbout: z.number(), by: z.number() }),
  /** a wallet is linked (the address itself is not shown) */
  wallet: z.boolean(),
  usage: adminUsage,
  /** the last rooms they hosted or played in */
  recent: z.array(
    z.object({ room: z.string(), name: z.string(), role: z.enum(['host', 'seat']), at: z.number(), state: z.string() }),
  ),
  notes: z.array(adminNote),
  /** every admin action on this person, newest first */
  trail: z.array(adminTrailRow),
});
export type AdminPerson = z.infer<typeof adminPerson>;

/** everyone who holds a grant, newest first */
export const adminGrantHolder = adminGrantRow.extend({ person: adminPersonRow });
export type AdminGrantHolder = z.infer<typeof adminGrantHolder>;

export const adminBroadcastRow = z.object({
  room: roomId,
  name: z.string(),
  /** the host's handle, when they have one */
  host: z.string().nullable(),
  state: z.enum(['off', 'starting', 'live', 'stopping', 'failed']),
  startedAt: z.number().nullable(),
  /** minutes on air so far */
  minutes: z.number(),
  /** why it failed, when it did */
  error: z.string().nullable(),
});
export type AdminBroadcastRow = z.infer<typeof adminBroadcastRow>;

/** one person's broadcasting this month */
export const adminHostUsage = z.object({
  userId: z.string(),
  handle: z.string().nullable(),
  displayName: z.string(),
  minutes: z.number(),
  shows: z.number(),
  limit: z.number().nullable(),
  /** minutes used as a share of the limit (0 to 100+); null without a limit */
  pct: z.number().nullable(),
});
export type AdminHostUsage = z.infer<typeof adminHostUsage>;

export const adminBroadcasts = z.object({
  /** starting, live or stopping now */
  live: z.array(adminBroadcastRow),
  /** broadcasts that failed, newest first (up to 20), for rooms that are not over */
  failed: z.array(adminBroadcastRow),
  /** this calendar month (UTC): recorder minutes, from the recordings kept plus what is on air now */
  month: z.object({ label: z.string(), minutes: z.number(), broadcasts: z.number() }),
  /** this month, by host, most minutes first (up to 50) */
  byHost: z.array(adminHostUsage),
  /** the server's default monthly limit (ED_BROADCAST_MONTHLY_MIN); 0: none */
  limitDefault: z.number(),
});
export type AdminBroadcasts = z.infer<typeof adminBroadcasts>;

/** the trading-pass cards an admin can make from the real numbers, and the sizes (a feed post, a story, a link preview) */
export const CARD_KINDS = ['milestone', 'week', 'top', 'press'] as const;
export const CARD_SIZES = ['post', 'story', 'landscape'] as const;
export type CardKind = (typeof CARD_KINDS)[number];
export type CardSize = (typeof CARD_SIZES)[number];
export const adminCard = z.object({
  kind: z.enum(CARD_KINDS),
  size: z.enum(CARD_SIZES),
  width: z.number(),
  height: z.number(),
  /** the picture, a PNG, base64 */
  png: z.string(),
  /** a caption to post with it, with the same numbers and a tagged link */
  caption: z.string(),
  /** every figure drawn on the card, so what it claims can be checked */
  facts: z.array(z.object({ label: z.string(), value: z.string() })),
  /** the card's own reference, printed on it */
  serial: z.string(),
});
export type AdminCard = z.infer<typeof adminCard>;

export const ADMIN_PAGES = ['home', 'rooms', 'broadcasts', 'people', 'moderation', 'health', 'growth'] as const;
export type AdminPage = (typeof ADMIN_PAGES)[number];

export const adminAttentionItem = z.object({
  id: z.string(),
  severity: z.enum(['high', 'medium', 'info']),
  title: z.string(),
  detail: z.string(),
  /** the admin page that deals with it */
  page: z.enum(ADMIN_PAGES),
  count: z.number().int().optional(),
});
export type AdminAttentionItem = z.infer<typeof adminAttentionItem>;
export const adminAttention = z.object({ at: z.number(), items: z.array(adminAttentionItem) });
export type AdminAttention = z.infer<typeof adminAttention>;

export const adminStats = z.object({
  at: z.number(),
  people: z.object({ total: z.number(), today: z.number(), week: z.number(), onboarded: z.number() }),
  rooms: z.object({
    total: z.number(),
    today: z.number(),
    week: z.number(),
    byState: z.record(z.string(), z.number()),
    onAir: z.number(),
  }),
  /** scored results (one per real person per room) */
  results: z.object({ total: z.number(), week: z.number() }),
  callouts: z.object({ total: z.number(), week: z.number(), accepted: z.number() }),
  broadcasts: z.object({ minutes: z.number(), shows: z.number(), onAir: z.number() }),
  reports: z.object({ open: z.number() }),
  /** the last 14 days, oldest first (UTC days) */
  perDay: z.array(z.object({ day: z.string(), people: z.number(), rooms: z.number(), results: z.number() })),
  /** the growth goal (modules/admin/goals.ts) against where we are */
  goal: z.object({
    target: z.number(),
    by: z.string(),
    daysLeft: z.number(),
    /** the average new people a day still needed to get there */
    needPerDay: z.number(),
    /** the average new people a day over the last 7 days */
    nowPerDay: z.number(),
    /** the total on the goal date if the last 7 days' pace held */
    projected: z.number(),
  }),
});
export type AdminStats = z.infer<typeof adminStats>;

export const adminCalloutRow = z.object({
  id: z.string(),
  at: z.number(),
  challenger: z.string().nullable(),
  players: z.array(z.string()),
  state: z.string(),
  roundMin: z.number(),
  mode: z.string(),
  broadcast: z.boolean(),
  room: z.string().nullable(),
  winner: z.string().nullable(),
});
export type AdminCalloutRow = z.infer<typeof adminCalloutRow>;

/** A Callout bout or solo session, for the admin area (read only): its state, host, stake and what each player got. */
export const adminBoutRow = z.object({
  id: z.string(),
  at: z.number(),
  title: z.string(),
  host: z.string().nullable(),
  state: z.string(),
  solo: z.boolean(),
  stake: z.number(),
  room: z.string(),
  players: z.array(
    z.object({
      handle: z.string().nullable(),
      state: z.string(),
      place: z.number().nullable(),
      edge: z.number().nullable(),
      coins: z.number().nullable(),
    }),
  ),
});
export type AdminBoutRow = z.infer<typeof adminBoutRow>;

/** Growth: where people come from and whether they come back. Aggregates only: nothing here names a visitor, and a person is named
 *  only as a top referrer (their public handle). */
export const adminGrowth = z.object({
  at: z.number(),
  /** the last 90 days (UTC), oldest first: people in total at the end of the day, and how many joined that day */
  people: z.array(z.object({ day: z.string(), total: z.number(), joined: z.number() })),
  active: z.object({
    /** people who used the app signed in: today, in the last 7 days, in the last 30 days (UTC days) */
    dau: z.number(),
    wau: z.number(),
    mau: z.number(),
    /** daily over monthly active, in per cent; null before there is a month of data */
    stickiness: z.number().nullable(),
    /** the first day activity was counted (before it nothing is known); null when none yet */
    since: z.string().nullable(),
    perDay: z.array(z.object({ day: z.string(), active: z.number() })),
  }),
  /** who joined in the last 30 days, by where they first came from ("unknown": the browser did not say) */
  sources: z.array(z.object({ src: z.string(), joined: z.number(), onboarded: z.number() })),
  referrals: z.object({
    /** joined in the last 30 days by someone's ?ref= link, and everyone who joined in them */
    referred: z.number(),
    joined: z.number(),
    /** referred sign-ups in the last 30 days per person active in the 30 days before; null without that base */
    viral: z.number().nullable(),
    top: z.array(z.object({ id: z.string(), handle: z.string().nullable(), joined: z.number() })),
  }),
  /** the people who joined in the last 30 days, and how far each step got */
  funnel: z.object({
    days: z.number(),
    joined: z.number(),
    onboarded: z.number(),
    played: z.number(),
    hosted: z.number(),
    returned: z.number(),
  }),
  /** weekly cohorts (by the Monday they joined), newest first: the share who came back within 1, 7 and 30 days; null while the
   *  window is not over yet */
  retention: z.array(
    z.object({
      week: z.string(),
      size: z.number(),
      d1: z.number().nullable(),
      d7: z.number().nullable(),
      d30: z.number().nullable(),
    }),
  ),
  visits: z.object({
    views7: z.number(),
    visitors7: z.number(),
    views30: z.number(),
    visitors30: z.number(),
    perDay: z.array(z.object({ day: z.string(), views: z.number(), visitors: z.number() })),
    byPage: z.array(z.object({ page: z.string(), views: z.number() })),
    bySource: z.array(z.object({ src: z.string(), views: z.number(), visitors: z.number() })),
  }),
});
export type AdminGrowth = z.infer<typeof adminGrowth>;

export const adminEngagement = z.object({
  at: z.number(),
  /** the last 30 days, oldest first */
  perDay: z.array(
    z.object({ day: z.string(), rooms: z.number(), results: z.number(), callouts: z.number(), follows: z.number() }),
  ),
  /** rooms made in the last 30 days, by number of seats */
  roomsBySize: z.array(z.object({ size: z.number(), rooms: z.number() })),
  /** the average number of players in a scored room, last 30 days; null without results */
  avgField: z.number().nullable(),
  callouts: z.object({ sent: z.number(), accepted: z.number() }),
  top: z.object({
    hosts: z.array(z.object({ id: z.string(), handle: z.string().nullable(), rooms: z.number() })),
    players: z.array(z.object({ id: z.string(), handle: z.string().nullable(), results: z.number() })),
  }),
});
export type AdminEngagement = z.infer<typeof adminEngagement>;

export const admin = c.router({
  adminMe: {
    method: 'GET',
    path: '/v1/admin/me',
    responses: { 200: adminMe, ...errors },
    summary: 'Who is signed in to the admin area, with which role, until when.',
  },
  adminAccounts: {
    method: 'GET',
    path: '/v1/admin/admins',
    responses: { 200: z.object({ admins: z.array(adminAccountRow) }), ...errors },
    summary: 'The admins: the super admin from the settings, and everyone added. Super only.',
  },
  adminInvite: {
    method: 'POST',
    path: '/v1/admin/admins',
    body: z.object({ email, role: adminRole.default('admin') }),
    responses: {
      200: z.object({
        account: adminAccountRow,
        /** the invite link: shown once, to copy (it is also emailed when email is set up) */
        link: z.string(),
        emailed: z.boolean(),
      }),
      ...errors,
    },
    summary: 'Invite an admin: they set their own passcode from the link (48 hours). Super only. Audited.',
  },
  adminAccountChange: {
    method: 'POST',
    path: '/v1/admin/admins/change',
    body: adminAccountChange,
    responses: {
      200: z.object({
        /** null once removed */
        account: adminAccountRow.nullable(),
        /** a new invite link, for "reset" */
        link: z.string().nullable(),
      }),
      ...errors,
    },
    summary:
      'Change an admin: role, disable, enable, reset (a new invite; the old passcode stops working), end their sessions, ' +
      'remove. Super only; the super admin from the settings cannot be changed here. Audited.',
  },
  adminInviteAccept: {
    method: 'POST',
    path: '/v1/admin/invite/accept',
    body: z.object({ token: z.string().min(20).max(200), passcode }),
    responses: { 200: z.object({ email: z.string() }), ...errors },
    summary: 'Set a passcode from an invite link. The link works once. Then sign in as usual.',
  },
  adminPasscode: {
    method: 'POST',
    path: '/v1/admin/passcode',
    body: z.object({ current: z.string().min(1).max(200), next: passcode }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'Change your own passcode (every session of yours ends, this one too). Audited.',
  },
  adminPeople: {
    method: 'GET',
    path: '/v1/admin/people',
    query: z.object({
      q: z.string().min(2).max(200).optional(),
      filter: z.enum(PEOPLE_FILTERS).default('recent'),
      /** the `next` of the last page */
      before: z.coerce.number().optional(),
    }),
    responses: { 200: z.object({ people: z.array(adminPersonRow), next: z.number().nullable() }), ...errors },
    summary:
      'People, newest first (30 a page), narrowed by a filter, or found by handle (or the start of one), name, or exact email address.',
  },
  adminPerson: {
    method: 'GET',
    path: '/v1/admin/people/:id',
    pathParams: z.object({ id: z.string().min(3).max(40) }),
    responses: { 200: z.object({ person: adminPerson }), ...errors },
  },
  adminGrant: {
    method: 'POST',
    path: '/v1/admin/people/:id/grants',
    pathParams: z.object({ id: z.string().min(3).max(40) }),
    body: z.object({ grant, on: z.boolean(), note: z.string().min(3).max(200) }),
    responses: { 200: z.object({ person: adminPerson }), ...errors },
    summary: 'Give or take away what a person may do (broadcast). Takes effect from their next battle. Audited.',
  },
  adminGrants: {
    method: 'GET',
    path: '/v1/admin/grants',
    query: z.object({ grant: grant.default('broadcast') }),
    responses: { 200: z.object({ holders: z.array(adminGrantHolder) }), ...errors },
    summary: 'Everyone who holds a grant.',
  },
  adminLimit: {
    method: 'POST',
    path: '/v1/admin/people/:id/limit',
    pathParams: z.object({ id: z.string().min(3).max(40) }),
    body: z.object({
      /** recorder minutes a month for this person; null goes back to the server's default */
      minutes: z.number().int().min(1).max(1_000_000).nullable(),
      note: z.string().min(3).max(200),
    }),
    responses: { 200: z.object({ person: adminPerson }), ...errors },
    summary:
      'Set (or clear) a person’s monthly broadcast limit. They need broadcast access first. A broadcast on air is never cut off. Audited.',
  },
  adminNoteAdd: {
    method: 'POST',
    path: '/v1/admin/people/:id/notes',
    pathParams: z.object({ id: z.string().min(3).max(40) }),
    body: z.object({ text: z.string().min(3).max(500) }),
    responses: { 200: z.object({ person: adminPerson }), ...errors },
    summary: 'Write a private note on a person, for the next admin. Audited.',
  },
  adminEmailReveal: {
    method: 'POST',
    path: '/v1/admin/people/:id/email',
    pathParams: z.object({ id: z.string().min(3).max(40) }),
    body: z.object({ why: z.string().min(5).max(200) }),
    responses: { 200: z.object({ email: z.string() }), ...errors },
    summary: 'Show a person’s full email address, once, with a reason. Not for analysts. Audited.',
  },
  adminBroadcasts: {
    method: 'GET',
    path: '/v1/admin/broadcasts',
    responses: { 200: adminBroadcasts, ...errors },
    summary: 'Broadcasts on air now, failures, and this month’s recorder minutes in total and by host.',
  },
  adminBroadcastStop: {
    method: 'POST',
    path: '/v1/admin/rooms/:id/broadcast/stop',
    pathParams: z.object({ id: roomId }),
    body: adminEmergencyBody,
    responses: { 200: z.object({ state: z.string() }), ...errors },
    summary: 'EMERGENCY, super admins only: stop a room’s broadcast (the battle goes on). A typed reason; audited.',
  },
  adminAttention: {
    method: 'GET',
    path: '/v1/admin/attention',
    responses: { 200: adminAttention, ...errors },
    summary: 'What needs an admin now: failed broadcasts, open reports, failed pass emails, providers down, errors.',
  },
  adminStats: {
    method: 'GET',
    path: '/v1/admin/stats',
    responses: { 200: adminStats, ...errors },
    summary: 'The numbers: people, rooms, results, callouts, broadcasts, the last 14 days, and the growth goal.',
  },
  adminCard: {
    method: 'POST',
    path: '/v1/admin/cards',
    body: z.object({
      kind: z.enum(CARD_KINDS),
      size: z.enum(CARD_SIZES),
      /** true when the card is being saved to post: that is written to the audit list (a preview is not) */
      download: z.boolean().default(false),
    }),
    responses: { 200: adminCard, ...errors },
    summary:
      'Make a trading-pass card from the real numbers (a milestone, the week, the top trader, a press snapshot). It refuses when a figure it needs is missing. A download is audited.',
  },
  adminGrowth: {
    method: 'GET',
    path: '/v1/admin/growth',
    responses: { 200: adminGrowth, ...errors },
    summary:
      'Growth: people over time, active people, sources, referrals, the funnel, retention and visits. Aggregates only.',
  },
  adminEngagement: {
    method: 'GET',
    path: '/v1/admin/engagement',
    responses: { 200: adminEngagement, ...errors },
    summary:
      'Engagement: rooms, results, callouts and follows a day, room sizes, and who hosts and plays most (last 30 days).',
  },
  adminCallouts: {
    method: 'GET',
    path: '/v1/admin/callouts',
    query: z.object({
      state: z.enum(['open', 'accepted', 'live', 'done', 'declined', 'cancelled', 'expired']).optional(),
      before: z.coerce.number().optional(),
    }),
    responses: { 200: z.object({ callouts: z.array(adminCalloutRow), next: z.number().nullable() }), ...errors },
    summary: 'Callouts, newest first (30 a page), by state.',
  },
  adminBouts: {
    method: 'GET',
    path: '/v1/admin/bouts',
    query: z.object({
      state: z.enum(['lobby', 'live', 'done', 'cancelled']).optional(),
      before: z.coerce.number().optional(),
    }),
    responses: { 200: z.object({ bouts: z.array(adminBoutRow), next: z.number().nullable() }), ...errors },
    summary: 'Bouts and solo sessions, newest first (30 a page), by state: host, players, stake, places and coins.',
  },
});
