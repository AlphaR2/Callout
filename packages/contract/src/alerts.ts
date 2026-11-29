// Alerts and saved settings (seam 8 of the Callout integration). His alerts, checked on the server (decided 26 Nov 2026:
// shown in the app only); his settings, followed coins and analysts and what was seen, saved on the person's profile.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/** at most this many alerts watching at once, per person (a safeguard: his design has no limit) */
export const ALERTS_MAX = 50;

const base = { sym: z.string().min(1).max(20), tf: z.string().max(4), px0: z.number().positive() };
/** his rule kinds, all checked on the server */
export const alertRule = z.discriminatedUnion('k', [
  z.object({ k: z.literal('price'), ...base, v: z.number().positive(), dir: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({
    k: z.literal('move'),
    ...base,
    pct: z.number().positive().max(80),
    dir: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  }),
  z.object({
    k: z.literal('pnl'),
    ...base,
    v: z.number().min(0),
    unit: z.enum(['$', '%']),
    dir: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({ k: z.literal('liq'), ...base, pct: z.number().positive().max(100) }),
  /* seam 3: an analyst's call closing, and the callers' lean on a market turning the side you want */
  z.object({ k: z.literal('callClose'), ...base, call: z.string().max(32) }),
  z.object({ k: z.literal('lean'), ...base, want: z.enum(['long', 'short']) }),
  /* seam 7: Zuby's forecast on the market's timeframe turning bullish (1) or bearish (−1) */
  z.object({ k: z.literal('zuby'), ...base, want: z.union([z.literal(1), z.literal(-1)]) }),
]);
export type AlertRuleWire = z.infer<typeof alertRule>;

export const alertView = z.object({
  id: z.string(),
  text: z.string(),
  rule: alertRule,
  status: z.enum(['on', 'fired']),
  createdAt: z.number(),
  firedAt: z.number().nullable(),
  /** what happened, as one sentence (e.g. "BTC is above 99,000") */
  fact: z.string().nullable(),
});
export type AlertView = z.infer<typeof alertView>;

export const alerts = c.router({
  myAlerts: {
    method: 'GET',
    path: '/v1/me/alerts',
    responses: { 200: z.object({ alerts: z.array(alertView) }), 401: apiError },
    summary: 'Your alerts: watching, and the latest that happened.',
  },
  addAlert: {
    method: 'POST',
    path: '/v1/me/alerts',
    body: z.object({ text: z.string().min(1).max(200), rule: alertRule }),
    responses: { 200: alertView, ...errors },
  },
  removeAlert: {
    method: 'POST',
    path: '/v1/me/alerts/:id/remove',
    pathParams: z.object({ id: z.string().min(1).max(32) }),
    body: z.object({}).optional(),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
  },
  myPrefs: {
    method: 'GET',
    path: '/v1/me/prefs',
    responses: { 200: z.object({ prefs: z.record(z.string(), z.unknown()) }), 401: apiError },
    summary: 'His saved settings (settings, followed coins and analysts, what was seen), on your profile.',
  },
  savePrefs: {
    method: 'PUT',
    path: '/v1/me/prefs',
    body: z.object({ prefs: z.record(z.string(), z.unknown()) }),
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
  },
});
