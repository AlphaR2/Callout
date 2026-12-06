// USDC questions on the pm-AMM program (github.com/sparkfun-labs/pm-amm, MIT). The server makes, seeds and settles them;
// people buy, sell and claim from their own wallets on transactions the server builds. They are listed with the coin
// questions (`pmList`, `currency: 'usdc'`); what a wallet holds is read from the chain by the routes here. Real money:
// off unless the operator turned it on, and off in blocked regions.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { pmId, pmMarket, pmSide } from './pmarkets';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  409: apiError,
  429: apiError,
  502: apiError,
  503: apiError,
} as const;

export const PMAMM = {
  /** the same address on both clusters */
  program: 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y',
  devnet: {
    /** pm-AMM's test USDC and where to ask for some (1,000 a wallet an hour) */
    mint: '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ',
    faucet: 'https://pm-amm-devnet.vercel.app/api/faucet',
    rpc: 'https://api.devnet.solana.com',
  },
  mainnet: { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
} as const;

/** USDC base units (6 decimals) as a decimal string: 12500000 is "12.5" */
export const usdcText = (units: number) => {
  const s = String(Math.max(0, Math.trunc(units))).padStart(7, '0');
  const frac = s.slice(-6).replace(/0+$/, '');
  return s.slice(0, -6) + (frac ? '.' + frac : '');
};
const amount = z.string().regex(/^\d{1,9}(\.\d{1,6})?$/);
const cluster = z.enum(['devnet', 'mainnet-beta']);

export const pmChainInfo = z.object({
  on: z.boolean(),
  cluster: cluster.nullable(),
  /** the pm-AMM program and the USDC it takes here */
  program: z.string().nullable(),
  mint: z.string().nullable(),
  /** the most USDC a bet, and a market may hold */
  betCap: z.string().nullable(),
  marketCap: z.string().nullable(),
});
export type PmChainInfo = z.infer<typeof pmChainInfo>;

/** An unsigned transaction for the person's wallet. The browser checks it (`@earnduel/solana` checkTx with `programs` and
 *  `maxTokenOut`), has the wallet sign it, and sends the signed bytes back to be submitted. */
export const pmChainTx = z.object({
  order: z.string(),
  transaction: z.string(),
  wallet: z.string(),
  cluster,
  programs: z.array(z.string()),
  maxTokenOut: z.string(),
  expiresAt: z.number(),
  /** buy and sell: what goes in (USDC to buy, shares to sell), what should come out, the least it will take, and YES in
   *  cents before and after */
  quote: z
    .object({ in: z.string(), out: z.string(), minOut: z.string(), yes: z.number(), after: z.number() })
    .nullable(),
});
export type PmChainTx = z.infer<typeof pmChainTx>;

/** What your wallet holds on one question, read from the chain. Shares and USDC as decimal strings. */
export const pmChainMine = z.object({
  market: pmId,
  wallet: z.string(),
  yes: z.string(),
  no: z.string(),
  /** USDC selling all of a side would bring now; null: none held, or trading is over */
  yesValue: z.string().nullable(),
  noValue: z.string().nullable(),
  /** USDC to claim; null: nothing */
  claimable: z.string().nullable(),
});
export type PmChainMine = z.infer<typeof pmChainMine>;

export const pmchain = c.router({
  pmChainInfo: { method: 'GET', path: '/v1/pm/usdc', responses: { 200: pmChainInfo } },
  pmMakeMarket: {
    method: 'POST',
    path: '/v1/calls/:id/market',
    pathParams: z.object({ id: z.string() }),
    body: z.object({}),
    responses: { 200: pmMarket, ...errors },
    summary: 'The analyst makes a USDC question (and its coin twin) from their own open call.',
  },
  pmChainTx: {
    method: 'POST',
    path: '/v1/pm/usdc/:id/tx',
    pathParams: z.object({ id: pmId }),
    body: z.object({
      action: z.enum(['buy', 'sell', 'claim']),
      side: pmSide.optional(),
      /** USDC to buy with, or shares to sell */
      amount: amount.optional(),
      slippagePct: z.number().min(0.1).max(20).default(3),
    }),
    responses: { 200: pmChainTx, ...errors },
  },
  pmChainSubmit: {
    method: 'POST',
    path: '/v1/pm/usdc/orders/:order/submit',
    pathParams: z.object({ order: z.string() }),
    body: z.object({ signed: z.string().max(4000) }),
    responses: {
      200: z.object({ order: z.string(), status: z.literal('confirmed'), signature: z.string().nullable() }),
      ...errors,
    },
    summary: 'Send a signed transaction we built; answers once the chain has confirmed it.',
  },
  pmChainMine: {
    method: 'GET',
    path: '/v1/pm/usdc/:id/mine',
    pathParams: z.object({ id: pmId }),
    responses: { 200: pmChainMine, ...errors },
  },
  pmChainHeld: {
    method: 'GET',
    path: '/v1/me/pm/usdc',
    responses: {
      200: z.object({ items: z.array(z.object({ market: pmMarket, mine: pmChainMine.nullable() })) }),
      ...errors,
    },
  },
});
