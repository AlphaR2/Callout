// Share links (Callout, decided 28 Nov 2026: a shared link opens our own page). His share sheet shares a trade of yours,
// an analyst's call, or a finished session of yours. The server makes the link and keeps what was shared: a trade or a
// session as it stood when shared (only your own), a call by its id (calls are public, so its page shows how it stands
// now). The page needs no account; it shows the card and a way into Callout.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 429: apiError } as const;

export const shareKind = z.enum(['trade', 'call', 'bout']);
export type ShareKind = z.infer<typeof shareKind>;
/** where each kind's page lives (`/s/` is the hosted shows' page, so a session is `/b/`) */
export const SHARE_PATH: Record<ShareKind, string> = { trade: '/t/', call: '/c/', bout: '/b/' };

const who = z.object({
  handle: z.string(),
  /** null for a private profile */
  name: z.string().nullable(),
  photo: z.string().nullable(),
});

export const shareCard = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('trade'),
    sym: z.string(),
    side: z.enum(['long', 'short']),
    lev: z.number(),
    entry: z.number(),
    /** the price when shared (open) or the exit (closed) */
    px: z.number(),
    stop: z.number().nullable(),
    take: z.number().nullable(),
    /** dollars and percent of its margin, when shared */
    pnl: z.number(),
    pct: z.number(),
    closed: z.boolean(),
    openedAt: z.number(),
  }),
  z.object({
    kind: z.literal('call'),
    /** the call's id (its page shows how it stands now) */
    call: z.string(),
    sym: z.string(),
    side: z.enum(['long', 'short']),
    tf: z.string(),
    entry: z.number(),
    tp: z.number(),
    sl: z.number(),
    text: z.string(),
    status: z.string(),
    result: z.number().nullable(),
    t0: z.number(),
  }),
  z.object({
    kind: z.literal('bout'),
    title: z.string(),
    solo: z.boolean(),
    rounds: z.number().int(),
    roundMin: z.number().int(),
    market: z.string().nullable(),
    place: z.number().int().nullable(),
    of: z.number().int(),
    pnl: z.number().nullable(),
    edge: z.number().int().nullable(),
    at: z.number(),
  }),
]);
export type ShareCard = z.infer<typeof shareCard>;

export const shareView = z.object({
  id: z.string(),
  /** who shared it (a call: the analyst) */
  by: who,
  card: shareCard,
  at: z.number(),
});
export type ShareView = z.infer<typeof shareView>;

export const shares = c.router({
  makeShare: {
    method: 'POST',
    path: '/v1/shares',
    /** `ref`: a trade's id (yours), a call's id, or a bout's id (yours, once it is over) */
    body: z.object({ kind: shareKind, ref: z.string().min(1).max(40) }),
    responses: { 200: z.object({ id: z.string(), path: z.string() }), ...errors },
    summary:
      'Make a share link: a call or a session shared again keeps its link; a trade gets a new one each time, as it stands then.',
  },
  getShare: {
    method: 'GET',
    path: '/v1/shares/:id',
    pathParams: z.object({ id: z.string().max(24) }),
    responses: { 200: shareView, 404: apiError },
    summary: 'A shared card, for its public page.',
  },
});
