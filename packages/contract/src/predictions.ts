// Prediction markets on Panta, and the public result they settle from (apps/server/src/modules/predictions). Panta's markets
// are binary YES/NO on Solana in real USDC, so this whole area is walled off from the paper game and switched on by the
// operator (`ED_PREDICTIONS`). Every question, rule and time is made from the room's own facts; nothing is typed.
import { z } from 'zod';
import { HARD_OPEN_PCT, roomId, roomMode, type RoomMode } from './domain';

const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/* ---------------- the public result of a show ---------------- */

/** One seat in the final standing. */
export const resultRow = z.object({
  /** 1 = first; null for a trader out of the ranking (a Hard contest's time rule), listed after everyone with a place */
  place: z.number().int().nullable(),
  seat: z.string(),
  /** the seat's name on the show: an account holder's @handle, a guest's typed name */
  name: z.string(),
  /** realised profit after fees, in dollars (what ranks) */
  net: z.number(),
  /** the share of the round a trade was open (per cent), and whether it fell under the rule. In a Hard contest `dq` is out of
   *  the ranking (no place). Results published before modes existed carry it as a mark that kept the place. */
  openPct: z.number().nullable(),
  dq: z.boolean(),
  /** a Paper contest: the Edge of the round that placed the seat (null: it did not count), and whether it counts */
  edge: z.number().int().nullable().optional(),
  edgeOk: z.boolean().optional(),
});
export type ResultRow = z.infer<typeof resultRow>;

/**
 * What a finished show says, frozen when it is first published and never changed after (an operator voiding a result later
 * changes the leaderboard, not this). The market rules cite it: "the winner is the seat with the highest realised profit;
 * a tie, a show that did not start and a show that did not end by <time> have no winner".
 */
export const roomResult = z.object({
  version: z.literal(1),
  room: roomId,
  name: z.string(),
  /** ended: it was played to the end; closed: it ended before the bell, so nothing was played */
  status: z.enum(['ended', 'closed']),
  roundMin: z.number().int(),
  size: z.number().int(),
  /** Easy or Hard; absent on results published before modes existed */
  mode: roomMode.optional(),
  /** what placed the seats: Callout's Edge (a Paper contest), realised profit, or a bout's own places (the stage reached,
   *  then Edge); absent on results published before Edge, and on a bout stopped before its last bell */
  rankedOn: z.enum(['edge', 'profit', 'bout']).optional(),
  /** the scheduled start (ms), when the host set one */
  scheduledStart: z.number().nullable(),
  /** when the bell rang, and when the show ended (ms) */
  startedAt: z.number().nullable(),
  endedAt: z.number(),
  /** the one seat with the highest realised profit among those still in the ranking; null for a tie, when nothing was played
   *  or when every trader is out */
  winner: z.string().nullable(),
  tie: z.boolean(),
  rows: z.array(resultRow),
});
export type RoomResult = z.infer<typeof roomResult>;

export const publishedResult = z.object({
  result: roomResult,
  /** the result as a compact JWS (EdDSA) signed with a key published at /v1/results/jwks.json, or null when the server has
   *  no result key. Its payload is exactly `result`. */
  jws: z.string().nullable(),
  kid: z.string().nullable(),
  publishedAt: z.number(),
});
export type PublishedResult = z.infer<typeof publishedResult>;

/**
 * How a show's winner is decided, in the words a market's rule and the public result page both use (one place, so they never
 * differ). Panta has no void: every case has to end as a YES or a NO, so a tie, a show that did not start and a show that
 * did not end in time all have no winner.
 */
/** How a contest's winner is decided, in the words a market's rule and the result page use. */
export function resultRule(mode: RoomMode, rankedOn: 'edge' | 'profit' | 'bout' = 'profit'): string {
  if (rankedOn === 'bout')
    return (
      'This is a bout on Paper. Players are placed by the stage they reached, then on Edge in the last heat they played: ' +
      'profit measured against the risk taken, from -100 to +100, where a round counts when a position of at least $10,000 ' +
      'was held for 30% of it (or such a position lost). Equal stage and Edge is broken by realised profit after fees in ' +
      'that heat, and equal on that too is a tie, which has no winner. A player who leaves is placed last.'
    );
  if (rankedOn === 'edge')
    return (
      'This is a Paper contest, ranked on Edge: profit measured against the risk taken, from -100 to +100. A round counts when ' +
      'a position of at least $10,000 was held for 30% of it (or such a position lost). The winner is the trader with the highest ' +
      'Edge in the final; equal Edge is broken by realised profit after fees, and equal on both is a tie, which has no winner. ' +
      'A trader who is locked out or leaves is placed last. A contest that does not start, or has not ended by the resolution time, has no winner.'
    );
  const tie =
    'Equal profit at the top is a tie, and a tie has no winner. A contest that does not start, or has not ended by the resolution time, has no winner.';
  return mode === 'hard'
    ? 'This is a Hard contest: in each round a trader must have a trade open for at least ' +
        `${HARD_OPEN_PCT}% of the time (counted after the round's first two minutes). A trader under that is out of the ranking: ` +
        'listed after everyone, with no place. The winner is the trader still in the ranking with the highest realised profit, ' +
        `after fees, when the contest ends; if every trader is out, there is no winner. ${tie}`
    : `The winner is the trader with the highest realised profit, after fees, when the contest ends. ${tie}`;
}

/* ---------------- Solana and Panta, pinned ---------------- */

/** The addresses a transaction may touch, written here and pinned in the browser's checks: never taken from an answer the
 *  server or Panta gives. */
export const SOLANA = {
  cluster: 'mainnet-beta',
  usdcMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  pantaProgram: '6gM5afTQBq5VZCfgpGqcsqzfWd5maLSCKWtGjbEobZMp',
  /** USDC has 6 decimals: amounts travel as text in base units ("20000000" is 20 USDC) */
  usdcDecimals: 6,
} as const;

/** Limits of the first release (the server enforces them; the pages draw their forms from them). */
export const PREDICT = {
  /** a bet, in dollars */
  minBetUsd: 1,
  maxBetUsd: 250,
  /** after the scheduled end, how long the resolution time waits for a late show */
  resolutionGraceMs: 60 * 60_000,
} as const;

export const marketTemplate = z.enum(['win', 'beat', 'top', 'profit', 'margin']);
export type MarketTemplate = z.infer<typeof marketTemplate>;

/** a seat a market can be about */
export const marketSeat = z.object({
  seat: z.string(),
  name: z.string(),
  handle: z.string().nullable(),
  image: z.string().nullable(),
});
export type MarketSeat = z.infer<typeof marketSeat>;

export const predictionState = z.enum(['pending', 'open', 'resolved', 'cancelled']);
/** One prediction market on a show. Prices are what a YES or NO share costs, between 0 and 1. Money is USDC in dollars as text. */
export const marketView = z.object({
  id: z.string(),
  room: roomId,
  template: marketTemplate,
  subject: marketSeat,
  other: marketSeat.nullable(),
  n: z.number().int().nullable(),
  title: z.string(),
  question: z.string(),
  rule: z.string(),
  marketType: z.enum(['standard', 'breaking']),
  /** pending until Panta has the market; open while it can be bet on; resolved (with its outcome) or cancelled */
  state: predictionState,
  /** the phase on Panta: primary (a bonding curve, the only phase EarnDuel can buy in), secondary (traded on panta.market) */
  phase: z.enum(['primary', 'secondary', 'resolved', 'cancelled']).nullable(),
  yesPrice: z.string().nullable(),
  noPrice: z.string().nullable(),
  volumeUsd: z.string().nullable(),
  /** ms */
  startsAt: z.number(),
  endsAt: z.number(),
  resolvesAt: z.number(),
  /** until when EarnDuel offers a buy (the end of Panta's primary phase, or the show's start if sooner); null if it never will */
  buyUntil: z.number().nullable(),
  outcome: z.enum(['yes', 'no', 'cancelled']).nullable(),
  creator: z.object({ handle: z.string(), image: z.string().nullable() }).nullable(),
  /** this viewer made it */
  mine: z.boolean(),
  /** the public result it settles from */
  sources: z.array(z.string()),
  /** the market's cover (the market pass), on Panta's image host */
  image: z.string().nullable(),
});
export type MarketView = z.infer<typeof marketView>;

export const templateOption = z.object({
  template: marketTemplate,
  label: z.string(),
  hint: z.string(),
  /** needs a second seat */
  other: z.boolean(),
  /** the choices for n (a place, or dollars), when it needs one */
  n: z.array(z.number().int()).nullable(),
  nUnit: z.enum(['place', 'usd']).nullable(),
});

export const showMarkets = z.object({
  /** prediction markets are on in this region */
  enabled: z.boolean(),
  /** this viewer may make a market on this show, and if not why */
  canCreate: z.boolean(),
  why: z.string().nullable(),
  /** this viewer may bet on the show's markets, and if not why (in the show, signed out, blocked…) */
  canBet: z.boolean(),
  betWhy: z.string().nullable(),
  /** the last moment to make one (ms) */
  createUntil: z.number().nullable(),
  seats: z.array(marketSeat),
  templates: z.array(templateOption),
  markets: z.array(marketView),
  /** the viewer's registered wallet */
  wallet: z.string().nullable(),
});
export type ShowMarkets = z.infer<typeof showMarkets>;

/** An open market on the Predictions tab, with the duel it is about and whether this viewer may bet on it. */
export const openMarket = z.object({
  market: marketView,
  show: z.object({ id: roomId, name: z.string(), href: z.string(), startAt: z.number().nullable() }),
  canBet: z.boolean(),
  betWhy: z.string().nullable(),
});
export type OpenMarket = z.infer<typeof openMarket>;
export const openMarkets = z.object({
  /** prediction markets are on, and allowed where this viewer is */
  enabled: z.boolean(),
  /** open to bets, the soonest to close first */
  markets: z.array(openMarket),
  /** the viewer's registered wallet */
  wallet: z.string().nullable(),
});
export type OpenMarkets = z.infer<typeof openMarkets>;

/** Something that happened on the markets: a market made, a bet, a result. A bet names who made it, never how much or which
 *  side. */
export const marketActivity = z.object({
  kind: z.enum(['market', 'bet', 'resolved']),
  at: z.number(),
  /** who made the market or the bet (an @handle without the @); null for a result */
  handle: z.string().nullable(),
  outcome: z.enum(['yes', 'no', 'cancelled']).nullable(),
  market: z.object({ id: z.string(), question: z.string(), href: z.string() }),
});
export type MarketActivity = z.infer<typeof marketActivity>;

export const marketAsk = z.object({
  template: marketTemplate,
  subject: z.string(),
  other: z.string().optional(),
  n: z.number().int().optional(),
});
export type MarketAsk = z.infer<typeof marketAsk>;

export const marketPreview = z.object({
  title: z.string(),
  question: z.string(),
  rule: z.string(),
  marketType: z.enum(['standard', 'breaking']),
  startsAt: z.number(),
  endsAt: z.number(),
  resolvesAt: z.number(),
  sources: z.array(z.string()),
  /** the market for this question, if someone already made it: bet on that one */
  existing: marketView.nullable(),
});

/** An unsigned transaction for the person's wallet. The browser checks it against its own pinned rules before the wallet
 *  sees it; `wallet` is who must sign and pay. */
export const unsignedTx = z.object({
  /** base64, a versioned transaction with empty signature slots */
  transaction: z.string(),
  wallet: z.string(),
  /** the most USDC the transaction may take from the wallet, in base units, as the person was told (null: none) */
  maxTokenOut: z.string().nullable(),
  /** the blockhash expires after about 60 seconds: the browser signs and sends within it, or asks again */
  expiresAt: z.number(),
});
export type UnsignedTx = z.infer<typeof unsignedTx>;
export const signed = z.object({ signature: z.string() });

export const createdMarket = z.object({
  market: marketView,
  /** what Panta charges to create it, in dollars (USDC) */
  feeUsd: z.string(),
  tx: unsignedTx,
});
export const orderStarted = z.object({
  order: z.string(),
  market: marketView,
  /** shares expected, the fee, and what leaves the wallet, in dollars */
  shares: z.string(),
  feeUsd: z.string(),
  totalUsd: z.string(),
  tx: unsignedTx,
});
export const orderStatus = z.object({
  order: z.string(),
  status: z.enum(['built', 'submitted', 'confirmed', 'failed', 'expired']),
});

export const predictionPosition = z.object({
  market: marketView,
  side: z.enum(['yes', 'no']),
  shares: z.string(),
  claimable: z.boolean(),
  claimed: z.boolean(),
});
export const myPredictions = z.object({
  wallet: z.string().nullable(),
  positions: z.array(predictionPosition),
  /** markets this person made, with the creator fees they can claim */
  created: z.array(z.object({ market: marketView, feesUsd: z.string().nullable() })),
});

/** connected: their own wallet, proven by a signature. created: made for them by a wallet provider, with their email. */
export const walletKind = z.enum(['connected', 'created']);
export type WalletKind = z.infer<typeof walletKind>;
/** the wallet's maker, for the label shown; `other`: connected, without saying which */
export const walletProvider = z.enum(['phantom', 'solflare', 'backpack', 'privy', 'other']);
export type WalletProvider = z.infer<typeof walletProvider>;
export const walletView = z.object({
  address: z.string().nullable(),
  linkedAt: z.number().nullable(),
  kind: walletKind.nullable(),
  provider: walletProvider.nullable(),
});
/** what markets still hold for a wallet: open positions, and winnings not yet claimed in dollars */
export const walletHoldings = z.object({ positions: z.number().int(), claimableUsd: z.number() });
export const walletStatus = walletView.extend({
  /** what the linked wallet holds on each chain real-money markets run on (whole units; null: could not be read) */
  balances: z.array(
    z.object({ cluster: z.enum(['mainnet-beta', 'devnet']), usdc: z.string().nullable(), sol: z.string().nullable() }),
  ),
  /** "Create a wallet": the Privy app to use and the one email its code may go to (this account's). null: not offered */
  create: z.object({ appId: z.string(), email: z.string() }).nullable(),
});
export const walletRemoved = walletView.extend({
  /** still in the wallet that was removed; null: could not be read just now */
  left: walletHoldings.nullable(),
});
/**
 * How a wallet proves the address is its own. Either a signed off-chain message (what ConnectorKit asks wallets for: the
 * signature and the exact bytes the wallet signed, whose body is the challenge), or, for a wallet that cannot sign messages,
 * a transaction signed but never sent: one memo instruction holding the challenge and a blockhash of zeros, which can never
 * land on the chain.
 */
export const walletProof = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('message'), signature: z.string(), signed: z.string() }),
  z.object({ kind: z.literal('transaction'), transaction: z.string() }),
]);
export const walletChallenge = z.object({ nonce: z.string(), message: z.string(), expiresAt: z.number() });

export const predictionsStatus = z.object({
  /** switched on by the operator */
  enabled: z.boolean(),
  /** allowed where this request comes from */
  allowedHere: z.boolean(),
  cluster: z.literal('mainnet-beta'),
});

const rpcCall = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]),
  method: z.string(),
  params: z.array(z.unknown()).optional(),
});

export const predictions = {
  resultKeys: {
    method: 'GET',
    path: '/v1/results/jwks.json',
    responses: { 200: z.object({ keys: z.array(z.record(z.unknown())) }) },
    summary: 'The public keys a show’s result is signed with (a JWK Set). Public.',
  },
  roomResult: {
    method: 'GET',
    path: '/v1/results/rooms/:id',
    pathParams: z.object({ id: roomId }),
    responses: { 200: publishedResult, 404: apiError },
    summary: 'The final result of a show, frozen once published and signed with the server’s result key. Public.',
  },
  predictionsStatus: {
    method: 'GET',
    path: '/v1/predictions/status',
    responses: { 200: predictionsStatus },
    summary: 'Whether prediction markets are on, and allowed where this request comes from. Public.',
  },
  myWallet: {
    method: 'GET',
    path: '/v1/me/wallet',
    responses: { 200: walletStatus, ...errors },
    summary: 'The Solana wallet registered to this account, its balances, and whether one can be created here.',
  },
  walletLeft: {
    method: 'GET',
    path: '/v1/me/wallet/holdings',
    responses: { 200: z.object({ left: walletHoldings.nullable() }), ...errors },
    summary: 'Open positions and unclaimed winnings in the linked wallet, to say before it is removed.',
  },
  walletChallenge: {
    method: 'POST',
    path: '/v1/me/wallet/challenge',
    body: z.object({ address: z.string().min(32).max(44) }),
    responses: { 200: walletChallenge, ...errors },
    summary:
      'A message to sign with the wallet to prove it is theirs (a signature, never a transaction; it costs nothing).',
  },
  linkWallet: {
    method: 'POST',
    path: '/v1/me/wallet',
    body: z.object({
      nonce: z.string(),
      address: z.string().min(32).max(44),
      proof: walletProof,
      /** which wallet signed, for the label */
      provider: walletProvider.exclude(['privy']).optional(),
    }),
    responses: { 200: walletView, ...errors },
    summary:
      'Register the wallet to this account, with the signed message. Replaces the one before; one wallet belongs to one account.',
  },
  linkPrivyWallet: {
    method: 'POST',
    path: '/v1/me/wallet/privy',
    body: z.object({ token: z.string().min(20).max(4000) }),
    responses: { 200: walletView, ...errors },
    summary:
      'Register the wallet Privy made: send Privy’s access token. The server reads that user from Privy; its email must be this account’s (409 privy_email).',
  },
  unlinkWallet: {
    method: 'POST',
    path: '/v1/me/wallet/remove',
    body: z.object({}),
    responses: { 200: walletRemoved, ...errors },
    summary: 'Remove the registered wallet from this account (always allowed). Says what is still in it.',
  },
  solanaRpc: {
    method: 'POST',
    path: '/v1/solana/rpc',
    body: rpcCall,
    responses: { 200: z.unknown(), ...errors },
    summary:
      'A few read and simulate calls to Solana, through the server (its RPC key stays on the server). Signed in only.',
  },
  showMarkets: {
    method: 'GET',
    path: '/v1/shows/:id/markets',
    pathParams: z.object({ id: roomId }),
    responses: { 200: showMarkets, 404: apiError },
    summary: 'The prediction markets on a show, what can be asked, and whether this viewer may make one. Public.',
  },
  previewMarket: {
    method: 'POST',
    path: '/v1/shows/:id/markets/preview',
    pathParams: z.object({ id: roomId }),
    body: marketAsk,
    responses: { 200: marketPreview, ...errors },
    summary:
      'The question, rule and times a market would have, made from the show’s facts. Writes nothing and asks Panta nothing.',
  },
  createMarket: {
    method: 'POST',
    path: '/v1/shows/:id/markets',
    pathParams: z.object({ id: roomId }),
    body: marketAsk,
    responses: { 201: createdMarket, ...errors },
    summary:
      'Start a market: Panta’s fee and the unsigned transaction to create it. The market is open once the signed transaction is confirmed.',
  },
  confirmMarket: {
    method: 'POST',
    path: '/v1/markets/:id/confirm',
    pathParams: z.object({ id: z.string() }),
    body: signed,
    responses: { 200: marketView, ...errors },
    summary: 'The wallet signed and the transaction was sent: Panta checks the chain and registers the market.',
  },
  getMarket: {
    method: 'GET',
    path: '/v1/markets/:id',
    pathParams: z.object({ id: z.string() }),
    responses: { 200: marketView, 404: apiError },
    summary: 'One market. Public.',
  },
  orderMarket: {
    method: 'POST',
    path: '/v1/markets/:id/orders',
    pathParams: z.object({ id: z.string() }),
    body: z.object({
      side: z.enum(['yes', 'no']),
      amountUsd: z.number().min(PREDICT.minBetUsd).max(PREDICT.maxBetUsd),
    }),
    responses: { 201: orderStarted, ...errors },
    summary: 'Buy YES or NO shares: Panta’s quote and the unsigned transaction.',
  },
  confirmOrder: {
    method: 'POST',
    path: '/v1/orders/:id/confirm',
    pathParams: z.object({ id: z.string() }),
    body: signed,
    responses: { 200: orderStatus, ...errors },
    summary: 'The wallet signed and the buy was sent: tell Panta the signature.',
  },
  getOrder: {
    method: 'GET',
    path: '/v1/orders/:id',
    pathParams: z.object({ id: z.string() }),
    responses: { 200: orderStatus, ...errors },
    summary: 'Where a buy stands.',
  },
  openMarkets: {
    method: 'GET',
    path: '/v1/predictions/markets',
    responses: { 200: openMarkets },
    summary: 'Every market open to bets on an upcoming duel, the soonest to close first. Public.',
  },
  marketActivity: {
    method: 'GET',
    path: '/v1/predictions/activity',
    responses: { 200: z.object({ items: z.array(marketActivity) }) },
    summary: 'The latest on the markets: made, bet on (who, never how much or which side), resolved. Public.',
  },
  myPredictions: {
    method: 'GET',
    path: '/v1/me/predictions',
    responses: { 200: myPredictions, ...errors },
    summary: 'This person’s bets and the markets they made.',
  },
  claimMarket: {
    method: 'POST',
    path: '/v1/markets/:id/claim',
    pathParams: z.object({ id: z.string() }),
    body: z.object({}),
    responses: { 200: z.object({ shares: z.string(), tx: unsignedTx }), ...errors },
    summary: 'Claim winnings on a resolved market: the unsigned transaction.',
  },
  claimFees: {
    method: 'POST',
    path: '/v1/markets/:id/fees',
    pathParams: z.object({ id: z.string() }),
    body: z.object({}),
    responses: { 200: z.object({ feesUsd: z.string(), tx: unsignedTx }), ...errors },
    summary: 'Claim the creator fees on a market this person made: the unsigned transaction.',
  },
  confirmClaim: {
    method: 'POST',
    path: '/v1/markets/:id/claimed',
    pathParams: z.object({ id: z.string() }),
    body: signed,
    responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    summary: 'The wallet signed a claim and it was sent: look again at Panta.',
  },
} as const;
