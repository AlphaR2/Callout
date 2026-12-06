// The prediction routes (declared in packages/contract/src/predictions.ts). app.ts spreads these into the router. The
// signed-in person comes from the session; none of these takes a user id. Everything that moves money is off unless the
// operator turned it on (ED_PREDICTIONS) and off where the request comes from a blocked region.
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { MarketAsk, Room, WalletProvider, walletProof } from '@earnduel/contract';
import type { z } from 'zod';
import { fail } from '../../core/errors';
import { listable } from '../rooms/involved';
import type { Predictions, Viewer } from './service';
import type { Rpc } from './rpc';
import type { Wallets } from './wallets';

type WalletProof = z.infer<typeof walletProof>;
type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
type Who = { user: { id: string; email: string }; profile: { handle: string | null } };
interface Sessions {
  current(req: FastifyRequest): Promise<Who | null>;
  required(req: FastifyRequest): Promise<Who>;
}

export interface PredictionRoutesDeps {
  predictions: Predictions;
  wallets: Wallets;
  rpc: Rpc;
  signedIn: Sessions;
  /** handle, 18+ and the terms are done */
  ready: (p: never) => boolean;
  enabled: boolean;
  /** upper-case ISO country codes where markets are off, and the header that carries the visitor's country */
  blocked: string[];
  countryHeader: string;
  room: (id: string) => Promise<Room>;
  /** a limit per address per hour, as the other routes use */
  limit: (max: number) => Array<(req: FastifyRequest, reply: FastifyReply) => Promise<unknown>>;
}

export function predictionRoutes(d: PredictionRoutesDeps) {
  const { predictions, wallets, signedIn } = d;
  const allowedHere = (req: FastifyRequest) => {
    const c = req.headers[d.countryHeader.toLowerCase()];
    const country = (Array.isArray(c) ? c[0] : c)?.toUpperCase();
    return !(country && d.blocked.includes(country));
  };
  /** a signed-in person who has finished onboarding */
  async function member(req: FastifyRequest): Promise<Viewer> {
    const p = await signedIn.required(req);
    if (!d.ready(p as never) || !p.profile.handle) fail(403, 'finish_profile', 'choose your handle first');
    return { id: p.user.id, handle: p.profile.handle! };
  }
  /** a member, with prediction markets on and allowed where they are */
  async function trader(req: FastifyRequest): Promise<Viewer> {
    if (!d.enabled) fail(404, 'predictions_off', 'prediction markets are not on yet');
    if (!allowedHere(req)) fail(403, 'region', 'prediction markets are not available where you are');
    return member(req);
  }
  const viewerOf = async (req: FastifyRequest): Promise<Viewer | null> => {
    const p = await signedIn.current(req);
    return p?.profile.handle ? { id: p.user.id, handle: p.profile.handle } : null;
  };
  async function show(id: string): Promise<Room> {
    const room = await d.room(id).catch(() => null);
    if (!room || !listable(room)) return fail(404, 'no_show', 'no such show');
    return room;
  }

  return {
    predictionsStatus: async ({ request, reply }: Req & Reply) => {
      void reply.header('cache-control', 'no-store');
      return {
        status: 200 as const,
        body: { enabled: d.enabled, allowedHere: allowedHere(request), cluster: 'mainnet-beta' as const },
      };
    },

    /* ---- the wallet: registered to the account, never a way in ---- */
    myWallet: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await wallets.status(p.user.id, p.user.email) };
    },
    walletLeft: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: { left: await wallets.left(p.user.id) } };
    },
    walletChallenge: async ({ request, body }: Req & { body: { address: string } }) => {
      const v = await member(request);
      return { status: 200 as const, body: await wallets.challenge(v.id, v.handle, body.address) };
    },
    linkWallet: async ({
      request,
      body,
    }: Req & {
      body: { nonce: string; address: string; proof: WalletProof; provider?: WalletProvider | undefined };
    }) => {
      const v = await member(request);
      return {
        status: 200 as const,
        body: await wallets.link(v.id, body.nonce, body.address, body.proof, body.provider),
      };
    },
    linkPrivyWallet: {
      hooks: { preHandler: d.limit(30) },
      handler: async ({ request, body }: Req & { body: { token: string } }) => {
        await member(request);
        const p = await signedIn.required(request);
        return { status: 200 as const, body: await wallets.linkPrivy(p.user.id, p.user.email, body.token) };
      },
    },
    unlinkWallet: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await wallets.unlink(p.user.id) };
    },
    solanaRpc: async ({
      request,
      body,
    }: Req & { body: { jsonrpc: '2.0'; id: string | number; method: string; params?: unknown[] | undefined } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await d.rpc.call(body, await wallets.of(v.id)) };
    },

    /* ---- markets on a show ---- */
    showMarkets: async ({ request, reply, params }: Req & Reply & { params: { id: string } }) => {
      const room = await show(params.id);
      const viewer = await viewerOf(request);
      void reply.header('cache-control', 'private, no-store');
      const m = await predictions.forShow(room, viewer);
      return {
        status: 200 as const,
        body: allowedHere(request)
          ? m
          : {
              ...m,
              enabled: false,
              canCreate: false,
              why: 'Prediction markets are not available where you are.',
              canBet: false,
              betWhy: 'Prediction markets are not available where you are.',
              templates: [],
            },
      };
    },
    previewMarket: async ({ request, params, body }: Req & { params: { id: string }; body: MarketAsk }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.preview(await show(params.id), v, body) };
    },
    createMarket: async ({ request, params, body }: Req & { params: { id: string }; body: MarketAsk }) => {
      const v = await trader(request);
      return { status: 201 as const, body: await predictions.create(await show(params.id), v, body) };
    },
    confirmMarket: async ({ request, params, body }: Req & { params: { id: string }; body: { signature: string } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.confirm(params.id, v, body.signature) };
    },
    getMarket: async ({ request, reply, params }: Req & Reply & { params: { id: string } }) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await predictions.market(params.id, await viewerOf(request)) };
    },

    /* ---- the Predictions tab ---- */
    openMarkets: async ({ request, reply }: Req & Reply) => {
      void reply.header('cache-control', 'private, no-store');
      if (!allowedHere(request)) return { status: 200 as const, body: { enabled: false, markets: [], wallet: null } };
      return { status: 200 as const, body: await predictions.openMarkets(await viewerOf(request)) };
    },
    marketActivity: async ({ reply }: Reply) => {
      void reply.header('cache-control', 'public, max-age=15');
      return { status: 200 as const, body: { items: await predictions.activity() } };
    },

    /* ---- bets ---- */
    orderMarket: async ({
      request,
      params,
      body,
    }: Req & { params: { id: string }; body: { side: 'yes' | 'no'; amountUsd: number } }) => {
      const v = await trader(request);
      return { status: 201 as const, body: await predictions.order(params.id, v, body.side, body.amountUsd) };
    },
    confirmOrder: async ({ request, params, body }: Req & { params: { id: string }; body: { signature: string } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.confirmOrder(params.id, v, body.signature) };
    },
    getOrder: async ({ request, params }: Req & { params: { id: string } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.orderStatus(params.id, v) };
    },
    myPredictions: async ({ request, reply }: Req & Reply) => {
      const v = await trader(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await predictions.mine(v) };
    },
    claimMarket: async ({ request, params }: Req & { params: { id: string } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.claim(params.id, v) };
    },
    claimFees: async ({ request, params }: Req & { params: { id: string } }) => {
      const v = await trader(request);
      return { status: 200 as const, body: await predictions.claimFees(params.id, v) };
    },
    confirmClaim: async ({ request, params }: Req & { params: { id: string }; body: { signature: string } }) => {
      await trader(request);
      await predictions.claimed(params.id);
      return { status: 200 as const, body: { ok: true as const } };
    },
  };
}
