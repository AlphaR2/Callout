// One profile for everyone in Callout (decided 27 Nov 2026), in the founder's analyst-page design at /u/<handle>. The
// header, follow and block stay EarnDuel's own (profiles.ts `profile`, `follow`, social.ts `block`); this adds what
// Callout shows under it: the Rating and season place, bout results, closed trades, and the person's activity. A
// private profile shows none of it; nor does a profile whose owner blocked you or you blocked. A person's open
// positions are never shown (docs/RULES.md rule 2, third exception: closed trades only).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { calloutRating } from './points';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** how many closed trades, bouts and activity lines a profile lists (the latest) */
export const PROFILE_LISTS = { trades: 20, bouts: 10, activity: 30 } as const;

export const profileTrade = z.object({
  sym: z.string(),
  side: z.enum(['long', 'short']),
  lev: z.number(),
  entry: z.number(),
  exit: z.number(),
  /** profit or loss as a share of the margin, percent */
  pct: z.number(),
  /** how it closed: tp, sl, manual, analyst, bell, guard (EarnDuel's reasons) */
  why: z.string().nullable(),
  closedAt: z.number(),
});

export const profileBout = z.object({
  title: z.string(),
  solo: z.boolean(),
  place: z.number().int().nullable(),
  of: z.number().int(),
  edge: z.number().nullable(),
  at: z.number(),
});

export const profileActivity = z.object({
  kind: z.enum(['call', 'callSettled', 'trade', 'bout', 'badge']),
  at: z.number(),
  /** one line, as the profile shows it ("Posted a call · SOL long") */
  text: z.string(),
  /** the result, when it has one: percent for a trade or call, Edge for a bout */
  result: z.number().nullable(),
});

export const calloutProfile = z.object({
  handle: z.string(),
  /** the owner keeps their profile to themselves (and the viewer is not them): only the header shows */
  hidden: z.boolean(),
  /** holds the analyst badge: posts calls (the profile shows their calls and record) */
  analyst: z.boolean(),
  /** they follow the viewer (with the viewer following them, they are friends: a bout can call them out) */
  followsYou: z.boolean(),
  rating: calloutRating.nullable(),
  season: z.object({ points: z.number().int(), rank: z.number().int().nullable() }).nullable(),
  bouts: z.object({ played: z.number().int(), belts: z.number().int(), recent: z.array(profileBout) }).nullable(),
  trades: z.array(profileTrade),
  activity: z.array(profileActivity),
});
export type CalloutProfile = z.infer<typeof calloutProfile>;

export const calloutProfiles = c.router({
  calloutProfile: {
    method: 'GET',
    path: '/v1/users/:handle/callout',
    pathParams: z.object({ handle: z.string().min(3).max(20) }),
    responses: { 200: calloutProfile, 404: apiError },
    summary: 'What Callout shows on a profile under its header: Rating, season, bouts, closed trades and activity.',
  },
});
