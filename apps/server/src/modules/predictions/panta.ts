// A client for Panta's REST API (https://docs.panta.market): binary YES/NO markets on Solana, in USDC. Panta never holds a
// person's key: every call that moves money returns an unsigned transaction (or the instructions of one), the person's
// wallet signs it, we broadcast it, and Panta is told the signature so it can check the chain. This file only talks to Panta;
// what to ask, and whether the answer is safe to pass on, is decided in service.ts.
//
// Gotchas learned from running it (the owner's Metis aggregator, 2026): Panta sometimes answers 5xx, or a bare 400
// INVALID_MARKET_PARAMS with no message, for a request that works a moment later, so those are retried; a list row lags the
// market's detail (its phase can be stale), so read the detail; `pk_test_` keys return dates as ISO strings where live keys
// return Unix seconds; every path ends in a slash.
import { z } from 'zod';

/** Panta's minimum start delay (seconds) when a refusal states it: "startTime must be at least 3600s ahead of now". It is
 *  an on-chain setting with no route to read it, so we learn it from being refused. */
export function startDelayOf(e: PantaError): number | null {
  const said = [e.message, JSON.stringify(e.fields ?? {})].join(' ');
  const m = /start ?time[^.]*?at least (\d{2,7}) ?s(?:ec(?:ond)?s?)? ahead/i.exec(said);
  return m ? Number(m[1]) : null;
}

export class PantaError extends Error {
  constructor(
    readonly status: number,
    /** Panta's own error code (INVALID_MARKET_PARAMS, DUPLICATE_MARKET, QUOTE_EXPIRED, NOT_CLAIMABLE…) */
    readonly code: string,
    message: string,
    readonly fields?: Record<string, unknown>,
    /** the one field refused, when Panta names it */
    readonly field?: string,
  ) {
    super(message);
  }
}

const str = z.string();
/** a time as Panta sends it: Unix seconds (live keys) or an ISO string (test keys), as Unix seconds */
const secs = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
    const t = Date.parse(v);
    return Number.isFinite(t) ? Math.floor(t / 1000) : null;
  });

const instruction = z.object({
  programId: str,
  data: str,
  accounts: z.array(z.object({ pubkey: str, isSigner: z.boolean(), isWritable: z.boolean() })),
});
export type PantaInstruction = z.infer<typeof instruction>;

const createQuote = z.object({
  createId: str,
  expectedEventPda: str.optional(),
  paymentUsdc: str,
  liquidityInjectionUsdc: str.optional(),
  platformRevenueUsdc: str.optional(),
  marketType: str.optional(),
  expiresAt: str.optional(),
});
const createBuild = z.object({
  createId: str,
  expectedEventPda: str.optional(),
  /** a base64 unsigned versioned transaction */
  transaction: str,
  recentBlockhash: str,
  lastValidBlockHeight: z.number().optional(),
  paymentUsdc: str.optional(),
  marketType: str.optional(),
  expiresAt: str.optional(),
});
const registered = z.object({ marketId: str, status: str.optional() });
const imageUpload = z.object({
  uploadUrl: str,
  publicId: str.optional(),
  expiresAt: str.optional(),
  fields: z.record(z.union([str, z.number(), z.boolean()])),
});
const marketDetail = z
  .object({
    marketId: str.optional(),
    phase: str.nullable().optional(),
    status: str.nullable().optional(),
    resolved: z.boolean().nullable().optional(),
    isResolved: z.boolean().nullable().optional(),
    isCancelled: z.boolean().nullable().optional(),
    yesWins: z.boolean().nullable().optional(),
    yesPrice: z.union([str, z.number()]).nullable().optional(),
    noPrice: z.union([str, z.number()]).nullable().optional(),
    volumeUsdc: z.union([str, z.number()]).nullable().optional(),
    startTime: secs,
    endTime: secs,
    resolutionTime: secs,
    primaryPhaseEndTime: secs,
    cancelReason: str.nullable().optional(),
  })
  .passthrough();
export type PantaMarket = z.infer<typeof marketDetail>;
const orderQuote = z.object({
  quoteId: str,
  shares: z.union([str, z.number()]),
  avgPrice: z.union([str, z.number()]).optional(),
  feeUsdc: z.union([str, z.number()]).optional(),
  expiresAt: str.optional(),
});
const orderBuild = z.object({
  orderId: str,
  instructions: z.array(instruction),
  expectedShares: z.union([str, z.number()]).optional(),
  feeUsdc: z.union([str, z.number()]).optional(),
  recentBlockhash: str,
  lastValidBlockHeight: z.number().optional(),
  expiresAt: str.optional(),
});
const orderState = z.object({
  orderId: str,
  status: z.enum(['built', 'submitted', 'confirmed', 'failed', 'expired']),
  signature: str.nullable().optional(),
  marketId: str.optional(),
});
const positions = z.object({
  positions: z.array(
    z.object({
      marketId: str,
      side: z.enum(['yes', 'no']),
      shares: z.union([str, z.number()]),
      phase: z.string(),
      claimable: z.boolean(),
      claimed: z.boolean(),
      outcome: z.string().nullable().optional(),
    }),
  ),
});
const claimBuild = z.object({
  instructions: z.array(instruction),
  recentBlockhash: str,
  lastValidBlockHeight: z.number().optional(),
  winningShares: z.union([str, z.number()]).optional(),
  claimableFeesUsdc: z.union([str, z.number()]).optional(),
});
export type PantaPositions = z.infer<typeof positions>['positions'];
export type PantaOrderBuild = z.infer<typeof orderBuild>;
export type PantaOrderState = z.infer<typeof orderState>;
export type PantaClaimBuild = z.infer<typeof claimBuild>;

export interface CreateQuoteBody {
  wallet: string;
  question: string;
  resolutionRule: string;
  sourcesOfTruth: string[];
  category: string;
  /** Unix seconds */
  startTime: number;
  endTime: number;
  resolutionTime: number;
  imageUrl: string;
  marketType: 'standard' | 'breaking';
  eventInProgress?: boolean;
  title?: string;
  description?: string;
  region?: string;
  oracle?: string;
}

export interface PantaDeps {
  apiKey: string;
  baseUrl: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** attempts for a call that fails in a way that may pass (default 6) */
  attempts?: number;
  log?: { warn(obj: object, msg?: string): void };
}

export function createPanta(d: PantaDeps) {
  const f = d.fetch ?? globalThis.fetch;
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const attempts = d.attempts ?? 6;
  const base = d.baseUrl.replace(/\/$/, '');

  /** the trailing slash Panta wants, and the key in a header (never in the address) */
  async function call<T>(
    method: 'GET' | 'POST',
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    body?: unknown,
    userId?: string,
  ): Promise<T> {
    let last: PantaError | null = null;
    for (let i = 0; i < attempts; i++) {
      let res: Response;
      try {
        res = await f(`${base}${path}`, {
          method,
          headers: {
            'x-api-key': d.apiKey,
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(userId ? { 'x-user-id': userId } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(20_000),
        });
      } catch (e) {
        last = new PantaError(0, 'UNREACHABLE', `Panta did not answer (${(e as Error).message})`);
        await sleep(400 * (i + 1));
        continue;
      }
      const text = await res.text();
      let json: unknown;
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { message: text.slice(0, 200) };
      }
      if (res.ok) {
        const parsed = schema.safeParse(json);
        if (!parsed.success)
          throw new PantaError(
            502,
            'BAD_ANSWER',
            `Panta answered ${path} in a shape we do not know: ${parsed.error.issues[0]?.path.join('.')}`,
          );
        return parsed.data;
      }
      const j = (json && typeof json === 'object' ? json : {}) as {
        code?: string;
        message?: string;
        fields?: Record<string, unknown>;
        field?: string;
      };
      const err = new PantaError(
        res.status,
        j.code ?? `HTTP_${res.status}`,
        j.message ?? `Panta answered ${res.status}`,
        j.fields,
        j.field,
      );
      /* a request that may pass a moment later: a server fault, a rate limit, Panta's known bare 400 */
      const flaky =
        res.status >= 500 ||
        res.status === 429 ||
        (res.status === 400 &&
          err.code === 'INVALID_MARKET_PARAMS' &&
          (!j.message || /check server logs$/i.test(j.message)) &&
          !j.fields &&
          !j.field);
      if (!flaky) throw err;
      last = err;
      const wait = res.status === 429 ? Number(res.headers.get('retry-after') ?? 2) * 1000 : 500 + 500 * i;
      d.log?.warn({ path, status: res.status, code: err.code, attempt: i + 1 }, 'panta: retrying');
      await sleep(Math.min(wait, 10_000));
    }
    throw last ?? new PantaError(0, 'UNREACHABLE', 'Panta did not answer');
  }

  return {
    /** the fee, and a session for building the create transaction */
    createQuote: (body: CreateQuoteBody) => call('POST', '/markets/create/quote/', createQuote, body),
    /** the unsigned create transaction for a quote */
    createBuild: (b: { createId: string; wallet: string }) => call('POST', '/markets/create/build/', createBuild, b),
    /** after the wallet's signed transaction landed: Panta checks the chain and writes its catalogue */
    register: (b: { createId: string; signature: string }) => call('POST', '/markets/register/', registered, b),
    /** signed fields for uploading the cover image to Panta's image host */
    imageUpload: () => call('POST', '/markets/create/image-upload/', imageUpload, {}),
    /** one market, read from its detail (a list row lags it) */
    market: (id: string) => call('GET', `/markets/${encodeURIComponent(id)}/`, marketDetail),
    orderQuote: (b: { wallet: string; marketId: string; side: 'yes' | 'no'; amountUsdc: string }, userId?: string) =>
      call('POST', '/primaryorderquote/', orderQuote, b, userId),
    orderBuild: (b: { quoteId: string; wallet: string; maxSlippageBps?: number }, userId?: string) =>
      call('POST', '/primaryorderbuild/', orderBuild, b, userId),
    orderSubmit: (b: { orderId: string; signature: string; wallet: string }) =>
      call('POST', '/primaryordersubmit/', orderState.partial({ marketId: true }), b),
    orderVerify: (b: { orderId: string; signature?: string; wallet?: string }) =>
      call('POST', '/primaryorderverify/', orderState, b),
    /** a wallet's holdings (about 200 rows at most) */
    positions: (wallet: string) =>
      call('GET', `/positions/?wallet=${encodeURIComponent(wallet)}`, positions).then((r) => r.positions),
    claimBuild: (b: { wallet: string; marketId: string }) => call('POST', '/claim/build/', claimBuild, b),
    creatorFeesBuild: (b: { wallet: string; marketId: string }) =>
      call('POST', '/claim/creator-fees/build/', claimBuild, b),
  };
}
export type Panta = ReturnType<typeof createPanta>;

/** A market's outcome from its detail: yes or no once resolved, cancelled when it was, otherwise null. */
export function outcomeOf(m: Partial<PantaMarket>): 'yes' | 'no' | 'cancelled' | null {
  if (m.phase === 'cancelled' || m.isCancelled) return 'cancelled';
  const resolved = m.phase === 'resolved' || m.resolved === true || m.isResolved === true;
  if (!resolved) return null;
  return m.yesWins === true ? 'yes' : m.yesWins === false ? 'no' : null;
}

/** What Panta still holds for a wallet: positions not claimed, and the winning shares waiting (a share pays $1). */
export async function pantaHoldings(panta: Panta, wallet: string) {
  const open = (await panta.positions(wallet)).filter((p) => !p.claimed && Number(p.shares) > 0);
  return {
    positions: open.length,
    claimableUsd: open.filter((p) => p.claimable).reduce((n, p) => n + Number(p.shares), 0),
  };
}
