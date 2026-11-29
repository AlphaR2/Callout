// People: accounts, profiles and the rooms a person was in (apps/server/src/modules/users).
// A signed-in browser carries a session cookie (httpOnly, set by the sign-in routes below); every route here reads it.
// Sign-in itself is served by Better Auth at /v1/auth/*: `authContract` declares the calls the web app makes there, with
// the shapes Better Auth answers, so the client is typed like every other route.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { displayName, edId, play, roomId, roomState } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  409: apiError,
  410: apiError,
  429: apiError,
} as const;

/** a profile's address: /u/<handle>. Lower-case letters, digits and underscores, 3 to 20. */
export const handle = z
  .string()
  .min(3, 'at least 3 characters')
  .max(20, 'at most 20 characters')
  .regex(/^[a-z0-9_]+$/, 'lower-case letters, digits and _ only');

/** Social links are user names, never addresses: the page builds the link to the network itself. */
const socialName = z
  .string()
  .max(40)
  .regex(/^@?[A-Za-z0-9_.-]{1,39}$/, 'a user name, not a link');
export const socialLinks = z
  .object({
    x: socialName,
    instagram: socialName,
    tiktok: socialName,
    linkedin: socialName,
    telegram: socialName,
  })
  .partial()
  .strict();
export type SocialLinks = z.infer<typeof socialLinks>;

export const privacy = z.enum(['public', 'private']);
/** who may call this person out: people they follow or who follow them · anyone · no one */
export const calloutsSetting = z.enum(['connections', 'anyone', 'off']);
/** what we email a person about. `activity`: their rooms, results and (later) callouts. `news`: product news, off until
 *  they turn it on (it is never tied to signing in). */
export const notify = z.object({ activity: z.boolean(), news: z.boolean() }).strict();

export const signIn = z.enum(['email', 'google']);

export const me = z.object({
  user: z.object({
    id: edId,
    email: z.string(),
    name: z.string(),
    image: z.string().nullable(),
    createdAt: z.number(),
  }),
  profile: z.object({
    handle: handle.nullable(),
    displayName: z.string(),
    bio: z.string(),
    links: socialLinks,
    privacy,
    notify,
    /** who may call this person out */
    callouts: calloutsSetting,
    adult: z.boolean(),
    terms: z.boolean(),
    /** onboarding is done (a handle, 18+ and the terms): the person may host and keep results */
    ready: z.boolean(),
  }),
  /** the ways this person signs in */
  signIns: z.array(signIn),
  /** what this server offers (Google is off until its keys are set) */
  offers: z.object({ google: z.boolean() }),
  /** what this person may do beyond the defaults: broadcast a battle (an admin grants it, or the server lets everyone);
   *  phoneBouts: this server lets bouts and solo sessions be made from a phone (ED_PHONE_BOUTS) */
  can: z.object({ broadcast: z.boolean(), phoneBouts: z.boolean() }),
});
export type Me = z.infer<typeof me>;

export const profileEdit = z
  .object({
    handle,
    displayName,
    bio: z
      .string()
      .max(160)
      .regex(/^[^<>\u0000-\u0009\u000b-\u001f]*$/, 'no markup'),
    links: socialLinks,
    privacy,
    notify,
    callouts: calloutsSetting,
    /** said once, at onboarding */
    adult: z.literal(true),
    terms: z.literal(true),
  })
  .partial()
  .strict();
export type ProfileEdit = z.infer<typeof profileEdit>;

export const myRoom = z.object({
  id: roomId,
  name: z.string(),
  play,
  size: z.number().int(),
  state: roomState,
  role: z.enum(['host', 'seat']),
  at: z.number(),
  /** when it is set to start (ms), for a room with a set time; null for one that starts when the host goes live */
  startAt: z.number().nullable(),
  /** the room's host token, for a room this person hosts (opens the console on any device they sign in on) */
  hostToken: z.string().optional(),
  /** where a seat's result is shown */
  watch: z.string(),
  /** a room this person plays in: the address of their own pass (their side of the show); absent for a room they host */
  pass: z.string().nullable().optional(),
});
export type MyRoom = z.infer<typeof myRoom>;

export const people = c.router({
  me: {
    method: 'GET',
    path: '/v1/me',
    responses: { 200: me, ...errors },
    summary: 'The signed-in person: account, profile, sign-in methods. 401 when signed out.',
  },
  updateProfile: {
    method: 'PATCH',
    path: '/v1/me/profile',
    body: profileEdit,
    responses: { 200: me, ...errors },
    summary: 'Change the profile: handle, name, bio, links, privacy, emails; and, once, 18+ and the terms.',
  },
  handleFree: {
    method: 'GET',
    path: '/v1/handles/:handle',
    pathParams: z.object({ handle: z.string().max(40) }),
    responses: { 200: z.object({ handle: z.string(), free: z.boolean(), why: z.string().nullable() }), ...errors },
    summary: 'Whether a handle can be taken (and why not).',
  },
  myRooms: {
    method: 'GET',
    path: '/v1/me/rooms',
    responses: { 200: z.object({ rooms: z.array(myRoom) }), ...errors },
    summary: 'The rooms this person hosted or played, newest first.',
  },
  claimRooms: {
    method: 'POST',
    path: '/v1/me/rooms/claim',
    body: z.object({ rooms: z.array(z.object({ id: roomId, token: z.string().max(2000) })).max(30) }),
    responses: { 200: z.object({ rooms: z.array(z.object({ id: roomId, token: z.string() })) }), ...errors },
    summary:
      'Move the rooms this browser made before signing in to this account (each proven by its host token); new host tokens back.',
  },
  exportMe: {
    method: 'GET',
    path: '/v1/me/export',
    responses: { 200: z.object({}).passthrough(), ...errors },
    summary: 'Everything kept about this person, as JSON.',
  },
  deleteMe: {
    method: 'POST',
    path: '/v1/me/delete',
    body: z.object({ confirm: z.string().max(120) }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary:
      'Delete the account (type the handle, or the email before a handle is chosen). Results stay in their rooms, no longer tied to anyone.',
  },
  keepResult: {
    method: 'POST',
    path: '/v1/invites/:token/keep',
    pathParams: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22,64}$/) }),
    body: z.object({}).passthrough().optional(),
    responses: { 200: z.object({ kept: z.literal(true), handle: handle.nullable() }), ...errors },
    summary: 'Link this pass (and its seat) to the signed-in person, so the result is theirs. A pass is linked once.',
  },
});

/* ---------------- sign-in (served by Better Auth at /v1/auth/*) ---------------- */
const ok = z.object({}).passthrough();
const authErrors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  422: apiError,
  429: apiError,
} as const;
const email = z.string().max(254);
export const authContract = c.router(
  {
    sendCode: {
      method: 'POST',
      path: '/v1/auth/email-otp/send-verification-otp',
      body: z.object({ email, type: z.literal('sign-in') }),
      responses: { 200: ok, ...authErrors },
      summary: 'Email a 6-digit sign-in code (and a link that signs in with it). New addresses become accounts.',
    },
    signInWithCode: {
      method: 'POST',
      path: '/v1/auth/sign-in/email-otp',
      body: z.object({ email, otp: z.string().max(12) }),
      responses: { 200: ok, ...authErrors },
    },
    signInSocial: {
      method: 'POST',
      path: '/v1/auth/sign-in/social',
      body: z.object({
        provider: z.literal('google'),
        callbackURL: z.string(),
        newUserCallbackURL: z.string().optional(),
        errorCallbackURL: z.string().optional(),
        disableRedirect: z.boolean().optional(),
      }),
      responses: { 200: z.object({ url: z.string().optional(), redirect: z.boolean() }).passthrough(), ...authErrors },
      summary: "Google's sign-in page address; the browser goes there, and Google returns to /v1/auth/callback/google.",
    },
    linkSocial: {
      method: 'POST',
      path: '/v1/auth/link-social',
      body: z.object({
        provider: z.literal('google'),
        callbackURL: z.string(),
        errorCallbackURL: z.string().optional(),
      }),
      responses: { 200: z.object({ url: z.string().optional(), redirect: z.boolean() }).passthrough(), ...authErrors },
      summary: 'Add Google as a way to sign in to the signed-in account.',
    },
    signOut: {
      method: 'POST',
      path: '/v1/auth/sign-out',
      body: z.object({}).passthrough(),
      responses: { 200: ok, ...authErrors },
    },
    signOutEverywhere: {
      method: 'POST',
      path: '/v1/auth/revoke-sessions',
      body: z.object({}).passthrough(),
      responses: { 200: ok, ...authErrors },
      summary: 'End every session of this account, on every device (this one too).',
    },
    requestEmailChange: {
      method: 'POST',
      path: '/v1/auth/email-otp/request-email-change',
      body: z.object({ newEmail: email }),
      responses: { 200: ok, ...authErrors },
      summary: 'Email a code to the new address.',
    },
    changeEmail: {
      method: 'POST',
      path: '/v1/auth/email-otp/change-email',
      body: z.object({ newEmail: email, otp: z.string().max(12) }),
      responses: { 200: ok, ...authErrors },
    },
  },
  { strictStatusCodes: false },
);
export type AuthContract = typeof authContract;
