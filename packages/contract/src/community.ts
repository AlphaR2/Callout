// Community (apps/server/src/modules/social): the feed of what people you follow did, kudos on finished results, clubs and
// universities (with a teacher's view and boards of their own), creators' series, and referrals. Everything on a feed is a
// fact the server already holds; a private profile contributes nothing to anyone's feed.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';
import { tier } from './scoring';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

const person = z.object({ handle: z.string(), displayName: z.string().nullable(), image: z.string().nullable() });
export const kudosState = z.object({ count: z.number().int(), gave: z.boolean() });
export type KudosState = z.infer<typeof kudosState>;

/* ---------------- the feed ---------------- */
export const feedItem = z.object({
  id: z.string(),
  kind: z.enum(['result', 'callout', 'badge', 'episode']),
  at: z.number(),
  who: person,
  title: z.string(),
  body: z.string(),
  /** a path on this site */
  href: z.string(),
  /** a result can be given kudos (never an open position, never your own) */
  kudos: z
    .object({ room: roomId, handle: z.string(), count: z.number().int(), gave: z.boolean(), can: z.boolean() })
    .nullable(),
});
export type FeedItem = z.infer<typeof feedItem>;

/* ---------------- clubs ---------------- */
export const CLUB = { maxOwned: 5, nameMax: 48, descMax: 280 } as const;
export const clubKind = z.enum(['club', 'university', 'class']);
export const clubRole = z.enum(['owner', 'teacher', 'member']);
export type ClubRole = z.infer<typeof clubRole>;

export const createClub = z.object({
  name: z.string().min(3).max(CLUB.nameMax),
  kind: clubKind,
  description: z.string().max(CLUB.descMax).optional(),
  /** true: a join code is made, and only people who have it can join */
  invite: z.boolean().default(false),
});
export const clubRow = z.object({
  slug: z.string(),
  name: z.string(),
  kind: clubKind,
  members: z.number().int(),
  invite: z.boolean(),
  /** this person's role, when they are in it */
  role: clubRole.nullable(),
});
export type ClubRow = z.infer<typeof clubRow>;
export const clubView = clubRow.extend({
  description: z.string(),
  owner: z.string(),
  createdAt: z.number(),
  /** some of the people in it (a private profile is a handle) */
  people: z.array(person.extend({ role: clubRole })),
  viewer: z.object({ signedIn: z.boolean(), canJoin: z.boolean(), staff: z.boolean() }),
  /** the code to share, for staff of an invite-only club */
  joinCode: z.string().nullable(),
});
export type ClubView = z.infer<typeof clubView>;

export const rosterRow = z.object({
  handle: z.string(),
  displayName: z.string().nullable(),
  role: clubRole,
  joinedAt: z.number(),
  tier: tier.nullable(),
  rated: z.number().int(),
  contests: z.number().int(),
  seasonPoints: z.number(),
  streak: z.number().int(),
  lastPlayedAt: z.number().nullable(),
});
export type RosterRow = z.infer<typeof rosterRow>;

export const cupRow = z.object({
  rank: z.number().int(),
  slug: z.string(),
  name: z.string(),
  kind: clubKind,
  members: z.number().int(),
  /** the mean of the season points of its best five members */
  score: z.number(),
  you: z.boolean(),
});
export type CupRow = z.infer<typeof cupRow>;

/* ---------------- series ---------------- */
export const SERIES = { nameMax: 48, descMax: 280, maxOwned: 5 } as const;
export const createSeries = z.object({
  name: z.string().min(3).max(SERIES.nameMax),
  description: z.string().max(SERIES.descMax).optional(),
});
export const seriesRow = z.object({
  slug: z.string(),
  name: z.string(),
  owner: z.string(),
  followers: z.number().int(),
  episodes: z.number().int(),
});
export type SeriesRow = z.infer<typeof seriesRow>;
export const seriesView = seriesRow.extend({
  description: z.string(),
  ownerPerson: person,
  createdAt: z.number(),
  episodeList: z.array(
    z.object({
      room: roomId,
      name: z.string(),
      at: z.number(),
      state: z.enum(['draft', 'doors', 'live', 'break', 'ended', 'closed']),
      watch: z.string(),
      players: z.number().int(),
      champion: z.string().nullable(),
    }),
  ),
  viewer: z.object({ signedIn: z.boolean(), owner: z.boolean(), follows: z.boolean() }),
});
export type SeriesView = z.infer<typeof seriesView>;

/* ---------------- referrals ---------------- */
export const referralInfo = z.object({
  /** the code is the person's own handle */
  code: z.string(),
  count: z.number().int(),
  /** the next reward: a badge at this many people */
  next: z.object({ badge: z.string(), label: z.string(), at: z.number().int() }).nullable(),
});
export type ReferralInfo = z.infer<typeof referralInfo>;

const slugParams = z.object({ slug: z.string().min(2).max(60) });

export const community = c.router({
  feed: {
    method: 'GET',
    path: '/v1/me/feed',
    query: z.object({ before: z.coerce.number().int().optional() }),
    responses: { 200: z.object({ items: z.array(feedItem), next: z.number().nullable() }), ...errors },
    summary:
      'What the people you follow did lately: results, callouts, badges, new episodes (public profiles only), newest first.',
  },
  giveKudos: {
    method: 'POST',
    path: '/v1/results/:room/:handle/kudos',
    pathParams: z.object({ room: roomId, handle: z.string().min(3).max(20) }),
    body: z.object({}).passthrough().optional(),
    responses: { 200: kudosState, ...errors },
    summary: 'Say "well played" on someone’s finished result (a public profile; not your own).',
  },
  removeKudos: {
    method: 'POST',
    path: '/v1/results/:room/:handle/kudos/remove',
    pathParams: z.object({ room: roomId, handle: z.string().min(3).max(20) }),
    body: z.object({}).passthrough().optional(),
    responses: { 200: kudosState, ...errors },
  },

  createClub: {
    method: 'POST',
    path: '/v1/clubs',
    body: createClub,
    responses: { 200: clubView, ...errors },
    summary: 'Start a club, a class or a university society. You are its owner.',
  },
  clubs: {
    method: 'GET',
    path: '/v1/clubs',
    query: z.object({ q: z.string().max(60).optional() }),
    responses: { 200: z.object({ clubs: z.array(clubRow) }) },
    summary: 'The directory: clubs by name, most members first.',
  },
  myClubs: {
    method: 'GET',
    path: '/v1/me/clubs',
    responses: { 200: z.object({ clubs: z.array(clubRow) }), ...errors },
  },
  club: {
    method: 'GET',
    path: '/v1/clubs/:slug',
    pathParams: slugParams,
    responses: { 200: clubView, ...errors },
  },
  joinClub: {
    method: 'POST',
    path: '/v1/clubs/:slug/join',
    pathParams: slugParams,
    body: z.object({ code: z.string().max(40).optional() }),
    responses: { 200: clubView, ...errors },
    summary: 'Join (with the code, for an invite-only club). Teachers of a club see its members’ results.',
  },
  leaveClub: {
    method: 'POST',
    path: '/v1/clubs/:slug/leave',
    pathParams: slugParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: z.object({ left: z.literal(true) }), ...errors },
  },
  clubStaff: {
    method: 'POST',
    path: '/v1/clubs/:slug/staff',
    pathParams: slugParams,
    body: z.object({ handle: z.string().min(3).max(20), role: z.enum(['teacher', 'member']) }),
    responses: { 200: clubView, ...errors },
    summary: 'The owner makes a member a teacher, or takes it back.',
  },
  clubRoster: {
    method: 'GET',
    path: '/v1/clubs/:slug/roster',
    pathParams: slugParams,
    responses: { 200: z.object({ members: z.array(rosterRow) }), ...errors },
    summary:
      'The teacher’s view: every member, how much they played this season, their streak and when they last played.',
  },
  cup: {
    method: 'GET',
    path: '/v1/cup',
    responses: { 200: z.object({ season: z.string(), clubs: z.array(cupRow) }) },
    summary: 'The inter-club cup: clubs ranked by their best five members’ season points.',
  },

  createSeries: {
    method: 'POST',
    path: '/v1/series',
    body: createSeries,
    responses: { 200: seriesView, ...errors },
    summary: 'Start a recurring show.',
  },
  series: {
    method: 'GET',
    path: '/v1/series/:slug',
    pathParams: slugParams,
    responses: { 200: seriesView, ...errors },
  },
  mySeries: {
    method: 'GET',
    path: '/v1/me/series',
    responses: { 200: z.object({ owned: z.array(seriesRow), following: z.array(seriesRow) }), ...errors },
  },
  followSeries: {
    method: 'POST',
    path: '/v1/series/:slug/follow',
    pathParams: slugParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: seriesView, ...errors },
  },
  unfollowSeries: {
    method: 'POST',
    path: '/v1/series/:slug/unfollow',
    pathParams: slugParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: seriesView, ...errors },
  },
  addEpisode: {
    method: 'POST',
    path: '/v1/series/:slug/episodes',
    pathParams: slugParams,
    body: z.object({ room: roomId }),
    responses: { 200: seriesView, ...errors },
    summary: 'Attach a room you host (before it ends) as an episode; the series’ followers are told.',
  },

  useReferral: {
    method: 'POST',
    path: '/v1/me/referral',
    body: z.object({ code: z.string().min(3).max(20) }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'Say who sent you (their handle), once, in your first week.',
  },
  referrals: {
    method: 'GET',
    path: '/v1/me/referrals',
    responses: { 200: referralInfo, ...errors },
  },
});
