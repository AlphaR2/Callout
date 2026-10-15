// The typed REST client: every call is checked against packages/contract at compile time.
import { initClient, tsRestFetchApi } from '@ts-rest/core';
import { authContract, contract } from '@earnduel/contract';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

/** a request that gets no answer is given up after this long (a server waking up can take most of a minute), so a button
 *  never spins for ever */
const TIMEOUT_MS = 60_000;
/* the session cookie (httpOnly, set by the sign-in routes) goes with every call: the server is on the same site (api. of
   the same domain; localhost locally), so the browser sends it, and the server's CORS allows exactly this origin */
const transport = {
  baseUrl: API_URL,
  baseHeaders: {},
  throwOnUnknownStatus: false,
  credentials: 'include' as const,
  api: (args: Parameters<typeof tsRestFetchApi>[0]) =>
    tsRestFetchApi({
      ...args,
      fetchOptions: {
        ...args.fetchOptions,
        credentials: 'include',
        signal: args.fetchOptions?.signal ?? AbortSignal.timeout(TIMEOUT_MS),
      },
    }),
};
export const api = initClient(contract, transport);
/** sign-in: Better Auth's routes on the server (packages/contract/src/people.ts `authContract`) */
export const authApi = initClient(authContract, transport);

/** A refusal from the server, with its code and a message written for people. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Res = { status: number; body: unknown };
/**
 * Await a call and return the body of the expected status; anything else throws an ApiFailure (offline included),
 * so React Query's error state carries a message we can show as it is.
 */
export async function data<R extends Res, S extends R['status']>(
  call: Promise<R>,
  ...ok: S[]
): Promise<Extract<R, { status: S }>['body']> {
  let r: R;
  try {
    r = await call;
  } catch (e) {
    if ((e as { name?: string })?.name === 'TimeoutError')
      throw new ApiFailure(0, 'slow', 'The server did not answer in time. It may be waking up: try again in a minute.');
    throw new ApiFailure(0, 'offline', 'The server could not be reached. Check your connection and try again.');
  }
  if ((ok as number[]).includes(r.status)) return r.body as Extract<R, { status: S }>['body'];
  const b = r.body as { error?: { code?: string; message?: string } } | null;
  throw new ApiFailure(
    r.status,
    b?.error?.code ?? 'error',
    sentence(b?.error?.message ?? 'The server answered ' + r.status),
  );
}

/** Server messages are lower-case fragments ("only this room’s host can do that"); show them as sentences. */
export const sentence = (m: string) => (m ? m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.') : m);

export const bearer = (token: string | null | undefined): Record<string, string> =>
  token ? { authorization: 'Bearer ' + token } : {};

/** the HTTP status of a failure, from a thrown ApiFailure or from a Failure kept in the Redux cache (0: no answer); else null */
export const statusOf = (e: unknown): number | null =>
  e && typeof e === 'object' && typeof (e as { status?: unknown }).status === 'number'
    ? (e as { status: number }).status
    : null;

export const messageOf = (e: unknown) =>
  e instanceof ApiFailure
    ? e.message
    : statusOf(e) != null && typeof (e as { message?: unknown }).message === 'string'
      ? (e as { message: string }).message
      : 'Something went wrong. Try again.';
