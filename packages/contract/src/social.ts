// Callouts and notifications (apps/server/src/modules/social): one person challenges one to three others to a duel, in
// public; accepting makes the room; the result goes out as a card. Also what is said to people (notifications), who a
// person blocks, and what people report. Every number and name comes from the callout and the room it made.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId, roomMode } from './domain';
import { tier } from './scoring';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const calloutId = z.string().regex(/^co_[0-9a-z]{10,32}$/, 'a callout id');
export const calloutState = z.enum(['open', 'accepted', 'live', 'done', 'declined', 'cancelled', 'expired']);
export type CalloutState = z.infer<typeof calloutState>;
export const calloutPlayerState = z.enum(['invited', 'accepted', 'declined', 'played', 'no_show']);

/** the limits the page needs to draw its form */
export const CALLOUT = {
  roundMin: [5, 10, 15, 30] as const,
  /** a time must be at least this far ahead, and at most this far */
  minLeadMin: 10,
  maxLeadDays: 14,
  maxOpen: 5,
} as const;

/** now, or at one time (ms) */
export const calloutWhen = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('now') }),
  z.object({ mode: z.literal('at'), at: z.number().int() }),
]);

export const createCallout = z.object({
  /** the handle of the person called out */
  to: z.string().min(3).max(20),
  roundMin: z
    .number()
    .int()
    .refine((n) => (CALLOUT.roundMin as readonly number[]).includes(n), 'a round of 5, 10, 15 or 30 minutes'),
  when: calloutWhen,
  /** Easy (the default) or Hard */
  mode: roomMode.optional(),
  /** broadcast the battle (a live public stream and a server recording): the challenger needs broadcast access, and the
   *  person called out sees it before accepting */
  broadcast: z.boolean().optional(),
});
export type CreateCallout = z.infer<typeof createCallout>;

export const calloutReply = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('accept') }),
  z.object({ kind: z.literal('decline') }),
]);
export type CalloutReply = z.infer<typeof calloutReply>;

export const calloutPerson = z.object({
  handle: z.string(),
  /** null on a private profile */
  displayName: z.string().nullable(),
  image: z.string().nullable(),
  tier: tier.nullable(),
  state: calloutPlayerState,
  challenger: z.boolean(),
});

export const calloutView = z.object({
  id: calloutId,
  state: calloutState,
  roundMin: z.number().int(),
  mode: roomMode,
  /** the battle will be broadcast: a live public stream of both cameras */
  broadcast: z.boolean(),
  when: z.enum(['now', 'at']),
  /** when it starts, once accepted (ms) */
  startAt: z.number().nullable(),
  players: z.array(calloutPerson),
  /** the room it made, once accepted: its watch page */
  room: z.object({ id: roomId, watch: z.string() }).nullable(),
  rematchOf: calloutId.nullable(),
  createdAt: z.number(),
  expiresAt: z.number(),
  /** how it ended */
  result: z
    .object({ winner: z.string().nullable(), endedAt: z.number().nullable(), noShows: z.array(z.string()) })
    .nullable(),
  /** wins between the challenger and the first person they called out, over finished callouts */
  record: z.object({ challenger: z.number().int(), opponent: z.number().int() }).nullable(),
  /** what this viewer may do */
  viewer: z.object({
    role: z.enum(['challenger', 'invitee', 'viewer']),
    signedIn: z.boolean(),
    canReply: z.boolean(),
    canCancel: z.boolean(),
    canRematch: z.boolean(),
    canReport: z.boolean(),
    /** the challenger opens the host console; a player takes the seat with their pass */
    console: z.boolean(),
    pass: z.string().nullable(),
  }),
});
export type CalloutView = z.infer<typeof calloutView>;

export const calloutRow = z.object({
  id: calloutId,
  state: calloutState,
  with: z.array(z.string()),
  challenger: z.string(),
  roundMin: z.number().int(),
  startAt: z.number().nullable(),
  room: roomId.nullable(),
  /** needs this person's answer */
  needsReply: z.boolean(),
  at: z.number(),
});
export const myCallouts = z.object({
  /** waiting for this person's answer */
  incoming: z.array(calloutRow),
  /** this person's, not finished */
  outgoing: z.array(calloutRow),
  /** accepted or live, this person in it */
  upcoming: z.array(calloutRow),
  past: z.array(calloutRow),
});
export type MyCallouts = z.infer<typeof myCallouts>;

/** a public show: an accepted or live callout */
export const showRow = z.object({
  callout: calloutId,
  state: z.enum(['accepted', 'live']),
  startAt: z.number().nullable(),
  roundMin: z.number().int(),
  players: z.array(z.object({ handle: z.string(), displayName: z.string().nullable() })),
  watch: z.string().nullable(),
});
export type ShowRow = z.infer<typeof showRow>;

/** One person on an upcoming duel: an account holder (a handle and a picture, as a public profile shows them). Guests with
 *  no account are not named; they are counted in `guests`. */
export const duelPlayer = z.object({
  handle: z.string(),
  /** null on a private profile */
  displayName: z.string().nullable(),
  image: z.string().nullable(),
});
/** A duel on the public list: an accepted callout's room, or a hosted show its host chose to list. */
export const upcomingRow = z.object({
  /** the room: the watch page is /w/<room> */
  room: roomId,
  /** a callout, or a show a host listed */
  kind: z.enum(['callout', 'show']),
  name: z.string(),
  state: z.enum(['upcoming', 'live']),
  /** when it starts (ms): the scheduled time; null for a duel already on air that was started at once */
  startAt: z.number().nullable(),
  roundMin: z.number().int(),
  mode: roomMode,
  /** how many seats the field has */
  size: z.number().int(),
  play: z.enum(['paper', 'floor', 'canvas']),
  players: z.array(duelPlayer),
  /** seats held by people with no account */
  guests: z.number().int(),
  /** the duel's page: /x/<callout> for a callout, /s/<room> for a listed show */
  href: z.string(),
});
export type UpcomingRow = z.infer<typeof upcomingRow>;

/** The public page of a listed show (/s/<room>): what a stranger may know about it before it starts. */
export const showView = z.object({
  room: roomId,
  name: z.string(),
  state: z.enum(['upcoming', 'live', 'ended']),
  startAt: z.number().nullable(),
  roundMin: z.number().int(),
  mode: roomMode,
  size: z.number().int(),
  play: z.enum(['paper', 'floor', 'canvas']),
  host: duelPlayer.nullable(),
  /** the host takes a seat and trades too */
  hostPlays: z.boolean(),
  players: z.array(duelPlayer),
  guests: z.number().int(),
  sponsor: z.object({ name: z.string(), logo: z.string().nullable(), url: z.string().nullable() }).nullable(),
  /** set when the room belongs to a callout: its own page is /x/<callout> */
  callout: calloutId.nullable(),
  watch: z.string(),
  /** whether the signed-in viewer is in this duel (the host, or holds a seat) */
  involved: z.boolean(),
});
export type ShowView = z.infer<typeof showView>;

export const notification = z.object({
  id: z.number().int(),
  kind: z.string(),
  title: z.string(),
  body: z.string(),
  href: z.string(),
  at: z.number(),
  read: z.boolean(),
});
export type Notification = z.infer<typeof notification>;

export const reportBody = z.object({ why: z.string().min(3).max(300) });
export const adminReport = z.object({
  id: z.number().int(),
  at: z.number(),
  kind: z.enum(['callout', 'profile']),
  target: z.string(),
  why: z.string(),
  reporter: z.string().nullable(),
  state: z.enum(['open', 'dismissed', 'actioned']),
  note: z.string().nullable(),
});
export type AdminReport = z.infer<typeof adminReport>;

const idParams = z.object({ id: calloutId });
const handleParams = z.object({ handle: z.string().min(3).max(20) });

/** whether the signed-in person can call someone out, and who that is (the form shows it as they pick) */
export const calloutCheck = z.object({
  ok: z.boolean(),
  /** why not, as a code (self_callout, no_profile, not_allowed, callouts_off, not_connected) and in words */
  code: z.string().nullable(),
  why: z.string().nullable(),
  /** following them would make it possible */
  follow: z.boolean(),
  person: z.object({ handle: z.string(), displayName: z.string().nullable(), image: z.string().nullable() }).nullable(),
});
export type CalloutCheck = z.infer<typeof calloutCheck>;

export const social = c.router({
  checkCallout: {
    method: 'GET',
    path: '/v1/callouts/check',
    query: z.object({ to: z.string().min(1).max(21) }),
    responses: { 200: calloutCheck, ...errors },
    summary: 'Can I call this handle out? The same rules as sending one; nothing is written.',
  },
  createCallout: {
    method: 'POST',
    path: '/v1/callouts',
    body: createCallout,
    responses: { 200: calloutView, ...errors },
    summary:
      'Call out someone you follow, who follows you, or who takes callouts from anyone. 5 open at a time; they answer at the callout’s page.',
  },
  getCallout: {
    method: 'GET',
    path: '/v1/callouts/:id',
    pathParams: idParams,
    responses: { 200: calloutView, ...errors },
    summary: 'A callout page: public, with what this viewer may do.',
  },
  replyCallout: {
    method: 'POST',
    path: '/v1/callouts/:id/reply',
    pathParams: idParams,
    body: calloutReply,
    responses: { 200: calloutView, ...errors },
    summary: 'The person called out accepts or declines. Accepting makes the room.',
  },
  cancelCallout: {
    method: 'POST',
    path: '/v1/callouts/:id/cancel',
    pathParams: idParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: calloutView, ...errors },
    summary: 'The challenger withdraws it (before it is on air).',
  },
  rematchCallout: {
    method: 'POST',
    path: '/v1/callouts/:id/rematch',
    pathParams: idParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: calloutView, ...errors },
    summary: 'A new callout to the same person, starting now, from a finished one this person was in.',
  },
  reportCallout: {
    method: 'POST',
    path: '/v1/callouts/:id/report',
    pathParams: idParams,
    body: reportBody,
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'Report a callout (a name, harassment) to the operator.',
  },
  calloutCard: {
    method: 'GET',
    path: '/v1/callouts/:id/card.png',
    pathParams: idParams,
    responses: { 200: c.otherResponse({ contentType: 'image/png', body: c.type<Buffer>() }), 404: apiError },
    summary: 'The callout’s share card (1200×630); once finished, the result card.',
  },
  myCallouts: {
    method: 'GET',
    path: '/v1/me/callouts',
    responses: { 200: myCallouts, ...errors },
    summary: 'This person’s callouts: waiting for their answer, theirs still open, coming up, and past.',
  },
  shows: {
    method: 'GET',
    path: '/v1/shows',
    responses: { 200: z.object({ shows: z.array(showRow) }) },
    summary: 'Live and upcoming shows people have opened to the public (accepted callouts), soonest first.',
  },
  upcoming: {
    method: 'GET',
    path: '/v1/upcoming',
    responses: { 200: z.object({ duels: z.array(upcomingRow) }) },
    summary:
      'Live and upcoming duels, soonest first: accepted callouts and shows their hosts listed. Signed in, the duels this person is in are left out.',
  },
  showView: {
    method: 'GET',
    path: '/v1/shows/:id',
    pathParams: z.object({ id: roomId }),
    responses: { 200: showView, 404: apiError },
    summary: 'The public page of a listed show or callout room.',
  },
  notifications: {
    method: 'GET',
    path: '/v1/me/notifications',
    responses: { 200: z.object({ items: z.array(notification), unread: z.number().int() }), ...errors },
    summary: 'The latest 50 notifications, newest first, and how many are unread.',
  },
  readNotifications: {
    method: 'POST',
    path: '/v1/me/notifications/read',
    body: z.object({ ids: z.array(z.number().int()).max(100).optional() }),
    responses: { 200: z.object({ unread: z.number().int() }), ...errors },
    summary: 'Mark some (or all, with no ids) as read.',
  },
  deleteNotification: {
    method: 'DELETE',
    path: '/v1/me/notifications/:id',
    pathParams: z.object({ id: z.coerce.number().int().positive() }),
    body: z.object({}).optional(),
    responses: { 200: z.object({ unread: z.number().int() }), ...errors },
    summary: 'Delete one of your notifications. Someone else’s stays.',
  },
  clearNotifications: {
    method: 'DELETE',
    path: '/v1/me/notifications',
    body: z.object({}).optional(),
    responses: { 200: z.object({ unread: z.number().int() }), ...errors },
    summary: 'Delete all of your notifications.',
  },
  block: {
    method: 'POST',
    path: '/v1/users/:handle/block',
    pathParams: handleParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: z.object({ blocked: z.literal(true) }), ...errors },
    summary: 'Block a person: they cannot call you out, and neither of you follows the other.',
  },
  unblock: {
    method: 'POST',
    path: '/v1/users/:handle/unblock',
    pathParams: handleParams,
    body: z.object({}).passthrough().optional(),
    responses: { 200: z.object({ blocked: z.literal(false) }), ...errors },
  },
  reportProfile: {
    method: 'POST',
    path: '/v1/users/:handle/report',
    pathParams: handleParams,
    body: reportBody,
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'Report a profile (name, bio, picture, behaviour) to the operator.',
  },
  adminReports: {
    method: 'GET',
    path: '/v1/admin/reports',
    query: z.object({ state: z.enum(['open', 'dismissed', 'actioned']).default('open') }),
    responses: { 200: z.object({ reports: z.array(adminReport) }), 401: apiError, 503: apiError },
    summary: 'What people reported, oldest first.',
  },
  adminReportResolve: {
    method: 'POST',
    path: '/v1/admin/reports/:id/resolve',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: z.object({
      /** dismiss it, or act: cancel the callout it is about */
      action: z.enum(['dismiss', 'cancel_callout']),
      note: z.string().min(3).max(300),
    }),
    responses: { 200: adminReport, 401: apiError, 404: apiError, 409: apiError, 503: apiError },
    summary: 'Settle a report. Audited.',
  },
});
