// Profiles: what a person shows of themselves, who follows whom, the picture, and the cards to share. The numbers on a
// profile come from the scoring engine (scoring.ts); privacy is the person's own choice (people.ts `privacy`).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { me, socialLinks } from './people';
import { badge, standing, tier } from './scoring';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/** The interests a person can show: a short list, so a board "by tag" means something and nobody types a slur. */
export const TAGS = [
  { id: 'scalper', label: 'Scalper' },
  { id: 'day_trader', label: 'Day trader' },
  { id: 'swing', label: 'Swing trader' },
  { id: 'quant', label: 'Quant' },
  { id: 'macro', label: 'Macro' },
  { id: 'technicals', label: 'Technicals' },
  { id: 'sol', label: 'SOL' },
  { id: 'btc', label: 'BTC' },
  { id: 'eth', label: 'ETH' },
  { id: 'memecoins', label: 'Memecoins' },
  { id: 'perps', label: 'Perps' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'student', label: 'Student' },
  { id: 'creator', label: 'Creator' },
  { id: 'streamer', label: 'Streamer' },
] as const;
export const tagId = z.enum(TAGS.map((t) => t.id) as [string, ...string[]]);
export const MAX_TAGS = 5;
export const tagLabel = (id: string) => TAGS.find((t) => t.id === id)?.label ?? id;

export const cardSize = z.enum(['wide', 'story']);
export type CardSize = z.infer<typeof cardSize>;
/** the share cards: 1200×630 (links, feeds) and 1080×1920 (stories) */
export const CARD = { wide: { w: 1200, h: 630 }, story: { w: 1080, h: 1920 } } as const;

/** A profile as another person may see it. A private one is the handle, the picture and the tier, nothing else (the
 *  person themselves always sees all of their own). */
export const publicProfile = z.object({
  handle: z.string(),
  private: z.boolean(),
  /** this is the signed-in person's own profile */
  self: z.boolean(),
  /** null on a private profile */
  displayName: z.string().nullable(),
  image: z.string().nullable(),
  tier: tier.nullable(),
  bio: z.string(),
  links: socialLinks,
  tags: z.array(z.object({ id: z.string(), label: z.string() })),
  memberSince: z.number().nullable(),
  /** null on a private profile */
  followers: z.number().int().nullable(),
  following: z.number().int().nullable(),
  /** the signed-in viewer follows this person */
  viewerFollows: z.boolean(),
  /** rating, season points, record, badges and results; null on a private profile */
  standing: standing.nullable(),
});
export type PublicProfile = z.infer<typeof publicProfile>;

export const followState = z.object({ following: z.boolean(), followers: z.number().int().nullable() });
export type FollowState = z.infer<typeof followState>;

export const avatarUpload = z.object({
  type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  /** the picture's bytes, base64 (the page shrinks it first; the server checks it and resizes it again) */
  image: z.string().min(100).max(2_800_000),
});

export const adminBadgeGrant = z.object({
  handle: z.string().min(3).max(20),
  badge: z.enum(['verified', 'verified_creator', 'partner']),
  /** false takes it away */
  grant: z.boolean().default(true),
});

const params = z.object({ handle: z.string().min(3).max(20) });

export const profiles = c.router({
  profile: {
    method: 'GET',
    path: '/v1/users/:handle',
    pathParams: params,
    responses: { 200: publicProfile, ...errors },
    summary: 'A profile by handle: everything for a public one, the handle, picture and tier for a private one.',
  },
  follow: {
    method: 'POST',
    path: '/v1/users/:handle/follow',
    pathParams: params,
    body: z.object({}).passthrough().optional(),
    responses: { 200: followState, ...errors },
    summary: 'Follow a person (signed in; not yourself). Following again changes nothing.',
  },
  unfollow: {
    method: 'POST',
    path: '/v1/users/:handle/unfollow',
    pathParams: params,
    body: z.object({}).passthrough().optional(),
    responses: { 200: followState, ...errors },
  },
  uploadAvatar: {
    method: 'POST',
    path: '/v1/me/avatar',
    body: avatarUpload,
    responses: { 200: me, ...errors },
    summary: 'Set the profile picture. The server checks it is a picture, crops it square and shrinks it to 256 px.',
  },
  removeAvatar: {
    method: 'POST',
    path: '/v1/me/avatar/remove',
    body: z.object({}).passthrough().optional(),
    responses: { 200: me, ...errors },
    summary: 'Go back to initials.',
  },
  avatar: {
    method: 'GET',
    path: '/v1/avatars/:id',
    pathParams: z.object({ id: z.string().regex(/^ed_[0-9a-z]{6,32}$/) }),
    responses: { 200: c.otherResponse({ contentType: 'image/webp', body: c.type<Buffer>() }), 404: apiError },
    summary: 'A person’s picture (immutable: the address carries a version).',
  },
  profileCard: {
    method: 'GET',
    path: '/v1/users/:handle/card.png',
    pathParams: z.object({ handle: z.string().min(3).max(20) }),
    query: z.object({ size: cardSize.default('wide') }),
    responses: { 200: c.otherResponse({ contentType: 'image/png', body: c.type<Buffer>() }), 404: apiError },
    summary:
      'The profile’s share card as an image, 1200×630 or (size=story) 1080×1920. Private profiles get a plain one.',
  },
  adminBadge: {
    method: 'POST',
    path: '/v1/admin/badges',
    body: adminBadgeGrant,
    responses: { 200: z.object({ badges: z.array(badge) }), 401: apiError, 404: apiError, 503: apiError },
    summary: 'Grant or take away a badge an operator gives (verified, verified creator, partner). Audited.',
  },
});
