// The live chat in every room (modules/chat). Real people only, filtered like the rest of EarnDuel. Coin predictions on a
// room are in pmarkets.ts.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const chatLine = z.object({
  id: z.string(),
  /** a handle; null for a system line */
  h: z.string().nullable(),
  txt: z.string(),
  /** a market this line announces (ASKED) */
  mkt: z.string().nullable(),
  at: z.number(),
});
export type ChatLine = z.infer<typeof chatLine>;

export const showbets = c.router({
  roomChat: {
    method: 'GET',
    path: '/v1/rooms/:id/chat',
    pathParams: z.object({ id: roomId }),
    responses: { 200: z.object({ lines: z.array(chatLine) }), 404: apiError },
  },
  sendChat: {
    method: 'POST',
    path: '/v1/rooms/:id/chat',
    pathParams: z.object({ id: roomId }),
    body: z.object({ text: z.string().min(1).max(200) }),
    responses: { 200: chatLine, ...errors },
  },
});
