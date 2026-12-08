// The REST contract between apps/web and apps/server (ts-rest). Every route, its input and its output, typed once.
// Host routes take the room's host token (Authorization: Bearer …); invitee routes take the pass token in the path.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import {
  admit,
  devices,
  drum,
  fieldSize,
  ledgerEvent,
  pass,
  passId,
  place,
  play,
  room,
  roomId,
  roomMode,
  roomState,
  seatCode,
  timing,
} from './domain';
import { terminalFacts } from './live';
import { people } from './people';
import { site } from './site';
import { adminResultRow, scoring } from './scoring';
import { profiles } from './profiles';
import { social } from './social';
import { predictions } from './predictions';
import { admin, adminEmergencyBody, adminEndBody, adminHouseWallet } from './admin';
import { daily } from './play';
import { prices } from './prices';
import { marketDesk } from './marketdesk';
import { pmMarket, pmarkets } from './pmarkets';
import { pmchain } from './pmchain';
import { paper } from './paper';
import { points } from './points';
import { bouts } from './bouts';
import { alerts } from './alerts';
import { calls } from './calls';
import { zuby } from './zuby';
import { showbets } from './showbets';
import { shares } from './shares';
import { calloutProfiles } from './callout-profile';

const c = initContract();

export const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type ApiErrorBody = z.infer<typeof apiError>;
const errors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  409: apiError,
  410: apiError,
  429: apiError,
} as const;

const roomParams = z.object({ id: roomId });
const passParams = z.object({ id: roomId, pass: passId });
const tokenParams = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22,64}$/) });
const venueParams = z.object({ venue: z.string().regex(/^[a-z0-9_-]{2,32}$/) });
const empty = z.object({}).passthrough().optional();

/* ---------------- venues ---------------- */
export const venuePublic = z.object({
  id: z.string(),
  name: z.string(),
  paper: z.boolean(),
  /** The test venue is for developers only. */
  dev: z.boolean(),
  kind: z.string(),
  blurb: z.string(),
  funds: z.string(),
  fundsLine: z.string(),
  markets: z.array(z.string()),
  startBalance: z.number(),
  status: z.enum(['ready', 'awaiting']),
  brand: z.object({ color: z.string(), letter: z.string() }),
  eligibility: z.string(),
  note: z.string().nullable(),
});
/** What a guest's page may know about their own venue account. */
export const venueForPass = z.object({
  venue: z.string(),
  paper: z.boolean(),
  launch: z.boolean(),
  name: z.string(),
  funds: z.string(),
  fundsLine: z.string(),
  blurb: z.string(),
  brand: z.object({ color: z.string(), letter: z.string() }),
  eligibility: z.string(),
  status: z.enum(['not_linked', 'linking', 'linked', 'funded']),
  /** linked with a popup on the venue's own site (NectarFi) rather than a button here */
  oauth: z.boolean().optional(),
  start: z.number(),
  account: z.string().nullable(),
  url: z.string().nullable(),
  /** false: this venue's contest is real money, and its screen is never framed here (a partner frame is for paper only) */
  frame: z.boolean().optional(),
});
const position = z.object({}).passthrough();
/** One open position at a partner venue, as the show draws it (VCP 1.0 `position.snapshot`, moved by fills between
 *  snapshots). Markets are bare symbols (`SOL`); the side is the position's, never the trade's. */
export const venueExposure = z.object({
  market: z.string(),
  side: z.enum(['long', 'short']),
  qty: z.number(),
  entry: z.number(),
  mark: z.number(),
  upnl: z.number(),
  lev: z.number().nullable(),
  margin: z.number().nullable(),
  tp: z.number().nullable(),
  sl: z.number().nullable(),
});
export type VenueExposure = z.infer<typeof venueExposure>;
/** What closed (or caused) a fill or a position at a partner venue: VCP 1.0 `position.closed.trigger`, and NectarFi's
 *  `order.filled.trigger` (an open is `player`). */
export const venueTrigger = z.enum(['player', 'take_profit', 'stop', 'liquidation', 'flatten', 'seat_out']);
export type VenueTrigger = z.infer<typeof venueTrigger>;
/** VCP 1.0 `order.filled` data as NectarFi sends it. `side` is the order's (buy/sell); `posSide` and `trigger` are
 *  NectarFi's additions (absent from an older venue, which is then read from `side` and `effect`). */
export const vcpFillData = z.object({
  fill: z.string(),
  order: z.string(),
  market: z.string(),
  side: z.enum(['buy', 'sell']),
  qty: z.number(),
  price: z.number(),
  fee: z.number(),
  effect: z.enum(['open', 'reduce', 'close']),
  realized: z.number(),
  balance: z.number(),
  posSide: z.enum(['long', 'short']).optional(),
  trigger: venueTrigger.optional(),
});
export type VcpFillData = z.infer<typeof vcpFillData>;
/** One line of a venue room's trade tape (the host's board; the programme gets it through the `floor` cue). */
export const venueTapeItem = z.object({
  id: z.string(),
  account: z.string(),
  seat: z.string().optional(),
  handle: z.string().optional(),
  market: z.string(),
  side: z.enum(['long', 'short']),
  action: z.enum(['open', 'add', 'reduce', 'close']),
  qty: z.number(),
  price: z.number(),
  fee: z.number(),
  realized: z.number(),
  trigger: venueTrigger.nullable(),
  at: z.number(),
});
export type VenueTapeItem = z.infer<typeof venueTapeItem>;
export const boardRow = z.object({
  account: z.string(),
  pass: z.string().nullable(),
  seat: z.string().optional(),
  handle: z.string().optional(),
  status: z.string(),
  start: z.number(),
  equity: z.number(),
  balance: z.number(),
  unrealized: z.number(),
  margin: z.number(),
  /** Realised profit after fees: the final score once the round's end has flattened the seat. */
  net: z.number(),
  /** Open P&L. */
  open: z.number(),
  ret: z.number(),
  /** live P&L, equity − start: the venue's last balance snapshot, moved by fills and marks folded since */
  live: z.number().optional(),
  /** The rank: `live` during the round, `net` once settled (`scoring`) */
  pnl: z.number().optional(),
  /** `pnl` as a per cent of start */
  pnlPct: z.number().optional(),
  positions: z.array(position),
  fills: z.number(),
  closed: z.number(),
  held: z.boolean(),
  /** a partner's seat that crossed the 25% drawdown and was put out */
  out: z.boolean().optional(),
  mismatch: z.object({ snapshot: z.number(), fold: z.number() }).nullable(),
  updatedAt: z.number().nullable(),
  /** what the seat holds now */
  exposure: z.array(venueExposure).optional(),
  /** the fall from the seat's peak equity, in per cent (the venue puts a seat out at 15) */
  drawdownPct: z.number().optional(),
  rank: z.number(),
});
export const trading = z.object({
  state: z.enum(['open', 'locked', 'closed', 'close_only']),
  at: z.number(),
  reason: z.string().optional(),
});
export const board = z.object({
  venue: venuePublic,
  trading,
  windows: z.array(z.object({ from: z.number(), to: z.number().nullable() })),
  registered: z.boolean(),
  counts: z.object({
    applied: z.number(),
    duplicates: z.number(),
    gaps: z.number(),
    outside: z.number(),
    pulled: z.number(),
    /** closing fills that arrived after the window (the venue's flatten, stops, liquidations): counted */
    late: z.number().optional(),
  }),
  audit: z.array(z.object({ at: z.number(), note: z.string() })),
  /** live: ranked by live P&L (a round is trading or paused) · final: ranked by realised after fees (flattened at a round's end) */
  scoring: z.enum(['live', 'final']).optional(),
  rows: z.array(boardRow),
  /** the latest fills across the room, newest first */
  tape: z.array(venueTapeItem).optional(),
});
export const ingestResult = z.object({
  how: z.enum(['signed', 'unsigned']),
  applied: z.number(),
  duplicates: z.number(),
  gaps: z.number().optional(),
  ignored: z.number().optional(),
  unknown: z.number().optional(),
});

/* ---------------- what an invitee's page reads ---------------- */
/** The room's facts and clock, never other passes or contacts. */
export const inviteRoom = z.object({
  id: roomId,
  name: z.string(),
  play,
  size: fieldSize,
  hostPlays: z.boolean(),
  mode: roomMode,
  state: roomState,
  timing,
  place: place.nullable(),
  drum,
  tz: z.string().nullable(),
  doorsAt: z.number().nullable(),
  bellAt: z.number().nullable(),
  endedAt: z.number().nullable(),
  /** the show is over but the lobby is open: until when (ms); null when there is none */
  lobbyUntil: z.number().nullable(),
  round: z.object({ name: z.string(), from: z.number(), to: z.number().optional() }).nullable(),
  realtime: z.boolean(),
  /** the battle is broadcast live: the seat's camera and voice are public on its watch page */
  broadcast: z.boolean(),
  /** a Callout bout's id (its stake is read from GET /v1/bouts/:id), null for any other room */
  bout: z.string().nullable().optional(),
  /** a bout's coin stake for each player (0 solo); null for any other room, or a bout made before it was kept here */
  stake: z.number().int().nullable().optional(),
});
/** The invitee's own pass, and nothing of anyone else's. */
export const invitePass = z.object({
  id: passId,
  name: z.string(),
  seat: z.string().nullable(),
  status: z.enum(['sent', 'opened', 'accepted', 'joined', 'ready', 'revoked']),
  admit: admit.nullable(),
  devices: devices.nullable(),
  left: z.number().nullable(),
  /** the pass is linked to an account: its result is kept on that person's profile */
  kept: z.boolean().optional(),
  /** the pass is linked to the account asking (its session cookie came with the request) */
  mine: z.boolean().optional(),
});
export const inviteView = z.object({
  room: inviteRoom,
  pass: invitePass,
  venue: venueForPass.optional(),
  /** A venue seat's own verified numbers (this pass's row only). */
  me: z
    .object({
      net: z.number(),
      trades: z.number(),
      rank: z.number(),
      of: z.number(),
      ret: z.number(),
      venue: z.literal(true),
    })
    .optional(),
  /** The seat's capability token, once the seat is taken. */
  seatToken: z.string().optional(),
  /** A quick duel (no accounts, practice only): whether this pass is the one who started it, the link to send the
   *  opponent (to the starter only, while the other seat is empty), and the opponent's name once they are in. */
  duel: z.object({ starter: z.boolean(), invite: z.string().nullable(), opponent: z.string().nullable() }).optional(),
});

/** A quick duel: a name and a round of 5 or 10 minutes. No account. */
export const createDuelBody = z.object({
  name: z.string().min(1).max(40),
  roundMin: z.union([z.literal(5), z.literal(10)]),
});

export const realtimeGrant = z.object({
  url: z.string(),
  token: z.string(),
  identity: z.string(),
  hostIdentity: z.string(),
});

/* ---------------- requests ---------------- */
/** a sponsor as the host sets it: the name (up to 40 characters), a logo uploaded first (`POST /v1/logos`, its address),
 *  and a website (https) */
export const sponsorInput = z.object({
  name: z.string().max(40),
  logo: z.string().max(300).nullable().optional(),
  url: z.string().max(200).nullable().optional(),
});
export type SponsorInput = z.infer<typeof sponsorInput>;

/** a logo to keep: PNG (transparency kept), JPEG or WebP, base64; the page shrinks it first and the server again */
export const logoUpload = z.object({
  type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  image: z.string().min(100).max(2_800_000),
});

export const createRoomBody = z.object({
  name: z.string(),
  play: play.optional(),
  size: z.number().int().optional(),
  drum: drum.partial().optional(),
  timing: timing.optional(),
  place: place.optional(),
  tz: z.string().optional(),
  hostPlays: z.boolean().optional(),
  /** Easy (the default) or Hard */
  mode: roomMode.optional(),
  sponsor: sponsorInput.optional(),
  /** list the show publicly (needs a set time) */
  listed: z.boolean().optional(),
  /** broadcast this battle (a live public stream and a server recording); needs broadcast access */
  broadcast: z.boolean().optional(),
  /** a Callout bout (28 Nov 2026): a Paper contest ranked on Edge, with this coin stake for each player (none solo) */
  bout: z.object({ stake: z.number().int() }).optional(),
});
export type CreateRoomBody = z.infer<typeof createRoomBody>;

/** What the host may change before the bell. The field, the venue and "you in this contest" are fixed once the room exists. */
/** whether a pass can go to an @handle, and who that is (the host's Passes form asks as they type) */
export const inviteCheck = z.object({
  ok: z.boolean(),
  /** why not, as a code (no_profile, self_invite, not_allowed, already_invited) and in words */
  code: z.string().nullable(),
  why: z.string().nullable(),
  person: z.object({ handle: z.string(), displayName: z.string().nullable(), image: z.string().nullable() }).nullable(),
});
export type InviteCheck = z.infer<typeof inviteCheck>;

export const updateRoomBody = z.object({
  name: z.string().optional(),
  play: z.enum(['paper', 'floor']).optional(),
  drum: drum.pick({ roundMin: true, breakMin: true, preshowMin: true }).partial().optional(),
  timing: timing.optional(),
  /** null: Online */
  place: place.nullable().optional(),
  /** null: no sponsor */
  sponsor: sponsorInput.nullable().optional(),
  listed: z.boolean().optional(),
  /** until the doors open */
  mode: roomMode.optional(),
  /** broadcast this battle; can be changed until Go live, and switching it on needs broadcast access */
  broadcast: z.boolean().optional(),
});
export type UpdateRoomBody = z.infer<typeof updateRoomBody>;

export const health = z.object({
  ok: z.literal(true),
  store: z.enum(['postgres', 'pglite']),
  jobs: z.enum(['pg-boss', 'inline']),
  realtime: z.boolean(),
  mail: z.enum(['resend', 'outbox', 'off']),
  /** how people sign in on this server (email codes need email set up; Google needs its keys) */
  signIn: z.object({ email: z.boolean(), google: z.boolean() }),
  /** which copy this is: a staging server (ED_STAGING) shows a small Staging badge in the web app */
  stage: z.enum(['production', 'staging', 'development']),
  at: z.number(),
});

/** Readiness: can this server serve a show right now? (`/v1/health` only says the process is up.) 200 when the database
 *  answers and the room engine is running; 503 otherwise, with the same body so a person can see which. */
export const ready = z.object({
  ready: z.boolean(),
  /** postgres answered a trivial query within the time allowed */
  db: z.boolean(),
  /** running · starting (waiting for the previous server to let go of the database, or restoring rooms) */
  engine: z.enum(['running', 'starting']),
  /** rooms with a running engine, and open live sockets */
  rooms: z.number(),
  sockets: z.number(),
  /** process memory in MB: the number to watch (the host kills a process that outgrows its heap) */
  heapMb: z.number(),
  rssMb: z.number(),
  uptimeSec: z.number(),
  at: z.number(),
});
export type Ready = z.infer<typeof ready>;

/* ---------------- the admin area (operators only) ----------------
 * Everything under /v1/admin except the login (and accepting an invite, admin.ts) needs an admin token (Authorization:
 * Bearer), which only the login gives and which no host, seat or viewer capability can stand in for. The views read; the
 * actions (end a room, evict an engine, resend a pass, and those in admin.ts) are each written to the audit list. */
export const adminLoginBody = z.object({ email: z.string().email().max(200), passcode: z.string().min(1).max(200) });
export const adminSession = z.object({ token: z.string(), exp: z.number() });
export const probeResult = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['ok', 'degraded', 'down', 'skipped']),
  /** round trip in ms; null when nothing was sent */
  ms: z.number().nullable(),
  detail: z.string(),
});
export const adminOverview = z.object({
  now: z.number(),
  /** the deploy this process runs (the host's commit), when known */
  release: z.string().nullable(),
  env: z.string(),
  node: z.string(),
  uptimeSec: z.number(),
  process: z.object({
    heapMb: z.number(),
    heapLimitMb: z.number(),
    rssMb: z.number(),
    /** event-loop delay since the last sample, ms: how late timers fire (a busy loop shows here first) */
    loop: z.object({ meanMs: z.number(), p99Ms: z.number(), maxMs: z.number() }),
  }),
  live: z.object({ rooms: z.number(), sockets: z.number(), engine: z.enum(['running', 'starting']) }),
  store: z.enum(['postgres', 'pglite']),
  jobs: z.enum(['pg-boss', 'inline']),
  roomsByState: z.record(z.string(), z.number()),
});
export const adminSample = z.object({
  t: z.number(),
  heapMb: z.number(),
  rssMb: z.number(),
  loopP99Ms: z.number(),
  sockets: z.number(),
  rooms: z.number(),
});
export const adminRoomRow = z.object({
  id: z.string(),
  name: z.string(),
  state: z.string(),
  play: z.string(),
  size: z.number(),
  passes: z.number(),
  seated: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** an engine is running for it on this server */
  running: z.boolean(),
  watch: z.string().nullable(),
  /** the host chose to broadcast it */
  broadcast: z.boolean(),
  /** a Callout bout or solo session (its place and coins are in the Bouts page) */
  bout: z.boolean().optional(),
  /** an admin took it off the public Live lists */
  hidden: z.boolean().optional(),
  /** the host's handle (when they have one) and id */
  host: z.string().nullable(),
  hostId: z.string(),
});
export const adminErrorRow = z.object({
  at: z.number(),
  kind: z.string(),
  message: z.string(),
  where: z.string().nullable(),
});
export const adminAuditRow = z.object({
  at: z.number(),
  actor: z.string(),
  action: z.string(),
  target: z.string(),
  detail: z.record(z.string(), z.unknown()),
});
export type AdminAuditRow = z.infer<typeof adminAuditRow>;
/** One room's passes as the operator sees them: who, where they stand, and whether the pass email went (the address is
 *  masked: the operator needs to know there is one, not read it). */
export const adminPassRow = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  seat: z.string().nullable(),
  contact: z.string().nullable(),
  mail: z.string().nullable(),
  mailWhy: z.string().nullable(),
});
export type AdminPassRow = z.infer<typeof adminPassRow>;
export type AdminOverview = z.infer<typeof adminOverview>;
export type AdminSample = z.infer<typeof adminSample>;
export type AdminRoomRow = z.infer<typeof adminRoomRow>;
export type AdminErrorRow = z.infer<typeof adminErrorRow>;
export type ProbeResultBody = z.infer<typeof probeResult>;

/** A room capability for the live socket (packages/contract/src/live.ts), with when it expires. */
export const liveToken = z.object({ token: z.string(), role: z.enum(['viewer', 'stage', 'seat']), exp: z.number() });

/** The broadcast (LiveKit Egress composing the stage page) as the host sees it. Stream keys are never sent back whole. */
export const broadcast = z.object({
  /** off · starting (asked for; Egress is starting) · live · stopping · failed (see `error`) */
  state: z.enum(['off', 'starting', 'live', 'stopping', 'failed']),
  startedAt: z.number().nullable(),
  outputs: z.object({
    /** the RTMP destinations, each with its key hidden but for the last four characters */
    rtmp: z.array(z.string()),
    hls: z.boolean(),
    mp4: z.boolean(),
  }),
  /** the watch page's stream (HLS), once live */
  hls: z.string().nullable(),
  error: z.string().nullable(),
  at: z.number(),
  /** what the stage page (the one Egress records) last said: loaded · connected · recording · error */
  stage: z
    .object({
      phase: z.enum(['loaded', 'connected', 'recording', 'error']),
      at: z.number(),
      note: z.string().nullable(),
    })
    .nullable()
    .optional(),
  /** what LiveKit says its egress is doing (the server asks, so a missing webhook cannot hide it) */
  egress: z.object({ status: z.string(), at: z.number() }).nullable().optional(),
  /** outputs chosen before the doors open: the broadcast starts by itself when they open */
  armed: z.boolean().optional(),
});
export type Broadcast = z.infer<typeof broadcast>;
/** The end-of-show wrap-up the host sees: the result, round by round, and the broadcast and its recordings. */
export const recap = z.object({
  name: z.string(),
  state: z.string(),
  traders: z.number().int(),
  durationMs: z.number().nullable(),
  champion: z.object({ seat: z.string(), name: z.string(), net: z.number() }).nullable(),
  rounds: z.array(
    z.object({
      heat: z.string(),
      name: z.string(),
      final: z.boolean(),
      rows: z.array(
        z.object({
          rank: z.number().int(),
          seat: z.string(),
          name: z.string(),
          net: z.number(),
          through: z.boolean(),
          openPct: z.number().optional(),
          dq: z.boolean().optional(),
          /** a Paper round is ranked on Edge: the Edge, and whether it counts (28 Nov 2026) */
          edge: z.number().int().nullable().optional(),
          edgeOk: z.boolean().optional(),
        }),
      ),
    }),
  ),
});
export type Recap = z.infer<typeof recap>;
export const broadcastStartBody = z.object({
  /** where to stream: e.g. { url: "rtmp://a.rtmp.youtube.com/live2", key: "xxxx-xxxx" }; at most three */
  rtmp: z
    .array(
      z.object({
        url: z.string().regex(/^rtmps?:\/\/[^\s]+$/, 'an rtmp:// or rtmps:// address'),
        key: z.string().min(1).max(200),
      }),
    )
    .max(3)
    .optional(),
  /** HLS for the watch page (default on) */
  hls: z.boolean().optional(),
  /** an MP4 recording (default on) */
  record: z.boolean().optional(),
  /** only remember these outputs: the broadcast starts by itself when the doors open */
  arm: z.boolean().optional(),
});
export const recording = z.object({
  id: z.string(),
  startedAt: z.number(),
  endedAt: z.number().nullable(),
  durationMs: z.number(),
  size: z.number(),
  /** a download link that works for an hour (null when storage is not set up) */
  url: z.string().nullable(),
});

export const contract = c.router(
  {
    /* ---- people: accounts and profiles (people.ts) ---- */
    ...people,
    /* ---- where people come from: visit counters and the first-touch note (site.ts) ---- */
    ...site,
    /* ---- scoring: ratings, points and boards (scoring.ts) ---- */
    ...scoring,
    /* ---- profiles: public pages, follows, pictures, share cards (profiles.ts) ---- */
    ...profiles,
    /* ---- callouts, notifications, reports (social.ts) ---- */
    ...social,
    /* ---- the admin area's accounts, people and broadcasts (admin.ts) ---- */
    ...admin,
    /* ---- playing every day: solo and the streak (play.ts) ---- */
    ...daily,
    /* ---- prediction markets and the public result (predictions.ts) ---- */
    ...predictions,
    /* ---- prices for everyone: the market list, every chart timeframe, the price socket (prices.ts) ---- */
    ...prices,
    ...marketDesk,
    /* ---- the paper account: everyday practice trading on the server's paper desk (paper.ts) ---- */
    ...paper,
    /* ---- Callout points: Edge, Rating, season points, boards, coins (points.ts) ---- */
    ...points,
    /* ---- Callout bouts: his format on our rooms (bouts.ts) ---- */
    ...bouts,
    /* ---- Callout alerts and saved settings (alerts.ts) ---- */
    ...alerts,
    /* ---- Callout analysts' calls and voice clips (calls.ts) ---- */
    ...calls,
    /* ---- Callout's Zuby: its forecast, record, replies and Live ghost (zuby.ts) ---- */
    ...zuby,
    /* ---- Callout's one profile: what shows under EarnDuel's header (callout-profile.ts) ---- */
    ...calloutProfiles,
    /* ---- coin predictions on rounds and markets (pmarkets.ts; docs/COINS.md section 4) ---- */
    ...pmarkets,
    ...pmchain,
    /* ---- Callout Live chat (showbets.ts; opened 28 Nov 2026) ---- */
    roomChat: showbets.roomChat,
    sendChat: showbets.sendChat,
    /* ---- Callout share links: our own pages for a trade, a call or a session (shares.ts) ---- */
    ...shares,
    health: { method: 'GET', path: '/v1/health', responses: { 200: health } },
    ready: { method: 'GET', path: '/v1/ready', responses: { 200: ready, 503: ready } },

    /* the admin area: login, then the views and actions (503: admin is not configured on this server) */
    adminLogin: {
      method: 'POST',
      path: '/v1/admin/login',
      body: adminLoginBody,
      responses: { 200: adminSession, 400: apiError, 401: apiError, 429: apiError, 503: apiError },
    },
    adminOverview: {
      method: 'GET',
      path: '/v1/admin/overview',
      responses: { 200: adminOverview, 401: apiError, 503: apiError },
    },
    adminProviders: {
      method: 'GET',
      path: '/v1/admin/providers',
      responses: { 200: z.object({ at: z.number(), results: z.array(probeResult) }), 401: apiError, 503: apiError },
    },
    adminMetrics: {
      method: 'GET',
      path: '/v1/admin/metrics',
      responses: {
        200: z.object({
          everyMs: z.number(),
          samples: z.array(adminSample),
          /** whether this server is reading Phoenix with its signed-in session */
          phoenix: z.enum(['signed in', 'anonymous']),
          /** the server wallet behind the USDC questions; null: they are off */
          chain: adminHouseWallet.nullable(),
        }),
        401: apiError,
        503: apiError,
      },
    },
    adminRooms: {
      method: 'GET',
      path: '/v1/admin/rooms',
      query: z.object({
        q: z.string().max(80).optional(),
        state: z.string().max(20).optional(),
        broadcast: z.enum(['on', 'off']).optional(),
        /** "yes": only those hidden from Live; "no": only the others */
        hidden: z.enum(['yes', 'no']).optional(),
      }),
      responses: { 200: z.object({ rooms: z.array(adminRoomRow) }), 401: apiError, 503: apiError },
      summary:
        'The latest rooms (up to 200), by name, id or host, state, whether it is broadcast and whether it is hidden from Live.',
    },
    adminErrors: {
      method: 'GET',
      path: '/v1/admin/errors',
      responses: { 200: z.object({ errors: z.array(adminErrorRow) }), 401: apiError, 503: apiError },
    },
    /* the operator's actions: each is recorded in the audit list with who and when */
    adminAudit: {
      method: 'GET',
      path: '/v1/admin/audit',
      query: z.object({
        actor: z.string().max(200).optional(),
        /** an action, or the start of one ("grant." for every grant) */
        action: z.string().max(60).optional(),
        /** text in the target or the details */
        q: z.string().max(100).optional(),
      }),
      responses: { 200: z.object({ audit: z.array(adminAuditRow) }), 401: apiError, 503: apiError },
    },
    adminRoomDetail: {
      method: 'GET',
      path: '/v1/admin/rooms/:id',
      pathParams: roomParams,
      responses: {
        200: z.object({
          passes: z.array(adminPassRow),
          /** the broadcast's own state and, when it failed, why */
          broadcast: z.object({ state: z.string(), error: z.string().nullable() }).nullable(),
        }),
        401: apiError,
        404: apiError,
        503: apiError,
      },
    },
    adminCallMarket: {
      method: 'POST',
      path: '/v1/admin/calls/:id/market',
      pathParams: z.object({ id: z.string() }),
      body: adminEmergencyBody,
      responses: {
        200: pmMarket,
        400: apiError,
        401: apiError,
        403: apiError,
        404: apiError,
        409: apiError,
        429: apiError,
        502: apiError,
        503: apiError,
      },
      summary: 'Super admins: make a USDC question (and its coin twin) from any open call. A typed reason; audited.',
    },
    adminRoomEnd: {
      method: 'POST',
      path: '/v1/admin/rooms/:id/end',
      pathParams: roomParams,
      body: adminEndBody,
      responses: {
        200: z.object({ state: z.string() }),
        401: apiError,
        403: apiError,
        404: apiError,
        409: apiError,
        503: apiError,
      },
      summary: 'EMERGENCY, super admins only: end a room. A typed reason; audited.',
    },
    adminRoomEvict: {
      method: 'POST',
      path: '/v1/admin/rooms/:id/evict',
      pathParams: roomParams,
      body: adminEmergencyBody,
      responses: {
        200: z.object({ evicted: z.boolean() }),
        401: apiError,
        403: apiError,
        404: apiError,
        503: apiError,
      },
      summary: 'EMERGENCY, super admins only: restart a room’s engine from its saved state. A typed reason; audited.',
    },
    adminPassResend: {
      method: 'POST',
      path: '/v1/admin/rooms/:id/passes/:pass/resend',
      pathParams: passParams,
      body: z.object({}).optional(),
      responses: { 200: z.object({ queued: z.boolean() }), 401: apiError, 404: apiError, 409: apiError, 503: apiError },
    },
    adminResults: {
      method: 'GET',
      path: '/v1/admin/results',
      query: z.object({ room: z.string().max(40).optional() }),
      responses: { 200: z.object({ results: z.array(adminResultRow) }), 401: apiError, 503: apiError },
      summary: 'Scored results: a room’s, or the latest.',
    },
    adminResultVoid: {
      method: 'POST',
      path: '/v1/admin/results/void',
      body: z.object({
        room: z.string().max(40),
        /** one person's result; omitted, every real result in the room */
        user: z.string().max(40).optional(),
        why: z.string().min(3).max(200),
        /** false puts it back */
        void: z.boolean().default(true),
      }),
      responses: { 200: z.object({ changed: z.number().int() }), 401: apiError, 404: apiError, 503: apiError },
      summary:
        'Take a result out of the scoring (or put it back). Everything is rebuilt without it; the action is audited.',
    },

    /* venues and launch keys (public) */
    venues: { method: 'GET', path: '/v1/venues', responses: { 200: z.object({ venues: z.array(venuePublic) }) } },
    jwks: {
      method: 'GET',
      path: '/v1/launch/jwks.json',
      responses: { 200: z.object({ keys: z.array(z.object({}).passthrough()) }) },
    },
    venueEvents: {
      method: 'POST',
      path: '/v1/venues/:venue/events',
      pathParams: venueParams,
      body: z.unknown(),
      responses: { 202: ingestResult, 503: apiError, ...errors },
    },
    /** The popup came back from the venue's /link page with a code (the link page's redirect address): trade it for the player's
     *  anonymous id and make their seat's account. The state is the secret: single use, tied to one pass. */
    venueLinkComplete: {
      method: 'POST',
      path: '/v1/venues/:venue/link',
      pathParams: venueParams,
      body: z.object({ code: z.string().min(1).max(512), state: z.string().min(10).max(200) }),
      responses: { 200: z.object({ status: z.literal('funded') }), 502: apiError, 503: apiError, ...errors },
    },

    /* the host's room */
    createDuel: {
      method: 'POST',
      path: '/v1/duels',
      body: createDuelBody,
      responses: {
        201: z.object({ room: roomId, pass: z.string(), invite: z.string(), watch: z.string() }),
        ...errors,
        /** too many duels open on this server right now (ED_DUELS_OPEN) */
        503: apiError,
      },
      summary:
        'Start a quick duel with no account: a 1-on-1 Paper room the server runs itself. The starter is seated (their pass), the opponent gets the other pass (invite); practice only, never scored.',
    },
    createRoom: {
      method: 'POST',
      path: '/v1/rooms',
      headers: z.object({ 'x-ed-host': z.string().optional() }),
      body: createRoomBody,
      responses: { 201: z.object({ room, hostToken: z.string() }), ...errors },
      summary:
        'Create a room, hosted by the signed-in person (their session cookie; a handle chosen). Local runs with ED_ANON_HOSTS also take an anonymous browser id (x-ed-host).',
    },
    getRoom: {
      method: 'GET',
      path: '/v1/rooms/:id',
      pathParams: roomParams,
      responses: { 200: z.object({ room }), ...errors },
      summary: 'The room: the host (with its token) sees everything; anyone else the viewer snapshot.',
    },
    roomEvents: {
      method: 'GET',
      path: '/v1/rooms/:id/events',
      pathParams: roomParams,
      query: z.object({ after: z.coerce.number().int().min(0).optional() }),
      responses: { 200: z.object({ events: z.array(ledgerEvent) }), ...errors },
    },
    invite: {
      method: 'POST',
      path: '/v1/rooms/:id/invites',
      pathParams: roomParams,
      /** a name (and an email or phone), or an EarnDuel @handle: the pass is then that person's, and reaches them under
       *  their bell (and by email when they take it); their address is never shown to the host */
      body: z.object({
        name: z.string().optional(),
        contact: z.string().optional(),
        handle: z.string().max(21).optional(),
      }),
      responses: { 201: z.object({ pass: pass, link: z.string() }), ...errors },
    },
    checkInvite: {
      method: 'GET',
      path: '/v1/rooms/:id/invites/check',
      pathParams: roomParams,
      query: z.object({ handle: z.string().min(1).max(21) }),
      responses: { 200: inviteCheck, ...errors },
      summary: 'Can this room send a pass to this @handle? The same rules as sending one; nothing is written.',
    },
    admit: {
      method: 'POST',
      path: '/v1/rooms/:id/passes/:pass/admit',
      pathParams: passParams,
      body: empty,
      responses: { 200: z.object({ pass: pass }), ...errors },
    },
    sendBack: {
      method: 'POST',
      path: '/v1/rooms/:id/passes/:pass/sendback',
      pathParams: passParams,
      body: z.object({ why: z.string().optional() }),
      responses: { 200: z.object({ pass: pass }), ...errors },
    },
    revoke: {
      method: 'POST',
      path: '/v1/rooms/:id/passes/:pass/revoke',
      pathParams: passParams,
      body: empty,
      responses: { 200: z.object({ pass: pass }), ...errors },
    },
    admitAll: {
      method: 'POST',
      path: '/v1/rooms/:id/admit-all',
      pathParams: roomParams,
      body: empty,
      responses: { 200: z.object({ admitted: z.array(passId) }), ...errors },
    },
    doors: {
      method: 'POST',
      path: '/v1/rooms/:id/doors',
      pathParams: roomParams,
      body: empty,
      responses: { 200: z.object({ room }), ...errors },
      summary: 'Go live: the doors open.',
    },
    ring: {
      method: 'POST',
      path: '/v1/rooms/:id/ring',
      pathParams: roomParams,
      body: empty,
      responses: { 200: z.object({ room }), ...errors },
      summary:
        'The bell: at the doors a 15 s countdown starts, then the show starts with whoever the host let in; on a break the next heat starts now.',
    },
    closeDoors: {
      method: 'POST',
      path: '/v1/rooms/:id/close-doors',
      pathParams: roomParams,
      body: empty,
      responses: { 200: z.object({ room }), ...errors },
      summary: 'Off air before the bell: the doors close and nothing has started.',
    },
    close: {
      method: 'POST',
      path: '/v1/rooms/:id/close',
      pathParams: roomParams,
      body: z.object({ why: z.string().optional() }).optional(),
      responses: { 200: z.object({ room }), ...errors },
      summary: 'End event (ended after the bell, closed before it).',
    },
    deleteRoom: {
      method: 'DELETE',
      path: '/v1/rooms/:id',
      pathParams: roomParams,
      body: empty,
      responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
      summary:
        'Delete a duel that has not gone on air (still being set up, or at the door). The host only. Passes stop working. A contest that has started stays.',
    },
    realtime: {
      method: 'POST',
      path: '/v1/rooms/:id/realtime',
      pathParams: roomParams,
      body: empty,
      responses: { 200: realtimeGrant, 501: apiError, ...errors },
      summary: 'A LiveKit token for the host or a seated pass, scoped to this room only.',
    },
    venueBoard: {
      method: 'GET',
      path: '/v1/rooms/:id/venue',
      pathParams: roomParams,
      responses: { 200: z.object({ board: board.nullable() }), ...errors },
    },
    venueTrading: {
      method: 'POST',
      path: '/v1/rooms/:id/venue/trading',
      pathParams: roomParams,
      body: z.object({ state: z.string(), reason: z.string().optional() }),
      responses: { 200: z.object({ trading: trading.nullable() }), 502: apiError, 503: apiError, ...errors },
    },
    venueFlatten: {
      method: 'POST',
      path: '/v1/rooms/:id/venue/flatten',
      pathParams: roomParams,
      body: z.object({ seat: z.string().optional() }).optional(),
      responses: { 200: z.object({ result: z.unknown() }), 502: apiError, 503: apiError, ...errors },
    },
    venueAnnounce: {
      method: 'POST',
      path: '/v1/rooms/:id/venue/announce',
      pathParams: roomParams,
      body: z.object({ text: z.string(), kind: z.string().optional() }),
      responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    },

    /* ---- live tokens ---- */
    /** A viewer's capability for the live socket: anyone with the watch link. */
    watchToken: {
      method: 'POST',
      path: '/v1/watch/:id/token',
      pathParams: roomParams,
      body: empty,
      responses: { 200: liveToken, ...errors },
    },
    /** A watch page or Callout's Live feed says it is open (every ~10 s, with an anonymous id of its own): the viewer count. */
    watchPing: {
      method: 'POST',
      path: '/v1/watch/:id/ping',
      pathParams: roomParams,
      body: z.object({ id: z.string().min(8).max(40) }),
      responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    },
    /** A watch page (or Callout's Live feed) says it has left: the viewer count drops at once instead of after the timeout. */
    watchLeave: {
      method: 'POST',
      path: '/v1/watch/:id/leave',
      pathParams: roomParams,
      body: z.object({ id: z.string().min(8).max(40) }),
      responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    },
    /** The stage's capability (the broadcast page Egress renders): the host asks for it. */
    stageToken: {
      method: 'POST',
      path: '/v1/rooms/:id/stage-token',
      pathParams: roomParams,
      body: empty,
      responses: { 200: liveToken, ...errors },
    },
    /** A host who plays (`hostPlays`) trades their own seat, C-01, from the console: a seat capability for that seat only,
     *  so their account, orders and ranking go through exactly the same rules as a guest's. */
    hostSeatToken: {
      method: 'POST',
      path: '/v1/rooms/:id/host-seat-token',
      pathParams: roomParams,
      body: empty,
      responses: { 200: liveToken, ...errors },
    },

    /** A trader's terminal for the host's console: the market they are on, its candles, their open trades with entry,
     *  liquidation, stop and take-profit prices, and their risk. Only the room's host (their token) may ask, and the answer
     *  is never sent to a seat: a trader's chart and account are not shown to another trader (docs/RULES.md rule 2; the
     *  host's console is the exception the founder decided on 8 Oct 2026). `chart` is null until the seat has traded. */
    seatChart: {
      method: 'GET',
      path: '/v1/rooms/:id/seats/:seat/chart',
      pathParams: z.object({ id: roomId, seat: seatCode }),
      responses: { 200: z.object({ chart: terminalFacts.nullable() }), ...errors },
    },

    /* ---- video ---- */
    /** LiveKit's webhooks (participant joined, left, dropped; tracks published and unpublished), signed by LiveKit.
     *  Not for browsers: LiveKit Cloud posts here (set the URL in the LiveKit project's settings). */
    livekitWebhook: {
      method: 'POST',
      path: '/v1/livekit/webhook',
      headers: z.object({ authorization: z.string().optional() }),
      body: z.object({}).passthrough(),
      responses: { 200: z.object({ ok: z.literal(true) }), 501: apiError, ...errors },
    },
    /** The host mutes a seat's microphone or camera. LiveKit lets the host mute, never unmute: the guest unmutes. */
    muteSeat: {
      method: 'POST',
      path: '/v1/rooms/:id/seats/:seat/mute',
      pathParams: z.object({ id: roomId, seat: seatCode }),
      body: z.object({ mic: z.boolean().optional(), camera: z.boolean().optional() }),
      responses: { 200: z.object({ muted: z.array(z.enum(['mic', 'camera'])) }), 501: apiError, ...errors },
    },

    /* ---- the broadcast and recordings ---- */
    /** Start the broadcast: Egress composes the stage page to RTMP, HLS and an MP4. It starts through the job queue. */
    broadcastStart: {
      method: 'POST',
      path: '/v1/rooms/:id/broadcast',
      pathParams: roomParams,
      body: broadcastStartBody,
      responses: { 202: z.object({ broadcast }), 501: apiError, ...errors },
    },
    broadcastStop: {
      method: 'POST',
      path: '/v1/rooms/:id/broadcast/stop',
      pathParams: roomParams,
      body: empty,
      responses: { 202: z.object({ broadcast }), ...errors },
    },
    /** The stage page tells the server how far it got (stage capability): the host sees why a broadcast does not start. */
    broadcastBeacon: {
      method: 'POST',
      path: '/v1/rooms/:id/broadcast/beacon',
      pathParams: roomParams,
      body: z.object({
        phase: z.enum(['loaded', 'connected', 'recording', 'error']),
        note: z.string().max(200).optional(),
      }),
      responses: { 200: z.object({ ok: z.literal(true) }), ...errors },
    },
    /** The wrap-up of the show for the host: result by round, duration, and who won. */
    recap: {
      method: 'GET',
      path: '/v1/rooms/:id/recap',
      pathParams: roomParams,
      responses: { 200: z.object({ recap }), ...errors },
    },
    broadcastGet: {
      method: 'GET',
      path: '/v1/rooms/:id/broadcast',
      pathParams: roomParams,
      responses: { 200: z.object({ broadcast }), ...errors },
    },
    /** The watch page's stream: the HLS address while the broadcast is live (anyone with the watch link). */
    watchStream: {
      method: 'GET',
      path: '/v1/watch/:id/stream',
      pathParams: roomParams,
      /* `hls`: what to play (Cloudflare Stream when it carries the show, else the R2 stream); `fallback`: the R2 stream a
         player switches to if the first does not arrive */
      responses: {
        200: z.object({ live: z.boolean(), hls: z.string().nullable(), fallback: z.string().nullable().optional() }),
        ...errors,
      },
    },
    /** The room's recordings, each with a download link that works for an hour (the host). */
    recordings: {
      method: 'GET',
      path: '/v1/rooms/:id/recordings',
      pathParams: roomParams,
      responses: { 200: z.object({ recordings: z.array(recording) }), ...errors },
    },

    /* the watch link (anyone) */
    watch: {
      method: 'GET',
      path: '/v1/watch/:id',
      pathParams: roomParams,
      responses: {
        200: z.object({
          room: z.object({
            name: z.string(),
            play,
            size: fieldSize,
            drum,
            timing: timing.nullable(),
            hostPlays: z.boolean(),
            mode: roomMode,
            state: roomState,
            doorsAt: z.number().nullable(),
            bellAt: z.number().nullable(),
            endedAt: z.number().nullable(),
            /** the sponsor's name and website (shown under the show), when the room has one */
            sponsor: z.object({ name: z.string(), url: z.string().nullable() }).nullable(),
            /** the host chose to broadcast it: the watch page shows the live stream (otherwise the results only) */
            broadcast: z.boolean(),
            /** a Callout bout: the rules sheet explains Edge, coins and season points */
            bout: z.boolean().optional(),
          }),
          /** once the show is over: who won, and how each round finished (the public board, as it stood at the end) */
          result: z
            .object({
              champion: z.string().nullable(),
              /** stopped before its last bell (by its host, an operator, a halt or a fault): nobody is placed */
              stopped: z.boolean().optional(),
              rounds: z.array(
                z.object({
                  heat: z.string(),
                  keep: z.number().int(),
                  rows: z.array(
                    z.object({
                      rank: z.number().int(),
                      name: z.string(),
                      net: z.number(),
                      out: z.boolean(),
                      /** a Paper round is ranked on Edge (28 Nov 2026) */
                      edge: z.number().int().nullable().optional(),
                      edgeOk: z.boolean().optional(),
                    }),
                  ),
                }),
              ),
            })
            .optional(),
        }),
        ...errors,
      },
    },

    /* the invitee (the pass token is the capability) */
    openInvite: {
      method: 'GET',
      path: '/v1/invites/:token',
      pathParams: tokenParams,
      headers: z.object({ origin: z.string().optional() }),
      query: z.object({ o: z.string().optional() }),
      responses: { 200: inviteView, ...errors },
    },
    inviteCard: {
      method: 'GET',
      path: '/v1/invites/:token/card',
      pathParams: tokenParams,
      responses: { 200: z.object({ svg: z.string() }), ...errors },
      summary: "The invitee's boarding pass (SVG), drawn from the room's facts.",
    },
    inviteAccept: {
      method: 'POST',
      path: '/v1/invites/:token/accept',
      pathParams: tokenParams,
      body: empty,
      responses: { 200: inviteView.required({ seatToken: true }), ...errors },
    },
    inviteJoin: {
      method: 'POST',
      path: '/v1/invites/:token/join',
      pathParams: tokenParams,
      /** `name`: in a quick duel, the opponent says who they are as they take the seat */
      body: z
        .object({ name: z.string().max(40).optional() })
        .passthrough()
        .optional(),
      responses: { 200: inviteView.required({ seatToken: true }), ...errors },
      summary: 'Take the seat the pass reserved.',
    },
    inviteReady: {
      method: 'POST',
      path: '/v1/invites/:token/ready',
      pathParams: tokenParams,
      body: z.object({ camera: z.boolean().optional(), mic: z.boolean().optional() }).optional(),
      responses: { 200: inviteView.required({ seatToken: true }), ...errors },
    },
    inviteLeave: {
      method: 'POST',
      path: '/v1/invites/:token/leave',
      pathParams: tokenParams,
      body: empty,
      responses: { 200: z.object({ room: inviteRoom, pass: invitePass }), ...errors },
    },
    venueLink: {
      method: 'POST',
      path: '/v1/invites/:token/venue/link',
      pathParams: tokenParams,
      headers: z.object({ origin: z.string().optional() }),
      body: empty,
      responses: { 200: z.object({ venue: venueForPass }), 502: apiError, 503: apiError, ...errors },
    },
    /** Where the guest's popup goes to link their account on the venue's own site (OAuth, PKCE). */
    venueLinkStart: {
      method: 'POST',
      path: '/v1/invites/:token/venue/link/start',
      pathParams: tokenParams,
      body: empty,
      responses: { 200: z.object({ url: z.string() }), 502: apiError, 503: apiError, ...errors },
    },
    venueLaunch: {
      method: 'POST',
      path: '/v1/invites/:token/venue/launch',
      pathParams: tokenParams,
      body: empty,
      responses: { 200: z.object({ token: z.string(), exp: z.number() }), ...errors },
    },

    /* ---- a sponsor's logo ---- */
    uploadLogo: {
      method: 'POST',
      path: '/v1/logos',
      body: logoUpload,
      responses: { 200: z.object({ logo: z.string() }), ...errors },
      summary:
        'Keep a sponsor logo (signed in). Checked, fitted inside 600×240 with its transparency kept; the answer is its address, for a room’s sponsor.',
    },
    logo: {
      method: 'GET',
      path: '/v1/logos/:id',
      pathParams: z.object({ id: z.string().regex(/^lg_[0-9a-z]{10,32}$/) }),
      responses: { 200: c.otherResponse({ contentType: 'image/png', body: c.type<Buffer>() }), 404: apiError },
      summary: 'A sponsor logo (immutable).',
    },

    /* ---- the seats' profile pictures, for a camera that is off (the show, the console) ---- */
    seatFaces: {
      method: 'GET',
      path: '/v1/rooms/:id/faces',
      pathParams: roomParams,
      responses: { 200: z.object({ faces: z.record(seatCode, z.string()) }), ...errors },
      summary:
        'The seats whose person has a profile picture kept here, with its address (by room and seat: never whose account it is). Anyone may ask: the show already names the seat.',
    },
    seatFace: {
      method: 'GET',
      path: '/v1/rooms/:id/faces/:seat',
      pathParams: z.object({ id: roomId, seat: seatCode }),
      responses: { 200: c.otherResponse({ contentType: 'image/webp', body: c.type<Buffer>() }), 404: apiError },
      summary: 'A seat’s profile picture (sent with CORS, so the show can draw it).',
    },

    /* ---- routes the screens need ---- */
    updateRoom: {
      method: 'PATCH',
      path: '/v1/rooms/:id',
      pathParams: roomParams,
      body: updateRoomBody,
      responses: { 200: z.object({ room }), ...errors },
      summary: 'Edit the contest before the bell: name, format (Paper or Open Floor), times, when, where, sponsor.',
    },
  },
  { strictStatusCodes: true },
);

export type Contract = typeof contract;
