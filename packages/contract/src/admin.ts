// The admin area's accounts, people and broadcasts. The login, the views and the room actions are in api.ts; the badges are
// in profiles.ts. Every route here needs an admin token except accepting an invite (the invite's own token is the proof),
// and managing admins needs the super role. Every change is written to the audit list with the admin's email.
//
// Two roles, kept deliberately simple:
//   super  the super admin set in the server settings (ADMIN_EMAIL), and anyone they make super: everything, including
//          adding, changing and removing admins
//   admin  everything else: rooms, people, broadcast access, broadcasts, moderation, results, badges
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

export const ADMIN_ROLES = ['super', 'admin'] as const;
export const adminRole = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRole>;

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
  grants: z.array(grant),
});
export type AdminPersonRow = z.infer<typeof adminPersonRow>;

export const adminGrantRow = z.object({
  grant,
  by: z.string(),
  at: z.number(),
  note: z.string(),
});
export type AdminGrantRow = z.infer<typeof adminGrantRow>;

export const adminPerson = adminPersonRow.extend({
  badges: z.array(badge),
  /** rooms this person hosted, and played in */
  hosted: z.number(),
  played: z.number(),
  /** who granted what, when and why */
  granted: z.array(adminGrantRow),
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
});
export type AdminBroadcastRow = z.infer<typeof adminBroadcastRow>;

export const adminBroadcasts = z.object({
  /** starting, live or stopping now */
  live: z.array(adminBroadcastRow),
  /** this calendar month (UTC): recorder minutes, from the recordings kept plus what is on air now */
  month: z.object({ label: z.string(), minutes: z.number(), broadcasts: z.number() }),
});
export type AdminBroadcasts = z.infer<typeof adminBroadcasts>;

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
    query: z.object({ q: z.string().min(2).max(200) }),
    responses: { 200: z.object({ people: z.array(adminPersonRow) }), ...errors },
    summary: 'Find people by handle (or the start of one), name, or exact email address. Up to 20.',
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
  adminBroadcasts: {
    method: 'GET',
    path: '/v1/admin/broadcasts',
    responses: { 200: adminBroadcasts, ...errors },
    summary: 'Broadcasts on air now, and this month’s recorder minutes.',
  },
  adminBroadcastStop: {
    method: 'POST',
    path: '/v1/admin/rooms/:id/broadcast/stop',
    pathParams: z.object({ id: roomId }),
    body: z.object({ why: z.string().max(140).optional() }).optional(),
    responses: { 200: z.object({ state: z.string() }), ...errors },
    summary: 'Stop a room’s broadcast (the battle goes on). Audited.',
  },
});
