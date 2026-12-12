// The Fastify app: every /v1 route from packages/contract, wired to the services. Built the same way by the server
// (index.ts) and the tests (which drive it with app.inject), so a test exercises exactly what is deployed.
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { initServer } from '@ts-rest/fastify';
import { and, eq, gte, sql } from 'drizzle-orm';
import { bouts as boutsTable, roomPeople, rooms as roomsTable } from './db/schema';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import {
  BOUT,
  contract,
  modeOf,
  type BoutEnd,
  type ChartTf,
  type InviteCheck,
  type Pass,
  type Room,
  SOLANA,
} from '@earnduel/contract';
import type { Database } from './db/client';
import { createStore } from './db/store';
import type { Env } from './core/env';
import { livekitService, type LivekitService } from './modules/video/livekit';
import { EMAIL_RE, mailService, type MailService } from './modules/mail/resend';
import { announceText } from './modules/venues/fold';
import { venueService } from './modules/venues/service';
import { COIN_SCHEDULE, COIN_SNAPSHOT, COIN_TOPUP, inlineQueue, type JobQueue } from './jobs/queue';
import { capabilities, type Capability } from './core/crypto';
import { ApiError, fail, isApiError } from './core/errors';
import { loggerOptions, requestId } from './core/log';
import { proxiedFetch } from './core/proxy';
import { launchService } from './modules/venues/launch';
import { passEmail } from './modules/mail/passemail';
import { passPNG, passSVG } from './modules/mail/passcard';
import { createDuelService, type DuelService } from './modules/rooms/duels';
import { createRoomService } from './modules/rooms/service';
import { listable } from './modules/rooms/involved';
import type { HostActions } from './modules/engine/actor';
import { createHub, type Hub } from './modules/engine/hub';
import { hyperliquidFeed } from './modules/feeds/hyperliquid';
import { DEFAULT_SYMBOLS } from '@earnduel/paper';
import { createBackfill } from './modules/feeds/backfill';
import { createPhoenixHttp } from './modules/feeds/phoenix-auth';
import { createMarketDesk, type MarketDesk } from './modules/marketdesk/service';
import { createCoinGecko } from './modules/databank/coingecko';
import { createKobo } from './modules/ngx/provider';
import { createNgx, type Ngx } from './modules/ngx/service';
import { createDatabank, type Databank, withSpot } from './modules/databank/service';
import { combineSpots } from './modules/databank/spots';
import { createHistory } from './modules/feeds/history';
import { createPrices, type Prices } from './modules/feeds/prices';
import { createDesk, type Desk } from './modules/desk/service';
import { createPoints, type Points } from './modules/points/service';
import { createProfile, type Profile } from './modules/profile/service';
import { createBouts, type Bouts } from './modules/bouts/service';
import { createAlerts, type Alerts } from './modules/alerts/service';
import { createCalls, type Calls } from './modules/calls/service';
import { createZuby, type Zuby } from './modules/zuby/service';
import { type MarketFeed, phoenixFeed, rehearsalOnlyFeed } from './modules/feeds/phoenix';
import { registerLive } from './modules/realtime/gateway';
import { cloudflareStream } from './modules/video/cloudflare-stream';
import { adminRoutes } from './modules/admin/routes';
import { createAdminService } from './modules/admin/service';
import { recordError } from './modules/admin/errors';
import { createVitals } from './modules/admin/vitals';
import type { LivekitEvent } from './modules/video/livekit';
import { egressService, type EgressService } from './modules/video/egress';
import { storageService, type StorageService } from './modules/storage/r2';
import { broadcastService } from './modules/video/broadcast';
import { recapOf } from './modules/rooms/recap';
import { createLogoService } from './modules/rooms/logos';
import { cookiePrefix, createAuth } from './modules/users/auth';
import { createUsersService } from './modules/users/service';
import { mountAuth, sessions } from './modules/users/routes';
import { peopleRoutes } from './modules/users/people';
import { createProfilesService } from './modules/users/profiles';
import { grantsService } from './modules/users/grants';
import { activityService } from './modules/users/activity';
import { attributionService } from './modules/users/attribution';
import { hitsService, looksLikeBot } from './modules/site/hits';
import { profileRoutes } from './modules/users/profile-routes';
import { createScoringService, type ScoringService } from './modules/scoring/service';
import { createNotifier } from './modules/social/notify';
import { createCalloutService, type CalloutService } from './modules/social/callouts';
import { createSafetyService } from './modules/social/safety';
import { socialRoutes } from './modules/social/routes';
import { createUpcoming } from './modules/social/upcoming';
import { createChat } from './modules/chat/service';
import { createPmarkets, type Pmarkets } from './modules/pmarkets/service';
import { deepgram } from './modules/calls/transcribe';
import { createUsdc, type Usdc } from './modules/pmarkets/usdc';
import { usdcConfig } from './modules/pmarkets/usdc-config';
import { createPmChain, type PmChain } from './modules/pmarkets/chain';
import { createHouse } from './modules/predictions/house';
import { createShares } from './modules/shares/service';
import { createResults } from './modules/predictions/results';
import { createPanta, type Panta, pantaHoldings } from './modules/predictions/panta';
import { createPredictions, type Predictions } from './modules/predictions/service';
import { createRpc } from './modules/predictions/rpc';
import { createWallets } from './modules/predictions/wallets';
import { createBalances } from './modules/predictions/balances';
import { createPrivy, type Privy } from './modules/predictions/privy';
import { predictionRoutes } from './modules/predictions/routes';
import { createPlayService, type PlayService } from './modules/play/service';
import { playRoutes } from './modules/play/routes';
import { scoringRoutes } from './modules/scoring/routes';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
  }
}

export interface AppOptions {
  env: Env;
  database: Database;
  /** the fetch used to reach venues (tests hand in the reference venue in-process) */
  fetch?: typeof fetch;
  clock?: () => number;
  mail?: MailService;
  livekit?: LivekitService;
  jobs?: JobQueue;
  logger?: boolean;
  /** the chain behind USDC questions (tests hand in their own; null: off) */
  pmChain?: PmChain | null;
  /** Paper's market data (tests hand in a feed they drive) */
  feed?: MarketFeed;
  /** run the engine's heartbeat on a timer (default: on, except in tests, which tick it themselves) */
  liveTimers?: boolean;
  /** run the paper desk's heartbeat and saves (default: on, off in tests, which drive it) */
  deskTimers?: boolean;
  /** batch everyone's prices four times a second (default: on, off in tests, which can turn it on) */
  priceTimers?: boolean;
  /** record the markets' price history from the live book (default: on with a live feed, off in tests) */
  history?: boolean;
  egress?: EgressService;
  storage?: StorageService;
  /** Build the app with its room engine held back: it answers requests and refuses sockets ("starting") until
   *  `app.startEngine()` is called. The entry point uses it so a new server can open its port while the previous one
   *  still owns the database, and only start the rooms once it holds the lock (see index.ts and engine/hub.ts). */
  deferEngine?: boolean;
  /** Panta's client (tests hand in one that talks to a fake); default: built from PANTA_API_KEY, or none */
  panta?: Panta | null;
  /** the wallet provider behind "Create a wallet" (tests hand in a fake); default: built from PRIVY_APP_ID, or none */
  privy?: Privy | null;
  /** whether a market may name sources the public cannot open; default: with a fake Panta or a Panta test key */
  privateSources?: boolean;
}

const PASS_EMAIL = 'pass-email';
/** score one finished room · rebuild every rating and point total from the results */
const SCORE_ROOM = 'score-room';
const SCORE_REBUILD = 'score-rebuild';
const ENDED = ['ended', 'closed'];

export async function buildApp(o: AppOptions): Promise<FastifyInstance> {
  const { env } = o;
  const clock = o.clock ?? Date.now;
  const app = Fastify({
    /* request lines are scrubbed of tokens and credential headers are never written (core/log.ts); every request has an id,
       also sent back as `x-request-id`, so a user's report can be found in the logs */
    logger: o.logger === false ? false : loggerOptions(env.LOG_LEVEL),
    genReqId: requestId,
    /* trust only the nearest TRUST_PROXY_HOPS proxies (the host's edge): trusting every hop lets a caller fake their
       address in X-Forwarded-For and walk past the per-address limits. A function because Fastify's types take no
       number (this is what a number does at runtime: hop i is trusted when i < n) */
    trustProxy: (_addr: string, hop: number) => hop < env.TRUST_PROXY_HOPS,
    bodyLimit: 64 * 1024,
  });

  app.addHook('onSend', async (req, reply) => void reply.header('x-request-id', req.id));
  /* a picture upload (a profile picture, a sponsor logo) or a call's voice clip is bigger than any other request: only
     those routes take up to 3 MB; every other route keeps the 64 KB limit */
  app.addHook('onRoute', (r) => {
    if (
      r.url === '/v1/me/avatar' ||
      r.url === '/v1/logos' ||
      r.url === '/v1/calls/clips' ||
      r.url === '/v1/calls/transcribe'
    )
      r.bodyLimit = 3 * 1024 * 1024;
  });
  const store = createStore(o.database.db);
  const rooms = createRoomService(store, clock, { lobbyMs: env.ED_LOBBY_MIN * 60_000 });
  const caps = capabilities(env.ROOM_SIGNING_SECRET);
  const lk = o.livekit ?? livekitService(env);
  const mailer = o.mail ?? mailService(env);
  const launch = await launchService(env, clock);
  /* one key per purpose: launch tokens, the client assertion at a venue's token step, our signed calls to a partner venue */
  /* a venue's events reach the room's actor (the director's cues, a quicker board) once the hub is up */
  let hubRef: Hub | null = null;
  let pmRef: Pmarkets | null = null;
  /* the calls service, made after the desk that tells it of copies */
  let callsRef: Calls | null = null;
  /* Zuby (seam 7), made after the desk that tells it of fades and closes */
  let zubyRef: Zuby | null = null;
  /* Callout's one profile (made with the points service, below) */
  let profileRef: Profile | null = null;
  /* every call to a venue (NectarFi allowlists one fixed address for us) goes through the forward proxy when one is set */
  const venueFetch =
    o.fetch ?? (env.VENUE_NECTARFI_PROXY_URL ? proxiedFetch(env.VENUE_NECTARFI_PROXY_URL) : globalThis.fetch);
  const venues = venueService(env, venueFetch, store, clock, {
    signer: launch.signer,
    launch,
    onActivity: (roomId, moments) => hubRef?.running(roomId)?.venueActivity(moments),
  });
  const jobs = o.jobs ?? inlineQueue(app.log);
  /* people: accounts and profiles (modules/users); the session cookie says who is asking */
  /* what an admin let people do beyond the defaults: broadcast a battle (ED_BROADCAST_ACCESS=everyone lets every host) */
  const grants = grantsService({
    db: o.database.db,
    clock,
    broadcastAccess: env.ED_BROADCAST_ACCESS,
    monthlyDefault: env.ED_BROADCAST_MONTHLY_MIN,
  });
  const users = createUsersService({
    db: o.database.db,
    clock,
    offers: { google: !!env.GOOGLE_CLIENT_ID },
    can: async (userId) => ({ broadcast: await grants.canBroadcast(userId), phoneBouts: env.ED_PHONE_BOUTS }),
  });
  const auth = createAuth({
    env,
    db: o.database.db,
    mail: mailer,
    onUserCreated: async (u) => void (await users.ensureProfile(u)),
    log: app.log,
  });
  const activity = activityService(o.database.db, clock);
  const attribution = attributionService(o.database.db);
  const hits = hitsService(o.database.db, clock);
  const signedIn = sessions(auth, users, (id) => activity.touch(id), cookiePrefix(env));
  /* the scoring engine: ratings, season points and boards, worked out from finished rooms' results */
  const scoring = createScoringService({ db: o.database.db, clock, log: app.log });
  const profiles = createProfilesService({
    db: o.database.db,
    clock,
    scoring,
    authUrl: env.ED_AUTH_URL,
    appHost: new URL(env.APP_ORIGIN).host,
    noLimits: env.ED_NO_LIMITS,
    onFollow: (follower, followee) => followed(follower, followee),
  });

  /* callouts and notifications (modules/social): a person calls others out; accepting makes the room */
  const notify = createNotifier({ db: o.database.db, clock, mail: mailer, appOrigin: env.APP_ORIGIN, log: app.log });
  /* a new follower is told to the person followed, under the bell (never by email), once a day per pair: following and
     unfollowing again and again does not fill someone's notifications */
  const toldFollow = new Map<string, number>();
  async function followed(follower: string, followee: string) {
    const key = follower + '>' + followee;
    const now = clock();
    if ((toldFollow.get(key) ?? 0) > now - 86_400_000) return;
    toldFollow.set(key, now);
    if (toldFollow.size > 50_000) toldFollow.delete(toldFollow.keys().next().value!);
    const who = await users.person(follower);
    const handle = who?.profile.handle;
    if (!handle) return;
    await notify.tell([followee], {
      kind: 'follow',
      title: `@${handle} started following you`,
      href: `/u/${handle}`,
    });
  }
  const upcoming = createUpcoming({ db: o.database.db, clock });
  /* the public result of a finished show: what a prediction market settles from (frozen when first published) */
  let boutsRef: ReturnType<typeof createBouts> | null = null;
  const results = createResults({
    db: o.database.db,
    clock,
    sign: (json) => launch.signResult(json),
    leftSeats: (room) => boutsRef!.leftSeats(room),
  });
  /* prediction markets on Panta: a wallet registered to the account, the markets made on listed duels, bets and claims */
  const panta =
    o.panta !== undefined
      ? o.panta
      : env.PANTA_API_KEY
        ? createPanta({
            apiKey: env.PANTA_API_KEY,
            baseUrl: env.PANTA_BASE_URL ?? 'https://live-api.panta.market/api/v1',
            ...(o.fetch ? { fetch: o.fetch } : {}),
            log: app.log,
          })
        : null;
  const rpc = createRpc({
    urls: [env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com', env.SOLANA_RPC_URL_FALLBACK].filter(
      (u): u is string => !!u,
    ),
    ...(o.fetch ? { fetch: o.fetch } : {}),
  });
  const privy =
    o.privy !== undefined
      ? o.privy
      : env.PRIVY_APP_ID && env.PRIVY_APP_SECRET
        ? createPrivy({
            appId: env.PRIVY_APP_ID,
            appSecret: env.PRIVY_APP_SECRET,
            ...(o.fetch ? { fetch: o.fetch } : {}),
          })
        : null;
  /* USDC questions on the pm-AMM program: the settings now, the service once the calls and coin questions exist */
  const pmUsdc = usdcConfig(env);
  if (pmUsdc.off) app.log.warn(pmUsdc.off);
  let usdcRef: Usdc | null = null;
  const wallets = createWallets({
    db: o.database.db,
    clock,
    privy,
    balances: createBalances({
      clock,
      chains: [
        { cluster: 'mainnet-beta', rpc, usdcMint: SOLANA.usdcMint },
        ...(pmUsdc.chain?.cluster === 'devnet'
          ? [
              {
                cluster: 'devnet' as const,
                rpc: createRpc({ urls: [pmUsdc.chain.rpcUrl], ...(o.fetch ? { fetch: o.fetch } : {}) }),
                usdcMint: pmUsdc.chain.mint,
              },
            ]
          : []),
      ],
    }),
    holdings: [
      ...(panta ? [(address: string) => pantaHoldings(panta, address)] : []),
      async (address: string) => (usdcRef ? usdcRef.holdings(address) : { positions: 0, claimableUsd: 0 }),
    ],
    log: app.log,
  });
  const apiOrigin = (env.ED_PUBLIC_API_URL ?? env.ED_AUTH_URL ?? 'http://localhost:4000').replace(/\/$/, '');
  const predictions = createPredictions({
    db: o.database.db,
    clock,
    panta,
    enabled: env.ED_PREDICTIONS && !!panta,
    wallets,
    room: (id) => rooms.get(id),
    notify,
    urls: {
      page: (id) => `${env.APP_ORIGIN.replace(/\/$/, '')}/r/${id}`,
      json: (id) => `${apiOrigin}/v1/results/rooms/${id}`,
    },
    /* a fake Panta (tests) or a test key: nothing real is at stake, so local addresses are fine */
    privateSources: o.privateSources ?? (o.panta !== undefined || !!env.PANTA_API_KEY?.startsWith('pk_test_')),
    lead: {
      panta: (env.ED_PANTA_START_DELAY_SEC ?? 3600) * 1000,
      margin: (env.ED_PANTA_START_MARGIN_MIN ?? 10) * 60_000,
    },
    ...(env.ED_PANTA_BOUT_NOSHOW ? { boutNoShow: env.ED_PANTA_BOUT_NOSHOW } : {}),
    ...(o.fetch ? { fetch: o.fetch } : {}),
    log: app.log,
  });
  const callouts = createCalloutService({
    db: o.database.db,
    clock,
    rooms,
    linkRoom: (roomId, userId, role, seat) => users.linkRoom(roomId, userId, role, seat),
    notify,
    appOrigin: env.APP_ORIGIN,
    log: app.log,
    canBroadcast: (userId) => grants.canBroadcast(userId),
  });
  const safety = createSafetyService({ db: o.database.db, clock, callouts });
  /* playing every day (modules/play): solo sessions and the streak */
  const play = createPlayService({
    db: o.database.db,
    clock,
    rooms,
    linkRoom: (roomId, userId, role, seat) => users.linkRoom(roomId, userId, role, seat),
    hostToken: (room, userId) => caps.sign({ r: room.id, role: 'host', sub: userId }, hostTtl(room)),
    soloPerDay: env.ED_SOLO_PER_DAY,
  });

  /* ---------------- plumbing ---------------- */
  // The raw body is kept: a venue's signature is over the exact bytes it sent.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    const raw = String(body);
    req.rawBody = raw;
    if (!raw) return done(null, undefined);
    try {
      done(null, JSON.parse(raw));
    } catch {
      done(new ApiError(400, 'bad_json', 'the body is not JSON'), undefined);
    }
  });
  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    origin:
      env.NODE_ENV === 'production' ? env.APP_ORIGIN : [env.APP_ORIGIN, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] /* PUT: his saved settings (/v1/me/prefs) */,
    allowedHeaders: ['content-type', 'authorization', 'x-ed-host'],
    /* the browser may keep the answer to its permission check for two hours (Chrome's ceiling): on a phone's weak
       connection every call otherwise costs two round trips, and the first can fail alone */
    maxAge: 7200,
    /* the session cookie comes along from the web app (one site: www. and api. of the same domain) */
    credentials: true,
  });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_req, ctx) =>
      new ApiError(
        429,
        'slow_down',
        `too many requests from this address; try again in ${Math.ceil(ctx.ttl / 60000)} min`,
      ),
  });
  await mountAuth(app, {
    auth,
    users,
    base: env.ED_AUTH_URL,
    noLimits: env.ED_NO_LIMITS,
    signInsPerHour: env.ED_SIGNIN_PER_HOUR,
    clock,
    canMail: mailer.mode !== 'off',
  });
  /** a per-address limit for one route (a preHandler), counted per server instance */
  const limit = (max: number) => {
    if (env.ED_NO_LIMITS) return [];
    const check = app.rateLimit({ max, timeWindow: '1 hour', keyGenerator: (r: FastifyRequest) => r.ip });
    return [async (req: FastifyRequest, reply: FastifyReply) => check.call(app, req, reply)];
  };

  app.setErrorHandler((e, req, reply) => {
    if (isApiError(e)) return reply.status(e.status).send({ error: { code: e.code, message: e.message } });
    const { statusCode: status, message } = e as { statusCode?: number; message?: string };
    if (status && status >= 400 && status < 500)
      return reply
        .status(status)
        .send({ error: { code: status === 413 ? 'too_big' : 'bad_request', message: message ?? 'bad request' } });
    req.log.error({ err: e }, 'unhandled');
    recordError('request', e, `${req.method} ${req.routeOptions?.url ?? req.url.split('?')[0]}`);
    return reply.status(500).send({ error: { code: 'error', message: 'something went wrong' } });
  });
  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: 'not_found', message: 'no such endpoint' } }),
  );

  /* ---------------- who is asking ---------------- */
  const bearer = (req: FastifyRequest): Promise<Capability | null> => {
    const a = req.headers.authorization ?? '';
    return caps.verify(a.startsWith('Bearer ') ? a.slice(7) : null);
  };
  async function host(req: FastifyRequest, roomId: string): Promise<Capability> {
    const c = await bearer(req);
    if (!c || c.role !== 'host' || c.r !== roomId) fail(403, 'not_host', 'only this room’s host can do that');
    return c!;
  }
  /** Who hosts a new room: the signed-in person, once they have chosen a handle. Local runs with ED_ANON_HOSTS also let
   *  an anonymous browser host (the simulation, older tests): its id is the one the browser keeps. */
  /** the paper account is the signed-in person's own: no session, no account */
  async function paperUser(req: FastifyRequest) {
    const p = await signedIn.current(req);
    if (!p) fail(401, 'sign_in', 'sign in to trade');
    return p.user.id;
  }

  /** where real-money markets are off (the edge tells us the visitor's country) */
  const blockedRegions = (env.ED_PREDICT_BLOCKED_REGIONS ?? '')
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  function allowedRegion(req: FastifyRequest) {
    const c = req.headers[(env.ED_COUNTRY_HEADER ?? 'cf-ipcountry').toLowerCase()];
    const country = (Array.isArray(c) ? c[0] : c)?.toUpperCase();
    if (country && blockedRegions.includes(country))
      fail(403, 'region', 'prediction markets are not available where you are');
  }

  /** signed in, with a handle, 18+ and the terms done */
  async function player(req: FastifyRequest) {
    const p = await signedIn.required(req);
    if (!users.ready(p.profile)) fail(403, 'finish_profile', 'choose your handle first');
    return p.user.id;
  }

  async function hostIdentity(req: FastifyRequest) {
    const p = await signedIn.current(req);
    if (p) {
      if (!users.ready(p.profile)) fail(403, 'finish_profile', 'choose your handle first, then you can host');
      /* on the show a signed-in host is their @handle (users.ready means they have one) */
      return { edId: p.user.id, name: '@' + p.profile.handle, person: p };
    }
    if (!env.ED_ANON_HOSTS) fail(401, 'sign_in', 'sign in to host a room');
    const raw = String(req.headers['x-ed-host'] ?? 'anon');
    return {
      edId:
        'ed_' +
        raw
          .toLowerCase()
          .replace(/[^0-9a-z]/g, '')
          .slice(0, 24)
          .padEnd(6, '0'),
      name: 'Host',
      person: null,
    };
  }
  /** the page a guest's venue frame is told to talk to: an origin only, never a path */
  const originOf = (req: FastifyRequest) => {
    const q = (req.query as { o?: string } | undefined)?.o;
    const v = String(q ?? req.headers.origin ?? '');
    return /^https?:\/\/[a-z0-9.-]+(:\d{2,5})?$/i.test(v) ? v : '';
  };
  /** how long a host's token lasts: a week, or until a day after a show scheduled further out than that */
  const hostTtl = (room: Pick<Room, 'timing'>) => {
    const week = 7 * 86400;
    const at = room.timing?.mode === 'at' ? (room.timing.at ?? 0) : 0;
    return Math.min(Math.max(week, Math.ceil((at - clock()) / 1000) + 86400), 400 * 86400);
  };
  const passLink = (token: string) => env.APP_ORIGIN.replace(/\/$/, '') + '/pass/' + encodeURIComponent(token);
  /* quick duels (no account): modules/rooms/duels.ts */
  const duels = createDuelService({
    rooms,
    clock,
    countdownMs: env.ED_BELL_COUNTDOWN_SEC * 1000,
    maxOpen: env.ED_DUELS_OPEN,
    passLink,
    watchLink: (id) => env.APP_ORIGIN.replace(/\/$/, '') + '/w/' + id,
    close: (id, why) => endEvent(id, why),
  });

  /** Lobbies whose time has passed (and the host never ended them): close each, and the call with it. Once a minute. */
  async function closeDueLobbies(): Promise<number> {
    const due = await o.database.db
      .select({ id: roomsTable.id })
      .from(roomsTable)
      .where(
        sql`${roomsTable.state} = 'ended' and ${roomsTable.doc}->>'lobbyUntil' is not null and (${roomsTable.doc}->>'lobbyUntil')::bigint < ${clock()}`,
      )
      .limit(50);
    for (const r of due) {
      await rooms.closeLobby(r.id);
      await lk.deleteRoom(r.id).catch(() => undefined);
    }
    return due.length;
  }
  app.decorate('closeDueLobbies', closeDueLobbies);

  /** the show is over and its lobby is still open: everyone's call stays up until the host ends it, or its time passes */
  const lobbyOpen = (room: Room) => room.state === 'ended' && !!room.lobbyUntil && clock() < room.lobbyUntil;

  /* ---------------- what an invitee's page may know ---------------- */
  const inviteRoom = (room: Room) => {
    const r1 = room.heats[0]?.rounds[0];
    return {
      id: room.id,
      name: room.name,
      play: room.play,
      size: room.size,
      hostPlays: !!room.hostPlays,
      mode: modeOf(room),
      state: room.state,
      timing: room.timing,
      place: room.place ?? null,
      drum: room.drum,
      tz: room.tz ?? null,
      doorsAt: room.doorsAt ?? null,
      bellAt: room.bellAt ?? null,
      endedAt: room.endedAt ?? null,
      lobbyUntil: lobbyOpen(room) ? room.lobbyUntil! : null,
      round: r1?.from ? { name: r1.name, from: r1.from, ...(r1.to ? { to: r1.to } : {}) } : null,
      realtime: lk.ready && room.origin?.kind !== 'quick',
      broadcast: !!room.broadcast,
      bout: room.origin?.kind === 'bout' ? (room.origin.id ?? null) : null,
      /* a bout's stake, so the pass and the lobby need no second fetch (29 Nov 2026); null: not a bout */
      stake: room.origin?.kind === 'bout' ? (room.origin.stake ?? null) : null,
    };
  };
  const invitePass = (p: Pass, viewer?: string | null) => ({
    id: p.id,
    name: p.name,
    seat: p.seat ?? null,
    status: p.status,
    admit: p.admit ?? null,
    devices: p.devices ?? null,
    left: p.left ?? null,
    kept: !!p.person,
    ...(viewer !== undefined ? { mine: !!viewer && p.person === viewer } : {}),
  });
  /** a quick duel's part of a pass view: the starter sees the opponent's link until they take their seat */
  const duelOf = (room: Room, pass: Pass) => {
    if (room.origin?.kind !== 'quick') return undefined;
    const starter = room.origin.id === pass.id;
    const other = room.passes.find((p) => p.id !== pass.id && p.status !== 'revoked');
    const taken = !!other && ['joined', 'ready'].includes(other.status) && !other.left;
    return {
      duel: {
        starter,
        invite: starter && other && !taken && other.token ? passLink(other.token) : null,
        opponent: taken ? other!.name : null,
      },
    };
  };
  const seatToken = (room: Room, p: Pass) => caps.sign({ r: room.id, role: 'seat', sub: p.id, seat: p.seat ?? null });
  async function seated(room: Room, pass: Pass) {
    return {
      room: inviteRoom(room),
      pass: invitePass(pass),
      seatToken: await seatToken(room, pass),
      ...duelOf(room, pass),
    };
  }
  async function needLinked(room: Room, pass: Pass, msg: string) {
    const v = venues.of(room);
    if (v && !(await venues.linked(room, pass))) fail(409, 'venue_not_linked', msg.replace('{venue}', v.name));
  }

  /* ---------------- jobs ---------------- */
  jobs.work<{ roomId: string }>(SCORE_ROOM, async ({ roomId }) => {
    const r = await scoring.scoreRoom(roomId);
    if (r.how !== 'none') app.log.info({ room: roomId, ...r }, 'room scored');
  });
  jobs.work<Record<string, never>>(SCORE_REBUILD, async () => scoring.recompute());
  jobs.work<{ roomId: string; passId: string; at?: number }>(PASS_EMAIL, async ({ roomId, passId, at }) => {
    const room = await rooms.get(roomId);
    const pass = room.passes.find((p) => p.id === passId);
    if (!pass?.token || !pass.contact || pass.status === 'revoked') return;
    const link = passLink(pass.token);
    let png: Buffer | null = null;
    try {
      png = passPNG(room, pass, link);
    } catch (e) {
      app.log.error({ err: e }, 'pass image');
    }
    /* one key per request to send (not per retry): a retry after a timeout cannot deliver the pass twice */
    const res = await mailer.send({
      to: pass.contact,
      ...passEmail({ room, pass, link, png }),
      idempotencyKey: `pass-${roomId}-${passId}-${at ?? 0}`,
    });
    await rooms.setPassMail(roomId, passId, {
      status: res.status,
      ...('id' in res ? { id: res.id } : {}),
      ...('why' in res ? { why: res.why } : {}),
    });
    /* The pass says "failed" (with why) from here on, and the queue asks again: a failure of the network or the service is
       thrown, so pg-boss retries it (five times, 10 s then doubling); a refusal of the message itself is not. A later
       success replaces the status. */
    if (res.status === 'failed' && res.retryable) throw new Error('pass email: ' + res.why);
  });

  /* ---------------- routes ---------------- */
  const peopleProfiles = profileRoutes({ users, profiles, signedIn });
  /* sponsor logos (modules/rooms/logos.ts); a room's logo is only ever one this server keeps */
  const logoStore = createLogoService({ db: o.database.db, clock, base: env.ED_AUTH_URL });
  const ourLogo = (logo: string | null | undefined) => {
    if (logo && !logoStore.isOurLogo(logo)) fail(400, 'bad_logo', 'upload the sponsor’s logo here first');
  };
  /** A pass for someone on EarnDuel, by their @handle: it is theirs from the start (linked to their account, their
   *  result kept), and it reaches them under their bell, and by email when they take email about their rooms. Their
   *  email address is never put on the pass: the host does not learn it. */
  /** Whether this room can send a pass to an @handle, by the rules sending one follows (the Passes form asks as the host
   *  types). Who they are is shown as their profile shows them: a private profile is its handle and picture only. */
  async function inviteCheck(roomId: string, raw: string): Promise<InviteCheck & { id: string | null }> {
    const [room, who] = await Promise.all([rooms.get(roomId), users.byHandle(raw)]);
    const no = (code: string, why: string, person: InviteCheck['person'] = null, id: string | null = null) => ({
      ok: false,
      code,
      why,
      person,
      id,
    });
    if (!who) return no('no_profile', `no one has the handle @${raw.replace(/^@/, '').toLowerCase()}`);
    const person = {
      handle: who.handle,
      displayName: who.privacy === 'public' ? who.displayName : null,
      image: who.image ?? null,
    };
    if (who.id === room.host) return no('self_invite', 'you host this room', person);
    if (await users.blocked(room.host, who.id)) return no('not_allowed', `you cannot invite @${who.handle}`, person);
    if (room.passes.some((p) => p.person === who.id && p.status !== 'revoked'))
      return no('already_invited', `@${who.handle} already has a pass to this room`, person);
    return { ok: true, code: null, why: null, person, id: who.id };
  }

  /** A pass for someone on EarnDuel, by their @handle: it is theirs from the start (linked to their account, their
   *  result kept), and it reaches them under their bell, and by email when they take email about their rooms. Their
   *  email address is never put on the pass: the host does not learn it. */
  async function inviteByHandle(roomId: string, raw: string) {
    const ck = await inviteCheck(roomId, raw);
    if (!ck.ok)
      fail(
        ck.code === 'no_profile' ? 404 : ck.code === 'not_allowed' ? 403 : ck.code === 'self_invite' ? 400 : 409,
        ck.code!,
        ck.why!,
      );
    const room = await rooms.get(roomId);
    const w = { id: ck.id!, handle: ck.person!.handle };
    const created = await rooms.invite(roomId, { name: '@' + w.handle });
    const pass = await rooms.linkPerson(roomId, created.id, w.id);
    await users.linkRoom(roomId, w.id, 'seat', pass.seat ?? null);
    /* a bout: they are invited, and their pass is their way in */
    await bouts.invited(room, pass);
    const host = room.host ? await users.person(room.host) : null;
    const from = host?.profile.handle ? '@' + host.profile.handle : 'A host';
    const at = room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
    await notify.tell(
      [w.id],
      {
        kind: 'pass',
        title: `${from} invited you to ${room.name}`,
        body:
          (at
            ? `Starts ${new Date(at).toUTCString().replace(/:\d\d GMT$/, ' UTC')}. Your pass is your seat.`
            : 'Your pass is your seat: open it to take your place.') + (room.broadcast ? ' It is broadcast live.' : ''),
        href: `/pass/${pass.token}`,
      },
      { email: true },
    );
    return { pass, link: passLink(pass.token!) };
  }

  const s = initServer();
  const router = s.router(contract, {
    resultKeys: async ({ reply }) => {
      void reply.header('cache-control', 'public, max-age=300');
      return { status: 200, body: launch.resultJwks };
    },
    roomResult: async ({ params, reply }) => {
      const room = await rooms.get(params.id).catch(() => null);
      /* a bout has a public result only when its host listed it (it can have a market to settle): placed as the bout
         places itself (the stage reached, then Edge) */
      if (!room || room.origin?.kind === 'quick' || (room.origin?.kind === 'bout' && !listable(room)))
        fail(404, 'no_result', 'no such show');
      const published = await results.publish(room!);
      if (!published) fail(404, 'not_ended', 'this show has not ended: its result is published when it does');
      /* once published it never changes */
      void reply.header('cache-control', 'public, max-age=300');
      return { status: 200, body: published! };
    },
    /* ---- Callout alerts and saved settings (seam 8) ---- */
    myAlerts: async ({ request }) => ({ status: 200, body: { alerts: await alerts.list(await paperUser(request)) } }),
    addAlert: {
      hooks: { preHandler: limit(300) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await alerts.add(await paperUser(request), body.text, body.rule),
      }),
    },
    removeAlert: async ({ request, params }) => {
      await alerts.remove(await paperUser(request), params.id);
      return { status: 200, body: { ok: true as const } };
    },
    myPrefs: async ({ request }) => ({ status: 200, body: { prefs: await alerts.prefs(await paperUser(request)) } }),
    savePrefs: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, body }) => {
        await alerts.savePrefs(await paperUser(request), body.prefs);
        return { status: 200, body: { ok: true as const } };
      },
    },
    /* ---- Callout analysts' calls and voice clips (seam 3) ---- */
    listCalls: async ({ request, query }) => {
      const viewer = (await signedIn.current(request))?.user.id ?? null;
      return {
        status: 200,
        body: { calls: await calls.list(viewer, query.sym), canPost: await calls.canPost(viewer) },
      };
    },
    getCall: async ({ request, params }) => ({
      status: 200,
      body: await calls.get(params.id, (await signedIn.current(request))?.user.id ?? null),
    }),
    uploadClip: {
      hooks: { preHandler: limit(120) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await calls.uploadClip(await paperUser(request), body),
      }),
    },
    transcribeClip: {
      hooks: { preHandler: limit(120) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await calls.transcribe(await paperUser(request), body),
      }),
    },
    postCall: {
      hooks: { preHandler: limit(120) },
      handler: async ({ request, body }) => ({ status: 200, body: await calls.post(await paperUser(request), body) }),
    },
    closeCall: async ({ request, params }) => ({
      status: 200,
      body: await calls.close(await paperUser(request), params.id),
    }),
    listenCall: {
      hooks: { preHandler: limit(1200) },
      handler: async ({ request, params }) => ({
        status: 200,
        body: await calls.listen(await paperUser(request), params.id),
      }),
    },
    callClip: async ({ params, reply }) => {
      const c = await calls.clip(params.id);
      /* a call's clip never changes once posted */
      void reply.header('cache-control', 'public, max-age=86400, immutable');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      void reply.header('content-type', c.type);
      return { status: 200, body: c.data };
    },
    poolBet: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await calls.poolBet(await paperUser(request), params.id, body.side, body.amt, request.ip ?? null),
      }),
    },
    callComments: async ({ request, params }) => ({
      status: 200,
      body: { comments: await calls.comments(params.id, (await signedIn.current(request))?.user.id ?? null) },
    }),
    postCallComment: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await calls.comment(await paperUser(request), params.id, body.text),
      }),
    },
    /* ---- Callout Live chat (modules/chat): every room's, real people only ---- */
    roomChat: async ({ request, params }) => ({
      status: 200,
      body: { lines: await chat.lines(params.id, (await signedIn.current(request))?.user.id ?? null) },
    }),
    sendChat: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => {
        const p = await signedIn.required(request);
        return { status: 200, body: await chat.send(p.user.id, params.id, body.text) };
      },
    },
    /* ---- coin predictions (modules/pmarkets): the server prices, takes, settles and pays ---- */
    pmList: async ({ request, query, reply }) => {
      void reply.header('cache-control', 'private, no-store');
      const coins = await pm.list((await signedIn.current(request))?.user.id ?? null, query);
      /* one list; each row says coins or USDC */
      const real = query.room ? [] : await usdc.list(query);
      return {
        status: 200,
        body: {
          ...coins,
          markets: [...coins.markets, ...real.filter((m) => m.kind !== 'call')],
          calls: [...coins.calls, ...real.filter((m) => m.kind === 'call')],
        },
      };
    },
    pmGet: async ({ request, params, reply }) => {
      void reply.header('cache-control', 'private, no-store');
      const real = await usdc.get(params.id);
      if (real) return { status: 200, body: { market: real, mine: null, cap: env.ED_PM_PERSON_CAP ?? 1000 } };
      return { status: 200, body: await pm.get((await signedIn.current(request))?.user.id ?? null, params.id) };
    },
    /* ---- USDC questions on the pm-AMM program: real money, so a finished profile and an allowed region ---- */
    pmChainInfo: async () => ({ status: 200, body: usdc.info() }),
    pmMakeMarket: {
      hooks: { preHandler: limit(60) },
      handler: async ({ request, params }) => {
        allowedRegion(request);
        return { status: 200, body: await usdc.openCall(params.id, { userId: await player(request) }) };
      },
    },
    pmChainTx: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => {
        /* taking your own money out is allowed anywhere */
        if (body.action !== 'claim') allowedRegion(request);
        return { status: 200, body: await usdc.build(await player(request), params.id, body) };
      },
    },
    pmChainSubmit: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await usdc.submit(await player(request), params.order, body.signed),
      }),
    },
    pmChainMine: async ({ request, params, reply }) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200, body: await usdc.mineOn((await signedIn.required(request)).user.id, params.id) };
    },
    pmChainHeld: async ({ request, reply }) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200, body: await usdc.mine((await signedIn.required(request)).user.id) };
    },
    pmQuote: async ({ params, query }) => ({ status: 200, body: await pm.quote(params.id, query.side, query) }),
    pmBuy: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await pm.buy(await player(request), params.id, body, request.ip ?? null),
      }),
    },
    pmSell: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await pm.sell(await player(request), params.id, body, request.ip ?? null),
      }),
    },
    pmMine: async ({ request, reply }) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200, body: await pm.mine(await paperUser(request)) };
    },
    /* ---- Callout share links: our own pages (modules/shares) ---- */
    makeShare: {
      hooks: { preHandler: limit(300) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await shareLinks.make(await paperUser(request), body.kind, body.ref),
      }),
    },
    getShare: async ({ params, reply }) => {
      /* a call's card follows the call: a short public cache */
      void reply.header('cache-control', 'public, max-age=30');
      return { status: 200, body: await shareLinks.get(params.id) };
    },
    /* ---- Callout's one profile: what shows under EarnDuel's header ---- */
    calloutProfile: async ({ request, params }) => ({
      status: 200,
      body: await profileRef!.calloutProfile(params.handle, (await signedIn.current(request))?.user.id ?? null),
    }),
    analystRecord: async ({ request, params }) => ({
      status: 200,
      body: await calls.record(params.handle, (await signedIn.current(request))?.user.id ?? null),
    }),
    /* ---- Zuby (seam 7): its record and your head-to-head, its forecast now, its replies, the Live ghost ---- */
    zubyState: async ({ request, reply }) => {
      reply.header('cache-control', 'private, no-store');
      return { status: 200, body: await zuby.state((await signedIn.current(request))?.user.id ?? null) };
    },
    zubyForecast: async ({ params, query }) => ({ status: 200, body: await zuby.now(params.sym, query.tf) }),
    zubyAsk: {
      hooks: { preHandler: limit(600) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await zuby.ask((await signedIn.current(request))?.user.id ?? null, body.q, body.sym, body.tf),
      }),
    },
    roomGhosts: async ({ params }) => ({ status: 200, body: { ghosts: await zuby.ghosts(params.id) } }),
    /* ---- Callout bouts (seam 5): made and played on EarnDuel's rooms (createRoom with `bout`); listed here ---- */
    bout: async ({ request, params }) => ({
      status: 200,
      body: await bouts.get(params.id, (await signedIn.current(request))?.user.id ?? null),
    }),
    myBouts: async ({ request }) => ({ status: 200, body: await bouts.mine(await paperUser(request)) }),
    myFriends: async ({ request }) => ({
      status: 200,
      body: { friends: await bouts.friends(await paperUser(request)) },
    }),
    openBouts: async () => ({
      status: 200,
      body: { bouts: await bouts.open() },
    }),
    /* ---- Callout points (seam 4): yours, the boards (public), your coins ---- */
    myPoints: async ({ request }) => ({ status: 200, body: await points.standing(await paperUser(request)) }),
    boards: async ({ request, query }) => {
      const viewer = (await signedIn.current(request))?.user.id ?? null;
      return { status: 200, body: await points.boards(query.tab, query.limit, query.offset, viewer) };
    },
    myCoins: async ({ request }) => ({ status: 200, body: await points.wallet(await paperUser(request)) }),
    claimDaily: {
      hooks: { preHandler: limit(60) },
      handler: async ({ request }) => ({ status: 200, body: await points.claimDaily(await paperUser(request)) }),
    },
    buyItem: {
      hooks: { preHandler: limit(120) },
      handler: async ({ request, body }) => ({
        status: 200,
        body: await points.buy(await paperUser(request), body.item),
      }),
    },
    /* ---- the paper account (seam 2): the signed-in person's own, on the paper desk ---- */
    paperAccount: async ({ request }) => ({ status: 200, body: await desk.account(await paperUser(request)) }),
    /* about one a second per address over an hour: nobody trades faster on a practice account */
    paperOrder: {
      hooks: { preHandler: limit(3600) },
      handler: async ({ request, body }) => ({ status: 200, body: await desk.order(await paperUser(request), body) }),
    },
    paperClose: {
      hooks: { preHandler: limit(3600) },
      handler: async ({ request, params, body }) => ({
        status: 200,
        body: await desk.close(await paperUser(request), params.id, body.why ?? 'manual'),
      }),
    },
    paperBrackets: async ({ request, params, body }) => ({
      status: 200,
      body: await desk.brackets(await paperUser(request), params.id, body.stop, body.take),
    }),
    paperReset: {
      hooks: { preHandler: limit(30) },
      handler: async ({ request }) => ({ status: 200, body: await desk.reset(await paperUser(request)) }),
    },
    listPrices: async ({ reply }) => {
      /* prices move four times a second; the socket carries them. This is the list and a starting point */
      void reply.header('cache-control', 'public, max-age=2');
      return { status: 200, body: { at: clock(), markets: prices.list() } };
    },
    marketDesk: {
      hooks: { preHandler: limit(60) },
      handler: async ({ params, query, reply }) => {
        const page = await marketDesk.page(params.sym, query.tf);
        if (!page)
          return { status: 404, body: { error: { code: 'no_market', message: 'no such market: ' + params.sym } } };
        void reply.header('cache-control', 'public, max-age=15');
        return { status: 200, body: page };
      },
    },
    marketCandles: async ({ params, query, reply }) => {
      if (!DEFAULT_SYMBOLS.includes(params.sym) && !spot?.has(params.sym))
        return { status: 404, body: { error: { code: 'no_market', message: 'no such market: ' + params.sym } } };
      /* the minute in progress moves: a short public cache */
      void reply.header('cache-control', 'public, max-age=15');
      return {
        status: 200,
        body: { sym: params.sym, tf: query.tf, candles: await history.candles(params.sym, query.tf) },
      };
    },
    health: async () => ({
      status: 200,
      body: {
        ok: true as const,
        store: o.database.kind,
        jobs: jobs.kind,
        realtime: lk.ready,
        mail: mailer.mode,
        signIn: { email: mailer.mode !== 'off', google: !!env.GOOGLE_CLIENT_ID },
        stage: env.ED_STAGING
          ? ('staging' as const)
          : env.NODE_ENV === 'production'
            ? ('production' as const)
            : ('development' as const),
        at: Date.now(),
      },
    }),
    ready: async () => {
      /* the database answers a trivial query inside 2 s (a hung connection must not hang the probe) */
      const db = await Promise.race([
        Promise.resolve(o.database.db.execute(sql`select 1`)).then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), 2000).unref()),
      ]);
      const mem = process.memoryUsage();
      const engine = engineStarted ? ('running' as const) : ('starting' as const);
      const ok = db && engine === 'running';
      return {
        status: ok ? (200 as const) : (503 as const),
        body: {
          ready: ok,
          db,
          engine,
          rooms: hub.size,
          sockets: app.websocketServer?.clients.size ?? 0,
          heapMb: Math.round(mem.heapUsed / 1048576),
          rssMb: Math.round(mem.rss / 1048576),
          uptimeSec: Math.round(process.uptime()),
          at: Date.now(),
        },
      };
    },
    /* ---- people: accounts and profiles (modules/users/people.ts) ---- */
    ...peopleRoutes({
      users,
      profiles,
      standing: scoring.standing,
      auth,
      signedIn,
      rooms,
      caps,
      hostTtl,
      rescore: (roomId) =>
        void jobs.send(SCORE_ROOM, { roomId }).catch((e) => app.log.error({ err: e, roomId }, 'score job')),
      forgotten: () => void jobs.send(SCORE_REBUILD, {}).catch((e) => app.log.error({ err: e }, 'score job')),
    }),
    /* ---- scoring: boards and a person's standing (modules/scoring/routes.ts) ---- */
    ...scoringRoutes({ scoring, signedIn }),
    /* ---- profiles: public pages, follows, pictures and share cards (modules/users/profile-routes.ts) ---- */
    ...peopleProfiles,
    /* ---- where people come from (site.ts in the contract): visit counters, and the one-time note after sign-in ---- */
    siteHit: {
      hooks: { preHandler: limit(600) },
      handler: async ({ body, request }) => {
        /* programs are not visitors; a counter that fails is not worth an error */
        if (!looksLikeBot(request.headers['user-agent'])) await hits.record(body).catch(() => undefined);
        return { status: 200 as const, body: { ok: true as const } };
      },
    },
    meAttribution: async ({ body, request }) => {
      const p = await signedIn.required(request);
      await attribution.note(p.user.id, body).catch(() => undefined);
      return { status: 200 as const, body: { ok: true as const } };
    },
    /* a search box asks as people type: generous, but limited per address like the other open routes */
    searchPeople: { hooks: { preHandler: limit(env.ED_WATCH_PER_HOUR) }, handler: peopleProfiles.searchPeople },
    /* ---- callouts, notifications, blocks and reports (modules/social/routes.ts) ---- */
    /* ---- playing every day: solo and the streak (modules/play/routes.ts) ---- */
    ...playRoutes({
      play,
      signedIn,
      ready: (p) => users.ready((p as { profile: Parameters<typeof users.ready>[0] }).profile),
    }),
    ...socialRoutes({
      callouts,
      upcoming,
      room: (id) => rooms.get(id),
      notify,
      safety,
      signedIn,
      ready: (p) => users.ready((p as { profile: Parameters<typeof users.ready>[0] }).profile),
      appOrigin: env.APP_ORIGIN,
      margin: callouts.margin,
    }),
    ...predictionRoutes({
      predictions,
      wallets,
      rpc,
      signedIn,
      ready: (p) => users.ready((p as { profile: Parameters<typeof users.ready>[0] }).profile),
      enabled: env.ED_PREDICTIONS && !!panta,
      blocked: (env.ED_PREDICT_BLOCKED_REGIONS ?? '')
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean),
      countryHeader: env.ED_COUNTRY_HEADER ?? 'cf-ipcountry',
      room: (id) => rooms.get(id),
      limit,
    }),
    /* ---- the admin area (modules/admin/routes.ts) ---- */
    ...adminRoutes(() => admin),
    venues: async () => ({ status: 200, body: { venues: venues.list() } }),
    jwks: async ({ reply }) => {
      void reply.header('cache-control', 'public, max-age=300');
      return { status: 200, body: launch.jwks };
    },
    venueLinkComplete: {
      hooks: { preHandler: limit(env.ED_PASSES_PER_HOUR) },
      handler: async ({ params, body }) => ({
        status: 200,
        body: await venues.linkComplete(rooms, params.venue, body.state, body.code),
      }),
    },
    venueEvents: async ({ params, request, body }) => ({
      status: 202,
      body: await venues.ingest(
        rooms,
        params.venue,
        request.headers,
        request.rawBody ?? JSON.stringify(body ?? {}),
        body,
      ),
    }),

    /* a quick duel: no account, practice only; a few an hour per address, and a cap on how many are open */
    createDuel: {
      hooks: { preHandler: limit(env.ED_DUELS_PER_HOUR) },
      handler: async ({ body }) => ({ status: 201, body: await duels.start(body.name, body.roundMin) }),
    },
    createRoom: {
      hooks: { preHandler: limit(env.ED_ROOMS_PER_HOUR) },
      handler: async ({ body, request }) => {
        const who = await hostIdentity(request);
        if (body.play === 'canvas') {
          const v = venues.get(body.drum?.venue);
          if (!v) fail(400, 'unknown_venue', 'choose a venue for a Venues contest');
          if (v!.status !== 'ready')
            fail(409, 'venue_not_ready', v!.name + ' is not ready yet: ' + (v!.note ?? 'waiting for the partner'));
        }
        ourLogo(body.sponsor?.logo);
        if (body.broadcast && !(await grants.canBroadcast(who.edId)))
          fail(403, 'broadcast_not_allowed', 'Broadcasting is by invitation for now: ask the Callout team');
        /* a Callout bout (28 Nov 2026): a Paper contest by a signed-in person, ranked on Edge with a coin stake */
        const bout = body.bout && who.person && (body.play ?? 'paper') === 'paper' ? body.bout : null;
        if (body.bout && !bout) fail(400, 'bout_paper', 'a bout is a Paper contest by a signed-in player');
        let boutId: string | null = null;
        if (bout) {
          if (!(BOUT.stakes as readonly number[]).includes(bout.stake) && (body.size ?? 4) > 1)
            fail(400, 'bad_stake', 'a stake of 100, 250, 500 or 1,000');
          await bouts.canMake(who.edId, body.size ?? 4, bout.stake);
          boutId = bouts.newId();
        }
        const { bout: _b, ...input } = body;
        const room = await rooms.create(
          who,
          boutId
            ? { ...input, origin: { kind: 'bout', id: boutId, stake: (body.size ?? 4) > 1 ? bout!.stake : 0 } }
            : input,
        );
        if (who.person) await users.linkRoom(room.id, who.edId, 'host', room.hostPlays ? 'C-01' : null);
        if (boutId) await bouts.register(who.edId, boutId, room, bout!.stake, request.ip ?? null);
        return {
          status: 201,
          body: { room, hostToken: await caps.sign({ r: room.id, role: 'host', sub: who.edId }, hostTtl(room)) },
        };
      },
    },
    getRoom: async ({ params, request, reply }) => {
      const room = await rooms.get(params.id);
      const c = await bearer(request);
      if (c?.role === 'host' && c.r === room.id) return { status: 200, body: { room } };
      void reply.header('cache-control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=4');
      return { status: 200, body: { room: rooms.view(room, 'viewer') } };
    },
    roomEvents: async ({ params, query, request }) => {
      const room = await rooms.get(params.id);
      const c = await bearer(request);
      const isHost = c?.role === 'host' && c.r === room.id;
      const events = await rooms.events(params.id, query.after ?? 0, 500);
      /* a Venue fill names a player's market, side and size: only the host sees it (a player's trading is never shown
         to another person). The event stays in the list, so the chain's numbering has no gap */
      return {
        status: 200,
        body: { events: isHost ? events : events.map((e) => (e.type === 'venue.fill' ? { ...e, data: {} } : e)) },
      };
    },
    checkInvite: async ({ params, query, request, reply }) => {
      await host(request, params.id);
      void reply.header('cache-control', 'private, no-store');
      const { id: _id, ...ck } = await inviteCheck(params.id, query.handle);
      return { status: 200, body: ck };
    },
    invite: {
      hooks: { preHandler: limit(env.ED_PASSES_PER_HOUR) },
      handler: async ({ params, body, request }) => {
        await host(request, params.id);
        if (body.handle) return { status: 201, body: await inviteByHandle(params.id, body.handle) };
        /* a bout is between people on Callout (their coins and Edge): passes go by @handle only (28 Nov 2026) */
        if ((await rooms.get(params.id)).origin?.kind === 'bout')
          fail(400, 'bout_by_handle', 'In a bout, invite people on Callout by their @handle');
        if (!body.name?.trim()) fail(400, 'bad_name', 'the pass needs a name, or an @handle');
        let pass = await rooms.invite(params.id, body);
        if (pass.contact && EMAIL_RE.test(pass.contact)) {
          pass = await rooms.setPassMail(params.id, pass.id, { status: 'queued' });
          await jobs.send(PASS_EMAIL, { roomId: params.id, passId: pass.id, at: clock() });
        }
        return { status: 201, body: { pass, link: passLink(pass.token!) } };
      },
    },
    admit: async ({ params, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      const pass = room.passes.find((p) => p.id === params.pass);
      if (pass) await needLinked(room, pass, pass.name + ' has not made their {venue} account yet');
      /* a staked bout: nobody short of the stake is let in (the host is told who and why) */
      if (pass?.person) await bouts.guard(room, pass.person);
      return { status: 200, body: { pass: await rooms.admit(params.id, params.pass) } };
    },
    sendBack: async ({ params, body, request }) => {
      await host(request, params.id);
      return { status: 200, body: { pass: await rooms.sendBack(params.id, params.pass, body.why) } };
    },
    revoke: async ({ params, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      const before = room.passes.find((p) => p.id === params.pass);
      const pass = await rooms.revoke(params.id, params.pass);
      /* removed: off the video too (their seat token still verifies, but the server refuses them a new video token) */
      if (before?.seat) await lk.remove(params.id, 'seat:' + before.seat);
      /* someone on EarnDuel was told about the invite: they are told it was cancelled, the same way */
      if (before?.person) {
        const hostWho = room.host ? await users.person(room.host) : null;
        const from = hostWho?.profile.handle ? '@' + hostWho.profile.handle : 'The host';
        await notify.tell(
          [before.person],
          {
            kind: 'pass.cancelled',
            title: `${from} cancelled your pass to ${room.name}`,
            body: 'The link no longer opens.',
            href: '/trade',
          },
          { email: true },
        );
      }
      return { status: 200, body: { pass } };
    },
    admitAll: async ({ params, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      // a venue room lets in only guests whose account is made
      const admitted = await rooms.admitAll(params.id, (p) => venues.linked(room, p));
      return { status: 200, body: { admitted } };
    },
    doors: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { room: await rooms.doors(params.id) } };
    },
    ring: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { room: await rooms.callBell(params.id, env.ED_BELL_COUNTDOWN_SEC * 1000) } };
    },
    closeDoors: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { room: await rooms.closeDoors(params.id) } };
    },
    close: async ({ params, body, request }) => {
      await host(request, params.id);
      return { status: 200, body: { room: await endEvent(params.id, body?.why ?? 'host') } };
    },
    deleteRoom: async ({ params, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      if (room.state !== 'draft' && room.state !== 'doors')
        fail(409, 'started', 'A contest that has gone on air stays. End it instead.');
      await heldByMarket(params.id);
      await callouts.roomDeleted(params.id);
      await hub.evict(params.id);
      await rooms.remove(params.id);
      await lk.deleteRoom(params.id).catch(() => undefined);
      return { status: 200 as const, body: { ok: true as const } };
    },
    realtime: async ({ params, request }) => {
      const c = await bearer(request);
      if (!c || c.r !== params.id || !['host', 'seat'].includes(c.role))
        fail(403, 'not_in_room', 'only the host or a seated pass joins the room');
      const room = await rooms.get(params.id);
      if (ENDED.includes(room.state) && !lobbyOpen(room)) fail(409, 'room_over', 'this room has ended');
      /* a quick duel has no video: no camera, no mic, no LiveKit room (the page never asks; this is the server's word) */
      if (room.origin?.kind === 'quick') fail(409, 'no_video', 'a quick duel has no video');
      let identity: string, name: string;
      if (c!.role === 'host') {
        identity = 'host:' + c!.sub;
        name = room.seats.find((s) => s.role === 'host')?.name ?? 'Host';
      } else if (c!.sub.startsWith('host:')) {
        /* a host who plays: their own seat's video (the host-seat token), only in this room's host's name */
        const own = room.seats.find((s) => s.role === 'host');
        if (!room.hostPlays || !own || room.host !== c!.sub.slice(5) || c!.seat !== own.code)
          fail(403, 'not_seated', 'this host does not play in this room');
        identity = 'seat:' + own!.code;
        name = own!.name;
      } else {
        const p = room.passes.find((x) => x.id === c!.sub);
        if (!p || p.status === 'revoked' || !p.seat || !['joined', 'ready'].includes(p.status))
          fail(403, 'not_seated', 'take your seat first');
        identity = 'seat:' + p!.seat;
        name = p!.name;
      }
      const token = await lk.token({ roomId: room.id, identity, name, role: c!.role as 'host' | 'seat' });
      return { status: 200, body: { url: lk.url, token, identity, hostIdentity: 'host:' + room.host } };
    },
    venueBoard: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { board: await venues.board(await rooms.get(params.id)) } };
    },
    venueTrading: async ({ params, body, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      if (!venues.of(room)) fail(400, 'no_venue', 'this room has no venue');
      return { status: 200, body: { trading: await venues.setTrading(room, body.state, body.reason) } };
    },
    venueFlatten: async ({ params, body, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      if (!venues.of(room)) fail(400, 'no_venue', 'this room has no venue');
      return { status: 200, body: { result: await venues.flatten(room, body?.seat) } };
    },
    venueAnnounce: async ({ params, body, request }) => {
      await host(request, params.id);
      await venues.announce(await rooms.get(params.id), announceText(body.text), String(body.kind ?? 'info'));
      return { status: 200, body: { ok: true as const } };
    },

    /* ---- live tokens ---- */
    watchToken: {
      hooks: { preHandler: limit(env.ED_WATCH_PER_HOUR) },
      handler: async ({ params }) => {
        const room = await rooms.get(params.id);
        const ttl = 12 * 3600;
        const token = await caps.sign({ r: room.id, role: 'viewer', sub: 'viewer' }, ttl);
        return { status: 200, body: { token, role: 'viewer' as const, exp: clock() + ttl * 1000 } };
      },
    },
    watchPing: {
      hooks: { preHandler: limit(env.ED_WATCH_PER_HOUR * 4) },
      handler: async ({ params, body }) => {
        await rooms.get(params.id);
        hub.running(params.id)?.ping(body.id);
        return { status: 200, body: { ok: true as const } };
      },
    },
    watchLeave: {
      hooks: { preHandler: limit(env.ED_WATCH_PER_HOUR * 4) },
      handler: async ({ params, body }) => {
        await rooms.get(params.id);
        hub.running(params.id)?.leave(body.id);
        return { status: 200, body: { ok: true as const } };
      },
    },
    stageToken: async ({ params, request }) => {
      await host(request, params.id);
      await rooms.get(params.id);
      const ttl = 12 * 3600;
      const token = await caps.sign({ r: params.id, role: 'stage', sub: 'stage' }, ttl);
      return { status: 200, body: { token, role: 'stage' as const, exp: clock() + ttl * 1000 } };
    },
    hostSeatToken: async ({ params, request }) => {
      const c = await host(request, params.id);
      const room = await rooms.get(params.id);
      const own = room.seats.find((s) => s.role === 'host');
      if (!room.hostPlays || !own) fail(409, 'host_not_playing', 'you chose to host only: you have no seat to trade');
      const ttl = 12 * 3600;
      const token = await caps.sign({ r: params.id, role: 'seat', sub: 'host:' + c.sub, seat: own!.code }, ttl);
      return { status: 200, body: { token, role: 'seat' as const, exp: clock() + ttl * 1000 } };
    },

    seatChart: async ({ params, request, reply }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      if (!room.seats.some((s) => s.code === params.seat)) fail(404, 'no_seat', 'no such seat');
      void reply.header('cache-control', 'private, no-store');
      return { status: 200, body: { chart: hub.running(params.id)?.chartOf(params.seat) ?? null } };
    },

    /* ---- video ---- */
    livekitWebhook: async ({ request }) => {
      const auth = request.headers.authorization ?? request.headers.authorize;
      const e = await lk.webhook(request.rawBody ?? '', typeof auth === 'string' ? auth : undefined);
      if (!e) fail(401, 'bad_signature', 'not a webhook signed by this LiveKit project');
      if (e!.egress) await broadcasts.egressEvent(e!.egress);
      else await videoEvent(e!);
      return { status: 200, body: { ok: true as const } };
    },
    muteSeat: async ({ params, body, request }) => {
      await host(request, params.id);
      const room = await rooms.get(params.id);
      const s = room.seats.find((x) => x.code === params.seat);
      if (!s) fail(404, 'no_seat', 'no such seat');
      const want = [...(body.mic ? (['mic'] as const) : []), ...(body.camera ? (['camera'] as const) : [])];
      if (!want.length) fail(400, 'nothing_to_mute', 'say what to mute: mic, camera or both');
      const identity = s!.role === 'host' ? 'host:' + room.host : 'seat:' + s!.code;
      return { status: 200, body: { muted: await lk.mute(room.id, identity, want) } };
    },

    /* ---- the broadcast and recordings ---- */
    broadcastStart: async ({ params, body, request }) => {
      await host(request, params.id);
      return { status: 202, body: { broadcast: await broadcasts.start(params.id, body) } };
    },
    broadcastStop: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 202, body: { broadcast: await broadcasts.stop(params.id) } };
    },
    broadcastBeacon: async ({ params, body, request }) => {
      const c = await bearer(request);
      if (!c || c.role !== 'stage' || c.r !== params.id) fail(403, 'not_stage', 'only the stage page reports this');
      await broadcasts.beacon(params.id, body.phase, body.note);
      return { status: 200, body: { ok: true as const } };
    },
    recap: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { recap: recapOf(await rooms.get(params.id)) } };
    },
    broadcastGet: async ({ params, request }) => {
      await host(request, params.id);
      return { status: 200, body: { broadcast: await broadcasts.get(params.id) } };
    },
    watchStream: async ({ params, reply }) => {
      void reply.header('cache-control', 'public, max-age=0, s-maxage=5');
      return { status: 200, body: await broadcasts.stream(params.id) };
    },
    recordings: async ({ params, request, reply }) => {
      await host(request, params.id);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200, body: { recordings: await broadcasts.recordings(params.id) } };
    },

    watch: async ({ params, reply }) => {
      const room = await rooms.get(params.id);
      void reply.header('cache-control', 'public, max-age=0, s-maxage=2');
      /* the result, once the show is over: the same board everyone saw (names and realised profit), round by round */
      const nameOf = (code: string) => room.seats.find((s) => s.code === code)?.name ?? code;
      const rounds =
        room.state === 'ended'
          ? room.heats.flatMap((h) =>
              h.rounds
                .filter((r) => r.state === 'done' && r.result?.length)
                .map((r) => ({
                  heat: h.name,
                  keep: r.keep ?? 1,
                  rows: r.result!.map((x) => ({
                    rank: x.rank,
                    name: nameOf(x.seat),
                    net: x.net ?? 0,
                    out: !!x.out,
                    ...(x.edgeOk !== undefined ? { edge: x.edge ?? null, edgeOk: x.edgeOk } : {}),
                  })),
                })),
            )
          : [];
      /* stopped before its last bell: nobody is placed, so there is no champion (a bout is then cancelled) */
      const stopped = !!room.stoppedBy;
      const champion = stopped ? null : (rounds.at(-1)?.rows.find((x) => !x.out)?.name ?? null);
      return {
        status: 200,
        body: {
          ...(room.state === 'ended' ? { result: { champion, rounds, ...(stopped ? { stopped } : {}) } } : {}),
          room: {
            name: room.name,
            play: room.play,
            size: room.size,
            drum: room.drum,
            timing: room.timing ?? null,
            hostPlays: !!room.hostPlays,
            mode: modeOf(room),
            state: room.state,
            doorsAt: room.doorsAt ?? null,
            bellAt: room.bellAt ?? null,
            endedAt: room.endedAt ?? null,
            sponsor: room.sponsor ? { name: room.sponsor.name, url: room.sponsor.url ?? null } : null,
            broadcast: !!room.broadcast,
            ...(room.origin?.kind === 'bout' ? { bout: true } : {}),
          },
        },
      };
    },

    openInvite: async ({ params, request }) => {
      const { room, pass } = await rooms.advance(params.token, 'opened');
      const viewer = (await signedIn.current(request))?.user.id ?? null;
      const venue = venues.of(room) ? await venues.forPass(room, pass, originOf(request)) : null;
      let me: { net: number; trades: number; rank: number; of: number; ret: number; venue: true } | undefined;
      if (venue?.status === 'funded') {
        const bd = await venues.board(room),
          row = bd?.rows.find((x) => x.pass === pass.id);
        if (bd && row)
          /* the figure the seat is ranked by (P&L during the round, the final score once settled) */
          me = {
            net: row.pnl,
            trades: row.fills,
            rank: row.rank,
            of: bd.rows.length,
            ret: row.pnlPct,
            venue: true,
          };
      }
      return {
        status: 200,
        body: {
          room: inviteRoom(room),
          pass: invitePass(pass, viewer),
          ...(venue ? { venue } : {}),
          ...(me ? { me } : {}),
          ...duelOf(room, pass),
          ...(['joined', 'ready'].includes(pass.status) ? { seatToken: await seatToken(room, pass) } : {}),
        },
      };
    },
    inviteCard: async ({ params, reply }) => {
      const { room, pass } = await rooms.byToken(params.token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      void reply.header('cache-control', 'private, max-age=60');
      return { status: 200, body: { svg: passSVG(room, pass, passLink(params.token)) } };
    },
    inviteAccept: async ({ params, request }) => {
      const { room, pass } = await rooms.advance(params.token, 'accepted');
      await bouts.seen(room, pass.person ?? null, request.ip);
      return { status: 200, body: await seated(room, pass) };
    },
    inviteJoin: async ({ params, body, request }) => {
      /* in a quick duel the opponent says who they are as they take the seat */
      const said = typeof body?.name === 'string' ? body.name.trim() : '';
      if (said) await rooms.nameDuelist(params.token, said);
      const who = await signedIn.current(request);
      {
        const before = await rooms.byToken(params.token);
        await bouts.guard(before.room, before.pass.person ?? who?.user.id ?? null);
      }
      let { room, pass } = await rooms.advance(params.token, 'joined');
      await bouts.seen(room, pass.person ?? who?.user.id ?? null, request.ip);
      /* a guest who is signed in is theirs from the seat on (unless the pass is someone else's, or they already have a
         place in this room: then the seat is taken without linking) */
      const p = who;
      if (p && !pass.person) {
        const linked = await rooms
          .linkPerson(room.id, pass.id, p.user.id, p.profile.handle ? '@' + p.profile.handle : undefined)
          .catch(() => null);
        if (linked) {
          await users.linkRoom(room.id, p.user.id, 'seat', linked.seat ?? null);
          ({ room, pass } = await rooms.byToken(params.token));
        }
      }
      return { status: 200, body: await seated(room, pass) };
    },
    inviteReady: async ({ params, body, request }) => {
      const bt = await rooms.byToken(params.token);
      await bouts.guard(bt.room, bt.pass.person ?? (await signedIn.current(request))?.user.id ?? null);
      await needLinked(bt.room, bt.pass, 'make your {venue} account first');
      const { room, pass } = await rooms.ready(params.token, body ?? {});
      await bouts.seen(room, pass.person ?? (await signedIn.current(request))?.user.id ?? null, request.ip);
      return { status: 200, body: await seated(room, pass) };
    },
    inviteLeave: async ({ params }) => {
      const { room, pass } = await rooms.leave(params.token);
      return { status: 200, body: { room: inviteRoom(room), pass: invitePass(pass) } };
    },
    venueLink: async ({ params, request }) => {
      const { room, pass } = await rooms.byToken(params.token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (pass.left) fail(409, 'left', 'you left this room');
      if (!venues.of(room)) fail(400, 'no_venue', 'this room has no venue');
      if (!['draft', 'doors'].includes(room.state)) fail(409, 'started', 'seats close at the bell');
      if (!['joined', 'ready'].includes(pass.status)) fail(409, 'take_your_seat', 'take your seat first');
      await venues.link(room, pass);
      return { status: 200, body: { venue: (await venues.forPass(room, pass, originOf(request)))! } };
    },
    venueLinkStart: async ({ params }) => {
      const { room, pass } = await rooms.byToken(params.token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (pass.left) fail(409, 'left', 'you left this room');
      if (!venues.of(room)) fail(400, 'no_venue', 'this room has no venue');
      if (!['draft', 'doors'].includes(room.state)) fail(409, 'started', 'seats close at the bell');
      if (!['joined', 'ready'].includes(pass.status)) fail(409, 'take_your_seat', 'take your seat first');
      return { status: 200, body: await venues.linkStart(room, pass) };
    },
    venueLaunch: async ({ params }) => {
      const { room, pass } = await rooms.byToken(params.token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (pass.left || ENDED.includes(room.state)) fail(409, 'closed', 'this room is closed to you');
      const t = await venues.launchFor(room, pass, launch);
      return { status: 200, body: { token: t.token, exp: t.exp } };
    },

    /* ---- routes the screens need ---- */
    updateRoom: async ({ params, body, request }) => {
      await host(request, params.id);
      if (body.listed === false || body.timing !== undefined) await heldByMarket(params.id);
      ourLogo(body.sponsor?.logo);
      if (body.broadcast === true && !(await grants.canBroadcast((await rooms.get(params.id)).host)))
        fail(403, 'broadcast_not_allowed', 'Broadcasting is by invitation for now: ask the Callout team');
      return { status: 200, body: { room: await rooms.edit(params.id, body) } };
    },

    /* ---- a sponsor's logo: uploaded by a signed-in host, kept here, shown on air ---- */
    uploadLogo: async ({ body, request }) => {
      const p = await signedIn.required(request);
      return { status: 200, body: { logo: await logoStore.upload(p.user.id, body.image) } };
    },
    logo: async ({ params, reply }) => {
      const l = await logoStore.get(params.id);
      if (!l) fail(404, 'no_logo', 'no such logo');
      /* a logo never changes under its address */
      void reply.header('cache-control', 'public, max-age=31536000, immutable');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      void reply.header('content-type', l!.type);
      return { status: 200, body: l!.data };
    },

    /* ---- the seats' profile pictures: by room and seat, so whose account sits there never leaves the server ---- */
    seatFaces: async ({ params, reply }) => {
      const room = await rooms.get(params.id);
      const seats = room.seats.filter((s) => s.person && (s.role === 'player' || s.role === 'host'));
      /* the picture each person shows on EarnDuel: uploaded here, else their Google one */
      const versions = await profiles.faceVersions([...new Set(seats.map((s) => s.person!))]);
      const base = env.ED_AUTH_URL.replace(/\/$/, '');
      const faces: Record<string, string> = {};
      for (const s of seats) {
        const v = versions.get(s.person!);
        if (v != null) faces[s.code] = `${base}/v1/rooms/${room.id}/faces/${s.code}?v=${v}`;
      }
      void reply.header('cache-control', 'public, max-age=30');
      return { status: 200, body: { faces } };
    },
    seatFace: async ({ params, reply }) => {
      const room = await rooms.get(params.id);
      const seat = room.seats.find((s) => s.code === params.seat && (s.role === 'player' || s.role === 'host'));
      const a = seat?.person ? await profiles.face(seat.person) : null;
      if (!a) fail(404, 'no_face', 'this seat has no picture');
      /* the address carries the picture's version; the seat could change hands, so not for ever */
      void reply.header('cache-control', 'public, max-age=3600');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      void reply.header('content-type', a!.type);
      return { status: 200, body: a!.data };
    },
  });

  /* registered on the app itself, not in a plugin scope: a scope copies the body parsers when it is made, and the webhook
     parser (application/webhook+json, below) would never reach the webhook routes (415). Fastify's FSTWRN004 warning
     here is harmless: ts-rest only handles request validation and passes every other error to the app's handler. */
  s.registerRouter(contract, router, app, {
    responseValidation: true,
    requestValidationErrorHandler: (err, _req, reply) => {
      const issue = [err.pathParams, err.headers, err.query, err.body].find(Boolean)?.issues[0];
      const where = issue?.path.length ? issue.path.join('.') + ': ' : '';
      return reply
        .status(400)
        .send({ error: { code: 'bad_request', message: where + (issue?.message ?? 'the request is not valid') } });
    },
  });

  /* the dev outbox: every pass email this local server would have sent */
  if (env.NODE_ENV !== 'production' && mailer.mode === 'outbox')
    app.get('/dev/outbox', async (_req, reply) => reply.send(mailer.outbox.map(({ attachments: _a, ...m }) => m)));

  /** A listed bout with a market riding on it is not its host's to call off, move or take down: only an operator stops it
   *  (the admin area's emergency end, audited). Once its last bell has gone it is theirs to close as any room. */
  async function heldByMarket(id: string) {
    const room = await rooms.get(id);
    if (room.origin?.kind !== 'bout' || !listable(room) || ENDED.includes(room.state)) return;
    const last = room.heats.at(-1)?.rounds.at(-1);
    if (last?.state === 'done' || (last?.state === 'live' && !!last.to && last.to <= clock())) return;
    if (await predictions.liveOn(id))
      fail(409, 'market_live', 'This bout has a live prediction market, so only the Callout team can stop or move it');
  }

  /** Ending an event is one act, whoever asks (the REST route, the host's socket): the round on is closed flat and its
   *  result written, the room is ended (or closed, before the bell), the venue is told, and the video room is closed so
   *  every camera and mic stops. The broadcast stops on the room's own change. */
  async function endEvent(id: string, why: string, by: BoutEnd = 'host'): Promise<Room> {
    if (by === 'host') await heldByMarket(id);
    const rows =
      (await hub
        .running(id)
        ?.closeOutForEnd()
        .catch(() => [])) ?? [];
    const closed = await rooms.close(id, why, rows, by);
    /* the host ending an ended show's lobby (or any end) closes it: the call below is deleted and everyone drops out */
    await rooms.closeLobby(id).catch(() => undefined);
    try {
      if (venues.of(closed)) await venues.close(closed, rooms);
    } catch {
      /* the venue is down: the room is closed regardless */
    }
    /* The recorder is a participant of the video room: deleting the room at once cut the broadcast off before the result and
       the champion had aired. While a broadcast is running the room is deleted after its tail (the stop job is scheduled by
       roomOver on the same event), plus a few seconds for the egress to finish its files. */
    const onAir = await broadcasts
      .get(id)
      .then((b) => b.state === 'live' || b.state === 'starting')
      .catch(() => false);
    if (onAir && env.ED_BROADCAST_TAIL_SEC > 0) {
      const t = setTimeout(() => void lk.deleteRoom(id).catch(() => undefined), (env.ED_BROADCAST_TAIL_SEC + 8) * 1000);
      t.unref();
    } else await lk.deleteRoom(id);
    /* read again: the lobby was closed after the room was */
    return (await rooms.get(id).catch(() => null)) ?? closed;
  }

  /* ---- the engine and the live socket ---- */
  /** the host's actions on the socket: the same room service calls (and venue steps) as the REST routes */
  const hostActions: HostActions = {
    doors: (id) => rooms.doors(id),
    ring: (id) => rooms.callBell(id, env.ED_BELL_COUNTDOWN_SEC * 1000),
    pause: (id) => rooms.pause(id),
    resume: (id) => rooms.resume(id),
    close: (id, why) => endEvent(id, why),
    async admit(id, passId) {
      const room = await rooms.get(id);
      const pass = room.passes.find((p) => p.id === passId);
      if (pass) await needLinked(room, pass, pass.name + ' has not made their {venue} account yet');
      return rooms.admit(id, passId);
    },
    sendBack: (id, passId, why) => rooms.sendBack(id, passId, why),
  };
  /* how Phoenix is asked, by the feed, the candle fill and the admin's check alike: signed in when the server has a
     session wallet (modules/feeds/phoenix-auth.ts), else anonymous */
  const phoenix = createPhoenixHttp({
    secret: env.PHOENIX_AUTH_SECRET,
    ...(o.fetch ? { fetch: o.fetch } : {}),
    clock,
    log: app.log,
  });
  /* the markets beside Perps, priced by CoinGecko (modules/databank): only with a key; polled where the settings say
     (20 s in production, 60 s on staging, not locally unless asked) */
  const coingecko = env.COINGECKO_API_KEY
    ? createCoinGecko({ key: env.COINGECKO_API_KEY, ...(o.fetch ? { fetch: o.fetch } : {}), clock, log: app.log })
    : null;
  const pollMs = 1000 * (env.ED_SPOT_POLL_SEC ?? (env.NODE_ENV === 'production' ? (env.ED_STAGING ? 60 : 20) : 0));
  const databank = coingecko
    ? createDatabank({
        db: o.database.db,
        clock,
        cg: coingecko,
        pollMs,
        spreadBps: env.ED_SPOT_SPREAD_BPS ?? 20,
        bookUsd: env.ED_SPOT_BOOK_USD ?? 400_000,
        log: app.log,
        timers: o.priceTimers ?? env.NODE_ENV !== 'test',
      })
    : null;
  await databank?.load();
  /* the Nigerian stocks (modules/ngx): only with a key; read every 20 minutes in production (the provider's own pace), not
     locally unless asked */
  const ngxPollMs = 1000 * (env.ED_NGX_POLL_SEC ?? (env.NODE_ENV === 'production' ? 1200 : 0));
  const ngx = env.KOBO_API_KEY
    ? createNgx({
        db: o.database.db,
        clock,
        provider: createKobo({ key: env.KOBO_API_KEY, ...(o.fetch ? { fetch: o.fetch } : {}), clock }),
        pollMs: ngxPollMs,
        gapMs: env.NODE_ENV === 'test' ? 0 : 5000,
        spreadBps: env.ED_NGX_SPREAD_BPS ?? 30,
        bookUsd: env.ED_SPOT_BOOK_USD ?? 400_000,
        log: app.log,
        timers: o.priceTimers ?? env.NODE_ENV !== 'test',
      })
    : null;
  await ngx?.load();
  /* every market beside Perps, whoever prices it */
  const spot = combineSpots(databank, ngx);
  const main =
    o.feed ??
    (() => {
      /* Phoenix is the default (live book). Hyperliquid is opt-in (ED_PAPER_FEED=hyperliquid) and stays in the code until the
         benchmark has been run from the production host (pnpm bench:feeds) and the primary feed is chosen. */
      const which = env.ED_PAPER_FEED ?? (env.NODE_ENV === 'test' ? 'rehearsal' : 'phoenix');
      if (which === 'rehearsal') return rehearsalOnlyFeed();
      /* a market that loses its live book is logged and noted for the admin page's error list */
      const onSource = (sym: string, source: string) => {
        if (source === 'rehearsal')
          recordError('provider', new Error(`${sym}: no live book, sending rehearsal prices`), 'price feed');
      };
      if (which === 'hyperliquid') return hyperliquidFeed({ log: app.log, onSource });
      return phoenixFeed({
        phoenix,
        log: app.log,
        onSource,
        ...(env.JUPITER_API_KEY ? { jupiterKey: env.JUPITER_API_KEY } : {}),
      });
    })();
  const feed = spot ? withSpot(main, spot) : main;
  /* the markets' price history, recorded from the live book all the time (a desk's chart opens with hours behind it) */
  const history = createHistory({ db: o.database.db, feed, clock, symbols: DEFAULT_SYMBOLS, log: app.log });
  const liveMain = feed.kind === 'phoenix' || feed.kind === 'hyperliquid';
  if (o.history ?? (env.NODE_ENV !== 'test' && (liveMain || (!!databank && pollMs > 0) || (!!ngx && ngxPollMs > 0)))) {
    history.start();
    spot?.watch((m) => history.add(m.sym));
    app.addHook('onClose', async () => history.stop());
    /* the history our record lacks, and each candle's volume, from the history source (charts open full after a restart).
       The CoinGecko markets fetch their own, once (modules/databank) */
    if (liveMain && env.ED_HISTORY_SOURCE !== 'off') {
      const backfill = createBackfill({ db: o.database.db, clock, symbols: DEFAULT_SYMBOLS, log: app.log, phoenix });
      backfill.start();
      app.addHook('onClose', async () => backfill.stop());
    }
  }
  /* everyone's prices (the Callout Trade screen): the live book's mids and each market's measured volatility */
  const prices = createPrices({
    feed,
    clock,
    symbols: DEFAULT_SYMBOLS,
    spot: spot ?? undefined,
    volatility: () => history.volatility(),
    log: app.log,
    timers: o.priceTimers ?? env.NODE_ENV !== 'test',
  });
  prices.start();
  app.addHook('onClose', async () => prices.stop());
  databank?.start();
  app.addHook('onClose', async () => databank?.stop());
  ngx?.start();
  app.addHook('onClose', async () => ngx?.stop());
  /* everyone's everyday paper account (the Callout Trade screen): one engine for good, started with the room engine (once
     this server owns the database) */
  /* Callout points (seam 4): Edge, Rating, season points, boards and coins, by the founder's rules */
  const points = createPoints({
    db: o.database.db,
    clock,
    seasonStart: env.CALLOUT_SEASON_START ? Date.parse(env.CALLOUT_SEASON_START + 'T00:00:00Z') : null,
    playWeekly: env.ED_PM_WEEKLY_BUDGET ?? 100_000,
  });
  /* the coin books' jobs (docs/COINS.md): the Monday top-up and the daily snapshot, each safe to run again */
  jobs.work(COIN_TOPUP, async () => {
    const t = await points.topUp();
    if (t) app.log.info({ ...t }, 'coins: weekly top-up');
  });
  jobs.work(COIN_SNAPSHOT, async () => {
    const d = await points.snapshot();
    if (d) app.log.info({ day: d.day, index: d.index }, 'coins: daily snapshot');
  });
  for (const [name, cron] of COIN_SCHEDULE) jobs.every(name, cron);
  const desk = createDesk({
    points,
    onCopy: (room, seat) => hubRef?.running(room)?.copied(seat),
    onCallCopy: (id) => void callsRef?.copied(id).catch((e) => app.log.warn({ err: String(e), call: id }, 'call copy')),
    onFade: (t) => void zubyRef?.fadeOpened(t).catch((e) => app.log.warn({ err: String(e), trade: t.id }, 'zuby fade')),
    onClosed: (t) =>
      void zubyRef?.tradeClosed(t).catch((e) => app.log.warn({ err: String(e), trade: t.id }, 'zuby duel')),
    db: o.database.db,
    feed,
    clock,
    symbols: DEFAULT_SYMBOLS,
    spot: spot ?? undefined,
    log: app.log,
    timers: o.deskTimers ?? env.NODE_ENV !== 'test',
  });
  app.addHook('onClose', async () => desk.stop());
  /* his alerts, checked here (price, a move, your position), and his saved settings (seam 8) */
  const alerts = createAlerts({
    db: o.database.db,
    clock,
    prices,
    desk,
    tell: (ids, say) => notify.tell(ids, say),
    log: app.log,
    timers: o.deskTimers ?? env.NODE_ENV !== 'test',
  });
  app.addHook('onClose', async () => alerts.stop());
  /* Zuby (seam 7): its forecast graded in public, its replies, fades, the Live ghost; one Zuby for everyone */
  const zuby = createZuby({
    db: o.database.db,
    clock,
    prices,
    candles: (sym, tf) => history.candles(sym, tf),
    desk,
    symbols: DEFAULT_SYMBOLS,
    log: app.log,
    timers: o.deskTimers ?? env.NODE_ENV !== 'test',
  });
  zubyRef = zuby;
  alerts.linkZuby((sym, tf) => zuby.chgNow(sym, tf as ChartTf));
  /* the market page behind Zuby's button (modules/marketdesk) */
  const marketDesk = createMarketDesk({
    db: o.database.db,
    clock,
    prices,
    cg: coingecko,
    databank,
    phoenix,
    ...(o.fetch ? { fetch: o.fetch } : {}),
    zuby: (sym, tf) => zuby.now(sym, tf),
    candles: (sym, tf) => history.candles(sym, tf),
    calls: {
      list: (viewer, sym) => callsRef!.list(viewer, sym),
      consensus: (sym) => callsRef!.consensus(sym),
    },
    perDay: env.ED_DESK_CG_PER_DAY ?? 5000,
    predictions: (sym) => pmRef!.openOnSym(sym),
    log: app.log,
    timers: o.deskTimers ?? (env.NODE_ENV !== 'test' && pollMs > 0),
  });
  marketDesk.start();
  app.addHook('onClose', async () => marketDesk.stop());
  app.addHook('onClose', async () => zuby.stop());
  /* analysts' calls (seam 3): posted by analysts, settled here on the live price, paid by his rules */
  profileRef = createProfile({ db: o.database.db, points });
  const calls = createCalls({
    db: o.database.db,
    clock,
    prices,
    desk,
    points,
    baseUrl: env.ED_AUTH_URL,
    transcriber: env.DEEPGRAM_API_KEY ? deepgram(env.DEEPGRAM_API_KEY, o.fetch) : null,
    tell: (ids, say) => notify.tell(ids, say),
    log: app.log,
    timers: o.deskTimers ?? env.NODE_ENV !== 'test',
    onChange: (c) => void alerts.callChanged(c).catch((e) => app.log.warn({ err: String(e) }, 'call alerts')),
    rightAt: (sym, tf, t0, move) => zuby.rightAt(sym, tf, t0, move),
  });
  callsRef = calls;
  zuby.linkCalls((sym) => calls.forZuby(sym));
  alerts.linkCalls({ lean: (sym) => calls.consensus(sym), isOpen: (id) => calls.isOpen(id) });
  app.addHook('onClose', async () => calls.stop());
  /* Callout bouts (seam 5): his format on our rooms; placed on Edge, paid in coins */
  const bouts = createBouts({
    db: o.database.db,
    clock,
    rooms,
    points,
    tell: (ids, say) => notify.tell(ids, say),
    log: app.log,
  });
  boutsRef = bouts;
  /* coin predictions (docs/COINS.md section 4): questions on rounds and on the big markets, on the house's pools */
  const pm = createPmarkets({
    db: o.database.db,
    clock,
    points,
    house: createHouse(points),
    settings: {
      roundSeed: env.ED_PM_ROUND_SEED ?? 200,
      marketSeed: env.ED_PM_MARKET_SEED ?? 500,
      weeklyBudget: env.ED_PM_WEEKLY_BUDGET ?? 100_000,
      personCap: env.ED_PM_PERSON_CAP ?? 1000,
      roundClosePct: env.ED_PM_ROUND_CLOSE_PCT ?? 100 / 3,
      roundMinOpenSec: env.ED_PM_ROUND_MIN_OPEN_SEC ?? 60,
      marketClosePct: env.ED_PM_MARKET_CLOSE_PCT ?? 100 / 3,
      marketMinBeforeMin: env.ED_PM_MARKET_MIN_BEFORE_MIN ?? 15,
      marketEveryMin: env.ED_PM_MARKET_EVERY_MIN ?? 180,
      marketLifeMin: env.ED_PM_MARKET_LIFE_MIN ?? 360,
    },
    rooms,
    partner: (room) => !!venues.of(room),
    marketOf: (room) => ghostMarket(room),
    prices,
    candles: (sym) => history.candles(sym, '1m'),
    expects: async (sym, hours) => {
      const f = await zuby.now(sym, '1H');
      return f.path[Math.min(f.path.length, Math.max(1, hours)) - 1]?.m ?? null;
    },
    symbols: DEFAULT_SYMBOLS.slice(0, 5),
    callOf: (id) => calls.levels(id),
    record: (sym, from, to) => history.record(sym, from, to),
    asked: (id) => void usdcRef?.openPrice(id).catch((e) => app.log.warn({ err: String(e) }, 'usdc price question')),
    tell: (ids, say) => notify.tell(ids, say),
    broadcast: (id, markets) => hubRef?.running(id)?.broadcast('markets', { markets }),
    log: app.log,
  });
  pmRef = pm;
  const usdc = createUsdc({
    db: o.database.db,
    clock,
    chain: o.pmChain !== undefined ? o.pmChain : pmUsdc.chain ? createPmChain(pmUsdc.chain) : null,
    settings: pmUsdc.settings,
    coins: pm,
    callOf: (id) => calls.levels(id),
    isAnalyst: (id) => calls.isAnalyst(id),
    priceOf: (sym) => {
      const p = prices.list().find((m) => m.sym === sym);
      return p?.price && !p.stale ? p.price : null;
    },
    record: (sym, from, to) => history.record(sym, from, to),
    walletOf: (id) => wallets.of(id),
    tell: (ids, say) => notify.tell(ids, say),
    log: app.log,
  });
  usdcRef = usdc;
  app.decorate('usdc', usdc);
  app.decorate('pmarkets', pm);
  if (o.deskTimers ?? env.NODE_ENV !== 'test') {
    const every = setInterval(
      () =>
        void pm
          .sweep()
          .then(() => usdc.sweep())
          .catch((e) => app.log.warn({ err: e }, 'predictions sweep')),
      15_000,
    );
    every.unref();
    app.addHook('onClose', async () => clearInterval(every));
  }
  const hub = createHub({
    rooms,
    store,
    feed,
    clock,
    log: app.log,
    actions: hostActions,
    timers: o.liveTimers ?? env.NODE_ENV !== 'test',
    ...(env.ED_PAPER_STALE_MS ? { paper: { staleMs: env.ED_PAPER_STALE_MS } } : {}),
    vol: (sym) => prices.volOf(sym),
    chartBars: (sym) =>
      history.candles(sym, '1m').then((rows) => rows.slice(-60).map(({ t, o, h, l, c }) => ({ t, o, h, l, c }))),
    async venueBoard(room) {
      const bd = await venues.board(room);
      return bd
        ? {
            rows: bd.rows.map((r) => ({
              ...(r.seat ? { seat: r.seat } : {}),
              ...(r.handle ? { handle: r.handle } : {}),
              net: r.net,
              pnl: r.pnl,
              pnlPct: r.pnlPct,
              open: r.open,
              fills: r.fills,
              held: r.held,
              out: r.out,
              equity: r.equity,
              drawdownPct: r.drawdownPct,
              exposure: r.exposure,
            })),
            tape: bd.tape,
          }
        : null;
    },
    venue: {
      trading: (room, state, reason) => venues.setTrading(room, state, reason),
      settle: (room) => venues.settle(rooms, room),
    },
  });
  /* share links: the card is made from our records (modules/shares) */
  const shareLinks = createShares({
    db: o.database.db,
    clock,
    base: env.ED_AUTH_URL,
    account: (id) => desk.account(id),
    price: (sym) => prices.list().find((m) => m.sym === sym)?.price ?? null,
    call: (id) => calls.get(id, null),
    bouts: (id) => bouts.mine(id),
  });
  /* Live chat: saved, then sent on the room's socket to everyone in it */
  const chat = createChat({
    db: o.database.db,
    clock,
    room: (id) => rooms.get(id),
    broadcast: (id, line) => hub.running(id)?.broadcast('chat', line),
  });
  hubRef = hub;
  await registerLive(app, {
    caps,
    rooms,
    hub,
    clock,
    prices,
    paper: {
      watch: (userId, f) => desk.watch(userId, f),
      who: async (req) => (await signedIn.current(req))?.user.id ?? null,
      origin: env.APP_ORIGIN,
    },
    maxViewers: env.ED_MAX_VIEWERS,
    maxPerIp: env.ED_MAX_SOCKETS_PER_IP,
    maxSockets: env.ED_MAX_SOCKETS,
  });
  /* the engine runs from the moment the app is ready, unless the entry point holds it back (deferEngine) until it owns
     the database; startEngine() is idempotent */
  let engineStarted = false;
  const startEngine = async () => {
    if (engineStarted) return;
    engineStarted = true;
    await hub.start();
    await desk.start();
    await alerts.start();
    await calls.start();
    zuby.start();
  };
  if (o.deferEngine) hub.hold();
  app.addHook('onReady', async () => {
    if (!o.deferEngine) await startEngine();
  });
  app.decorate('startEngine', startEngine);

  /* the admin area: the process's numbers sampled into a ring buffer, and the read-only views over them */
  const vitals = createVitals({
    rooms: () => hub.size,
    sockets: () => app.websocketServer?.clients.size ?? 0,
    persist: {
      save: (m) => store.putMetric(m),
      load: async (since) =>
        (await store.metricsSince(since)).map(({ t, heapMb, rssMb, loopP99Ms, sockets, rooms: r }) => ({
          t,
          heapMb,
          rssMb,
          loopP99Ms,
          sockets,
          rooms: r,
        })),
      prune: (before) => store.pruneMetrics(before),
    },
  });
  /* what an operator may do from the admin area; the service audits each one */
  const adminActions = {
    endRoom: async (id: string, why: string, cause: BoutEnd) => (await endEvent(id, why, cause)).state as string,
    evict: (id: string) => hub.evict(id),
    resendPass: async (roomId: string, passId: string) => {
      const room = await rooms.get(roomId);
      const pass = room.passes.find((p) => p.id === passId);
      if (!pass) fail(404, 'no_pass', 'no such pass');
      if (!pass.contact || !EMAIL_RE.test(pass.contact) || pass.status === 'revoked')
        fail(409, 'no_email', 'this pass has no address to send to, or it was revoked');
      await rooms.setPassMail(roomId, passId, { status: 'queued' });
      await jobs.send(PASS_EMAIL, { roomId, passId, at: clock() });
      return true;
    },
  };
  const admin = createAdminService({
    phoenix,
    predictions: () => pm.budget(),
    chain: {
      wallet: () => usdc.house(),
      callMarket: (id, by, why) => usdc.openCall(id, { admin: by, why }),
    },
    actions: adminActions,
    scoring: { results: scoring.adminResults, setVoid: scoring.setVoid },
    points,
    recomputeBoards: scoring.recompute,
    badges: { set: profiles.setBadge },
    grants,
    /* the broadcast service is made further down: these are only called once the app is running */
    broadcasts: {
      adminOverview: () => broadcasts.adminOverview(),
      usageOf: (userId) => broadcasts.usageOf(userId),
      info: async (roomId) => {
        const b = await broadcasts.get(roomId);
        return { state: b.state, error: b.error ?? null };
      },
      stop: async (roomId) => ({ state: (await broadcasts.stop(roomId)).state }),
    },
    mail: mailer,
    appOrigin: env.APP_ORIGIN,
    moderation: { reports: safety.reports, resolve: safety.resolve },
    env,
    database: o.database,
    store,
    hub,
    jobs,
    vitals,
    sockets: () => app.websocketServer?.clients.size ?? 0,
    engine: () => (engineStarted ? 'running' : 'starting'),
    ...(o.fetch ? { fetch: o.fetch } : {}),
    venueFetch,
    clock,
  });
  app.addHook('onReady', async () => vitals.start());
  app.addHook('onClose', async () => vitals.stop());
  app.addHook('onClose', async () => {
    await hub.stop(); // already stopped by the socket plugin's preClose when it ran; stopping twice is harmless
    feed.close();
  });
  app.decorate('hub', hub);

  /* ---- video: LiveKit's webhooks become the seats' video state ---- */
  // LiveKit posts with this content type; the signature is over the exact bytes, so the raw body is kept.
  app.addContentTypeParser('application/webhook+json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = String(body);
    try {
      done(null, JSON.parse(String(body) || '{}'));
    } catch {
      done(new ApiError(400, 'bad_json', 'the body is not JSON'), undefined);
    }
  });
  const seenWebhooks = new Set<string>();
  const lastVideoAt = new Map<string, number>();
  /** participant left by their own choice (LiveKit's DisconnectReason CLIENT_INITIATED) */
  const LEFT = 1,
    DUPLICATE = 2,
    REMOVED = 4,
    ROOM_GONE = [5, 10];
  const pendingLeft = new Map<string, ReturnType<typeof setTimeout>>();
  async function videoEvent(e: LivekitEvent) {
    /* LiveKit retries a webhook it thinks failed: each event counts once */
    if (e.id) {
      if (seenWebhooks.has(e.id)) return;
      seenWebhooks.add(e.id);
      if (seenWebhooks.size > 5000) seenWebhooks.delete(seenWebhooks.values().next().value!);
    }
    const room = await rooms.get(e.room).catch(() => null);
    if (!room || ENDED.includes(room.state)) return;
    const code = e.identity.startsWith('seat:')
      ? e.identity.slice(5)
      : e.identity.startsWith('host:')
        ? room.seats.find((s) => s.role === 'host')?.code
        : undefined;
    if (!code || !room.seats.some((s) => s.code === code)) return;
    /* webhooks can arrive out of order: an older one never overwrites a newer one */
    const k = room.id + ':' + code;
    if (e.at && e.at < (lastVideoAt.get(k) ?? 0)) return;
    if (e.at) lastVideoAt.set(k, e.at);
    switch (e.event) {
      case 'participant_joined':
        /* back inside the grace: the leave never happened */
        if (pendingLeft.has(k)) {
          clearTimeout(pendingLeft.get(k));
          pendingLeft.delete(k);
          break;
        }
        await rooms.media(room.id, code, { state: 'on' });
        break;
      case 'participant_left': {
        if (e.reason === DUPLICATE || ROOM_GONE.includes(e.reason)) return; // reconnected elsewhere, or the room closed
        const state = e.reason === LEFT || e.reason === REMOVED ? 'left' : 'dropped';
        /* a connection that comes back within the grace (a page change, a reload, a blip) is not news: wait before saying so */
        if (env.ED_VIDEO_GRACE_MS > 0) {
          clearTimeout(pendingLeft.get(k));
          const t = setTimeout(() => {
            pendingLeft.delete(k);
            void rooms.media(room.id, code, { state }).catch((err) => app.log.warn({ err: String(err) }, 'video left'));
          }, env.ED_VIDEO_GRACE_MS);
          t.unref?.();
          pendingLeft.set(k, t);
        } else await rooms.media(room.id, code, { state });
        break;
      }
      case 'participant_connection_aborted':
        await rooms.media(room.id, code, { state: 'dropped' });
        break;
      case 'track_published':
      case 'track_unpublished':
        if (e.source) await rooms.media(room.id, code, { [e.source]: e.event === 'track_published' });
        break;
    }
  }

  /* ---- the broadcast: LiveKit Egress composing the stage page ---- */
  const storage = o.storage ?? storageService(env);
  const broadcasts = broadcastService({
    stream: cloudflareStream(env),
    sealSecret: env.ROOM_SIGNING_SECRET,
    store,
    rooms,
    egress: o.egress ?? egressService(env, storage),
    storage,
    jobs,
    caps,
    clock,
    appOrigin: env.APP_ORIGIN,
    tailSec: env.ED_BROADCAST_TAIL_SEC,
    canBroadcast: (userId) => grants.canBroadcast(userId),
    monthlyLimit: async (userId) => (await grants.limit(userId)).minutes,
    /* the rooms this person hosted since a time: a room_people row with role host (the rooms they made while signed in) */
    hostedSince: async (userId, since) =>
      (
        await o.database.db
          .select({ id: roomPeople.roomId })
          .from(roomPeople)
          .where(and(eq(roomPeople.userId, userId), eq(roomPeople.role, 'host'), gte(roomPeople.at, since)))
      ).map((r) => r.id),
    log: app.log,
  });
  /** the market Zuby's ghost trades in a room: the bout's own when locked to one, else the first listed market priced */
  async function ghostMarket(room: { origin?: { kind: string; id?: string } }) {
    if (room.origin?.kind === 'bout' && room.origin.id) {
      const [b] = await o.database.db
        .select({ market: boutsTable.market })
        .from(boutsTable)
        .where(eq(boutsTable.id, room.origin.id));
      if (b?.market) return b.market;
    }
    return prices.list().find((m) => m.price != null)?.sym ?? null;
  }
  /* the show is over: the broadcast runs on for the result and the champion, then stops */
  rooms.onChange((room, events) => {
    /* Go live: the broadcast and recording start by themselves when the doors open (ED_BROADCAST_START=doors, the default)
       or at the bell's countdown (=bell), once a show: a later bell never starts a second recording */
    const startOn = env.ED_BROADCAST_START === 'bell' ? ['room.countdown', 'room.bell'] : ['room.doors'];
    /* a quick duel has no cameras and no broadcast */
    if (room.origin?.kind !== 'quick' && events.some(([t]) => startOn.includes(t)))
      void broadcasts
        .autoStart(room.id)
        .then((r) => {
          if (!r.started && r.why) app.log.info({ room: room.id, why: r.why }, 'broadcast not started');
        })
        .catch((e) => app.log.error({ err: e, room: room.id }, 'broadcast auto-start'));
    /* a seat that leaves a live show is put out at a partner venue (it closes the seat's positions and refuses more orders) */
    for (const [t, d] of events)
      if (t === 'seat.left' && d.live && typeof d.seat === 'string' && venues.of(room))
        void venues
          .seatOut(room, d.seat, 'left')
          .catch((e) => app.log.warn({ err: String(e), room: room.id }, 'seat out'));
    /* a quick duel's bell rings by itself once both players are in */
    if (room.origin?.kind === 'quick')
      void duels.onChange(room).catch((e) => app.log.error({ err: e, room: room.id }, 'duel bell'));
    /* a callout's room going on air, or ending, moves the callout */
    void callouts.onRoom(room, events).catch((e) => app.log.error({ err: e, room: room.id }, 'callout room event'));
    /* Zuby's ghost in a Paper room's rounds (seam 7): not in a quick duel (anonymous practice) or at a partner venue. It
       trades the bout's market when the bout is locked to one, else the first listed market (his Live screen's own fallback) */
    if (
      room.play === 'paper' &&
      room.origin?.kind !== 'quick' &&
      !venues.of(room) &&
      events.some(([t]) => t === 'round.start' || t === 'round.end')
    )
      void ghostMarket(room)
        .then((sym) => zuby.onRoom(room, events as Array<[string, Record<string, unknown>]>, sym))
        .catch((e) => app.log.warn({ err: String(e), room: room.id }, 'zuby ghost'));
    /* coin predictions open on a round's bell and settle on its result */
    void pm.onRoom(room, events as Array<[string, Record<string, unknown>]>);
    /* a Callout bout follows its room: the bell (stakes held), closed before it (off), ended (placed on Edge and paid) */
    if (room.origin?.kind === 'bout') {
      const ev = (t: string) => events.some(([x]) => x === t);
      const by = (t: string) => (events.find(([x]) => x === t)?.[1] as { by?: BoutEnd } | undefined)?.by ?? 'host';
      void (async () => {
        if (ev('room.bell')) await bouts.roomRang(room);
        if (ev('room.closed')) await bouts.roomClosed(room, by('room.closed'));
        if (ev('room.ended')) await bouts.roomEnded(room, by('room.ended'));
      })().catch((e) => app.log.error({ err: e, room: room.id }, 'bout follow'));
    }
    /* a show that ended is scored: each real person's finish, then their rating and points */
    if (events.some(([t]) => t === 'room.ended'))
      void jobs
        .send(SCORE_ROOM, { roomId: room.id })
        .catch((e) => app.log.error({ err: e, room: room.id }, 'score job'));
    if (
      room.origin?.kind !== 'quick' &&
      (room.origin?.kind !== 'bout' || listable(room)) &&
      events.some(([t]) => t === 'room.ended' || t === 'room.closed')
    )
      void results.publish(room).catch((e) => app.log.error({ err: e, room: room.id }, 'publish result'));
    if (events.some(([t]) => t === 'room.ended' || t === 'room.closed'))
      void broadcasts.roomOver(room.id).catch((e) => app.log.error({ err: e, room: room.id }, 'broadcast stop'));
  });

  /* by the clock: callout reminders and expiries, once a minute (the tests call `sweep` themselves) */
  if (o.liveTimers ?? env.NODE_ENV !== 'test') {
    const tick = setInterval(() => {
      void callouts.sweep().catch((e) => app.log.error({ err: e }, 'callout sweep'));
      void duels.sweep().catch((e) => app.log.error({ err: e }, 'duel sweep'));
      void predictions.sweep().catch((e) => app.log.error({ err: e }, 'prediction sweep'));
      void closeDueLobbies().catch((e) => app.log.error({ err: e }, 'lobby sweep'));
    }, 60_000);
    tick.unref();
    app.addHook('onClose', async () => clearInterval(tick));
  }
  app.addHook('onClose', async () => {
    for (const t of pendingLeft.values()) clearTimeout(t);
    await jobs.stop();
  });
  app.decorate('jobs', jobs);
  app.decorate('rooms', rooms);
  app.decorate('scoring', scoring);
  app.decorate('desk', desk);
  app.decorate('points', points);
  app.decorate('bouts', bouts);
  app.decorate('alerts', alerts);
  app.decorate('calls', calls);
  app.decorate('zuby', zuby);
  app.decorate('prices', prices);
  app.decorate('marketDesk', marketDesk);
  app.decorate('databank', databank);
  app.decorate('ngx', ngx);
  app.decorate('callouts', callouts);
  app.decorate('play', play);
  app.decorate('duels', duels);
  app.decorate('predictions', predictions);
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    jobs: JobQueue;
    rooms: ReturnType<typeof createRoomService>;
    scoring: ScoringService;
    desk: Desk;
    points: Points;
    bouts: Bouts;
    alerts: Alerts;
    calls: Calls;
    zuby: Zuby;
    prices: Prices;
    marketDesk: MarketDesk;
    /** the CoinGecko markets; null without a key */
    databank: Databank | null;
    /** the Nigerian stocks; null without a key */
    ngx: Ngx | null;
    callouts: CalloutService;
    play: PlayService;
    duels: DuelService;
    predictions: Predictions;
    pmarkets: Pmarkets;
    usdc: Usdc;
    closeDueLobbies: () => Promise<number>;
    hub: Hub;
    /** start the room engine (only needed when the app was built with deferEngine) */
    startEngine(): Promise<void>;
  }
}
