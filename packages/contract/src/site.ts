// Where people come from, counted without identifying anyone: a visit beacon (counters only), and the one-time note of the link
// a person arrived by, kept on their profile after sign-in. Both are only ever read as totals in the admin area.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 429: apiError } as const;

/** the kinds of public page a visit is counted under. The browser sends the kind, never the address (a pass link carries a secret). */
export const PAGE_KINDS = [
  'home',
  'leaderboard',
  'profile',
  'watch',
  'callout',
  'recap',
  'show',
  'signin',
  'welcome',
  'legal',
  'predict',
  'play',
  'dashboard',
  'other',
] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

/** a source tag: lower-case letters, digits, dot, dash, underscore (a ?src= tag, a utm_source, or the site that sent them) */
export const sourceTag = z
  .string()
  .max(40)
  .regex(/^[a-z0-9._-]+$/);

export const site = c.router({
  siteHit: {
    method: 'POST',
    path: '/v1/hit',
    body: z.object({
      page: z.enum(PAGE_KINDS),
      src: sourceTag.optional(),
      /** the first page load of the day in this browser (the browser remembers it itself) */
      fresh: z.boolean(),
    }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary:
      'Count a visit to a public page: a counter per day, page kind and source. Nothing about the visitor is kept.',
  },
  meAttribution: {
    method: 'POST',
    path: '/v1/me/attribution',
    body: z.object({
      src: sourceTag.optional(),
      /** the handle of the person whose link they arrived by */
      ref: z
        .string()
        .max(20)
        .regex(/^[a-z0-9_]+$/)
        .optional(),
    }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'Note, once, where this person first came from. Only the first note counts; it is never shown to anyone.',
  },
});
