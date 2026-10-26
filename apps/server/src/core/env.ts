// The server's settings, checked once at boot. Values come from the environment only (the host's variables in production,
// apps/server/.env locally); nothing secret is ever sent to a browser.
import { z } from 'zod';

const flag = z
  .enum(['0', '1', 'true', 'false'])
  .optional()
  .transform((v) => v === '1' || v === 'true');
/** a whole number above 0 with a default; left blank (a host's dashboard, a copied .env.example) it is the default */
const positiveInt = (d: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.coerce.number().int().positive().default(d),
  );
/** a variable left blank in a host's dashboard counts as unset */
const blankIsUnset = <T extends z.ZodTypeAny>(t: T) =>
  z.preprocess((v) => {
    /* a value pasted into a host's dashboard often arrives with spaces around it or wrapped in quotes: both are removed */
    const c =
      typeof v === 'string'
        ? v
            .trim()
            .replace(/^(["'])([\s\S]*)\1$/, '$2')
            .trim()
        : v;
    return c === '' ? undefined : c;
  }, t.optional());
/** a host only a private network reaches (the egress worker's health page must never be public) */
export function privateHost(url: string): boolean {
  let h: string;
  try {
    h = new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return false;
  }
  if (h === 'localhost' || h === '::1' || h.endsWith('.internal') || h.endsWith('.local') || h.endsWith('.localhost'))
    return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

const optionalUrl = z
  .string()
  .url()
  .optional()
  .or(z.literal('').transform(() => undefined));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    /** Postgres (Neon). Unset: an embedded PGlite database in PGLITE_DIR (local runs only). */
    DATABASE_URL: optionalUrl,
    PGLITE_DIR: z.string().default('.data/pglite'),

    /** Signs room capability tokens (HS256). At least 32 characters. */
    ROOM_SIGNING_SECRET: z.string().min(32).optional(),
    /** Replaced by accounts (any signed-in user hosts); read only to say it is no longer used. */
    HOST_ACCESS_CODE: z.string().optional(),
    /** The web app's origin: CORS, and the base of every pass link. */
    APP_ORIGIN: z.string().url().default('http://localhost:3000'),

    /** Sign-in (modules/users, Better Auth). Signs and encrypts session cookies and sign-in codes: at least 32 characters,
     *  a different value locally and in production. Changing it signs everyone out once. */
    BETTER_AUTH_SECRET: blankIsUnset(z.string().min(32)),
    /** This server's public address as the browser and Google see it (https://api.earnduel.com): Google's return address is
     *  <ED_AUTH_URL>/v1/auth/callback/google. Default: http://localhost:<PORT>. */
    ED_AUTH_URL: optionalUrl,
    /** The domain the session cookie is shared on (earnduel.com, so www. and api. both have it). Unset: the cookie belongs
     *  to the server's own host only (local runs, where localhost:3000 and localhost:4000 already share it). */
    ED_COOKIE_DOMAIN: blankIsUnset(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)),
    /** Google sign-in: both or neither. Unset: the Google button says it is not available. */
    GOOGLE_CLIENT_ID: blankIsUnset(z.string()),
    GOOGLE_CLIENT_SECRET: blankIsUnset(z.string()),
    /** sign-in codes one address may ask for in an hour (each email address is also limited on its own) */
    ED_SIGNIN_PER_HOUR: positiveInt(30),
    /** Off production only: create rooms without signing in, as an anonymous browser (the simulation, older tests).
     *  Default: on in tests, off otherwise. */
    ED_ANON_HOSTS: z.enum(['0', '1', 'true', 'false']).optional(),

    RESEND_API_KEY: z.string().optional(),
    ED_MAIL_FROM: z.string().optional(),
    /** Keep pass emails in memory (GET /dev/outbox) instead of sending them. Default: on in development, off otherwise. */
    ED_MAIL_OUTBOX: z.enum(['0', '1', 'true', 'false']).optional(),

    LIVEKIT_URL: optionalUrl,
    LIVEKIT_API_KEY: z.string().optional(),
    LIVEKIT_API_SECRET: z.string().optional(),

    /** EarnDuel's Ed25519 signing keys, one per purpose (lib/launch.ts): launch tokens, the OAuth client assertion, and the
     *  RFC 9421 signatures on control calls. Each is a private JWK (or a JWK Set: the first signs, all are published); each
     *  key id must start with its purpose (launch-, assert-, control-). Required in production. */
    ED_LAUNCH_KEY: z.string().optional(),
    ED_ASSERT_KEY: z.string().optional(),
    ED_CONTROL_KEY: z.string().optional(),
    ED_LAUNCH_KID: z.string().optional(),
    ED_ASSERT_KID: z.string().optional(),
    ED_CONTROL_KID: z.string().optional(),
    /** off production only: the seed the three keys are derived from when they are not set (unset: a new seed each start) */
    ED_DEV_KEY_SEED: z.string().optional(),
    /** replaced by ED_LAUNCH_KEY, ED_ASSERT_KEY and ED_CONTROL_KEY; read only to say so */
    EARNDUEL_SIGNING_KEYS: z.string().optional(),

    /** Prediction markets on Panta (real USDC on Solana mainnet). Off unless ED_PREDICTIONS is 1. Panta's key is a secret
     *  and lives in the environment only. */
    ED_PREDICTIONS: flag,
    PANTA_API_KEY: blankIsUnset(z.string().min(8)),
    PANTA_BASE_URL: blankIsUnset(z.string().url()),
    /** the Solana mainnet RPC the server reaches for the browser's wallet (it never reaches the browser), and a second one */
    SOLANA_RPC_URL: blankIsUnset(z.string().url()),
    SOLANA_RPC_URL_FALLBACK: blankIsUnset(z.string().url()),
    /** countries (ISO codes, comma separated) where prediction markets are off, read from the edge's country header */
    ED_PREDICT_BLOCKED_REGIONS: blankIsUnset(z.string()),
    /** the request header the edge puts the visitor's country in (Cloudflare: cf-ipcountry; Vercel: x-vercel-ip-country) */
    ED_COUNTRY_HEADER: blankIsUnset(z.string()),
    /** signs each show's public result: an Ed25519 private JWK whose key id starts with result- (pnpm keys:gen). Without
     *  it a result is published unsigned. */
    ED_RESULT_KEY: z.string().optional(),
    ED_RESULT_KID: z.string().optional(),

    VENUE_REFERENCE_URL: optionalUrl,
    VENUE_REFERENCE_PUBLIC_URL: optionalUrl,
    VENUE_REFERENCE_SECRET: z.string().optional(),
    VENUE_NECTARFI_URL: optionalUrl,
    VENUE_NECTARFI_PUBLIC_URL: optionalUrl,
    VENUE_NECTARFI_WIDGET_PATH: z.string().default('/earnduel'),
    VENUE_NECTARFI_SECRET: z.string().optional(),
    /** NectarFi's arena (VCP 1.0, RFC 9421 signing, OAuth linking): the id they gave us as a partner, where their key set is,
     *  where their /link page is, the exact address they send a player back to, and the markets a contest may trade */
    VENUE_NECTARFI_CLIENT_ID: z.string().optional(),
    VENUE_NECTARFI_JWKS_URL: optionalUrl,
    VENUE_NECTARFI_AUTHORIZE_URL: optionalUrl,
    VENUE_NECTARFI_REDIRECT_URI: optionalUrl,
    VENUE_NECTARFI_MARKETS: z.string().optional(),
    /** An HTTP(S) forward proxy that every call to NectarFi goes through (control calls, event pulls, the OAuth token
     *  exchange, its key set). NectarFi allowlists one dedicated static address for our server; a small proxy on a server
     *  with a fixed address of its own is the cheap way to have one (docs/DEPLOY.md: "A static address for NectarFi").
     *  e.g. http://user:password@203.0.113.7:3128 . Unset: calls go out directly. */
    VENUE_NECTARFI_PROXY_URL: optionalUrl,
    /** what a NectarFi contest trades with. Its frame (launch tokens, the widget) is for paper contests only: NectarFi refuses a
     *  partner launch for a real-money competition, so `real` takes NectarFi off the list of venues hosts can pick. */
    VENUE_NECTARFI_FUNDS: z.enum(['paper', 'real']).default('paper'),
    /** This server's own public address (https://earnduel-server.onrender.com): a venue's signed events are checked against
     *  the address they were signed for, built from this and never from a Host header */
    ED_PUBLIC_API_URL: optionalUrl,
    /** Production refuses unsigned venue events unless this is set. */
    ED_ALLOW_UNSIGNED_VENUES: flag,

    /** The admin area (/admin on the web app): one operator, a dedicated email and a passcode. The passcode is never stored:
     *  ADMIN_PASSCODE_HASH is a scrypt hash made with `pnpm --filter @earnduel/server admin:hash`. All three or none. */
    ADMIN_EMAIL: blankIsUnset(z.string().email()),
    ADMIN_PASSCODE_HASH: blankIsUnset(
      z.string().refine(
        (v) => /^scrypt[$:]/.test(v),
        /* the first characters of a hash are not secret: showing them says what the host actually stored (a variable editor that
           expands `$8` turns `scrypt$32768$8…` into something else) */
        (v) => ({
          message: `must be the line \`pnpm admin:hash\` printed (it starts with "scrypt:"); this one starts with "${v.slice(0, 8)}"`,
        }),
      ),
    ),
    /** signs admin tokens (HS256), at least 32 characters; a different secret from the room tokens' on purpose */
    ADMIN_SIGNING_SECRET: blankIsUnset(z.string().min(32)),

    ED_ROOMS_PER_HOUR: positiveInt(20),
    /** quick duels (no account) one address may start in an hour, and how many may be open at once on this server */
    ED_DUELS_PER_HOUR: positiveInt(6),
    ED_DUELS_OPEN: positiveInt(200),
    ED_PASSES_PER_HOUR: positiveInt(150),
    /** viewer tokens one address may ask for in an hour (a whole venue can sit behind one address) */
    ED_WATCH_PER_HOUR: positiveInt(3000),
    /** viewer sockets one room takes, and sockets one address may hold open */
    ED_MAX_VIEWERS: positiveInt(5000),
    ED_MAX_SOCKETS_PER_IP: positiveInt(300),
    /** live sockets the whole process holds; past it a new one is told to come back (each socket costs heap) */
    ED_MAX_SOCKETS: positiveInt(10_000),
    ED_NO_LIMITS: flag,
    /** the bell's on-air countdown before round one, in seconds (V7: 15). Default 15, and 0 in tests (they ring now). */
    ED_BELL_COUNTDOWN_SEC: z.coerce.number().int().min(0).max(120).optional(),
    /** minutes the lobby after a show stays open (everyone talks until the host ends it); 0: no lobby, the call ends with the show */
    ED_LOBBY_MIN: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.coerce.number().int().min(0).max(240).default(30),
    ),
    /** How long a video connection may be gone before it counts as "left" or "dropped", in ms: a page change, a reload or a
     *  blip that comes back inside it is not news. Default 5000, and 0 in tests (they expect the change at once). */
    ED_VIDEO_GRACE_MS: z.coerce.number().int().min(0).max(60_000).optional(),
    /** How many proxies sit in front of the server (Render: 1). The caller's address is read past exactly that many hops. */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),

    SENTRY_DSN: optionalUrl,

    /** Paper's prices. phoenix: Phoenix's live book (rehearsal prices only before the bell, while Phoenix can't be
     *  reached) · hyperliquid: Hyperliquid's live book, same rule · rehearsal: rehearsal prices throughout (local runs, demos, the simulation). Default: phoenix, except
     *  in tests (rehearsal). */
    /** How long a Paper market may go without a book update before trading on it pauses, in ms (default 15000). A quiet market
     *  on a slow venue can go longer than that between updates (Phoenix was seen going 17 s): raise it, knowing a fill then
     *  reads a book up to that old. The independent price check still pauses a market whose book has drifted. */
    ED_PAPER_STALE_MS: z.coerce.number().int().min(5000).max(300000).optional(),
    ED_PAPER_FEED: z.enum(['phoenix', 'hyperliquid', 'rehearsal']).optional(),
    /** Jupiter's price API key for the independent price check (keyless works at a low rate). */
    JUPITER_API_KEY: z.string().optional(),

    /** Cloudflare R2: where Egress writes the HLS stream and the MP4 recordings. */
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY: z.string().optional(),
    R2_SECRET: z.string().optional(),
    R2_BUCKET: z.string().optional(),
    /** an S3-compatible endpoint instead of R2's (a local MinIO for the room test: infra/media/local). This server signs
     *  download links and checks for files with it. */
    R2_ENDPOINT: optionalUrl,
    /** where Egress reaches the bucket when that is another address (a container: http://host.docker.internal:9000); blank =
     *  R2_ENDPOINT */
    R2_EGRESS_ENDPOINT: optionalUrl,
    /** the bucket's public address (custom domain or r2.dev): the watch page plays the HLS from here */
    R2_PUBLIC_URL: optionalUrl,
    /** when the broadcast and recording start by themselves: `doors` (the pre-show is on air, and the egress minutes run
     *  from the doors to the end) or `bell` (the countdown and the rounds only: fewer billable minutes, no pre-show on air).
     *  A host can always start or stop it by hand. */
    /** Cloudflare Stream carries the broadcast to viewers (see modules/video/cloudflare-stream.ts): an API token with the
     *  Stream:Edit permission, the account id (default: R2_ACCOUNT_ID) and the account's customer code. Unset: viewers watch
     *  the HLS from the R2 bucket. CF_STREAM_LOW_LATENCY=0 turns low-latency HLS (and the stored recording it needs) off. */
    CF_STREAM_API_TOKEN: z.string().optional(),
    CF_STREAM_ACCOUNT_ID: z.string().optional(),
    CF_STREAM_CUSTOMER_CODE: z.string().optional(),
    CF_STREAM_LOW_LATENCY: z
      .enum(['0', '1', 'true', 'false'])
      .optional()
      .transform((v) => v === undefined || v === '1' || v === 'true'),
    /** delete a show's Cloudflare Stream live input when its broadcast stops (off by default: see cloudflare-stream.ts) */
    CF_STREAM_DELETE_INPUT: flag,
    /** how the broadcast is encoded (modules/video/encoding.ts; blank = its default: 1080p30, 6000 kbps, a keyframe every 2 s,
     *  2 s HLS segments in the bucket) */
    ED_EGRESS_WIDTH: blankIsUnset(z.coerce.number().int().min(320).max(3840)),
    ED_EGRESS_HEIGHT: blankIsUnset(z.coerce.number().int().min(180).max(2160)),
    ED_EGRESS_FPS: blankIsUnset(z.coerce.number().int().min(10).max(60)),
    ED_EGRESS_VIDEO_KBPS: blankIsUnset(z.coerce.number().int().min(500).max(20000)),
    ED_EGRESS_AUDIO_KBPS: blankIsUnset(z.coerce.number().int().min(32).max(320)),
    ED_EGRESS_KEYFRAME_SEC: blankIsUnset(z.coerce.number().min(0.5).max(10)),
    ED_HLS_SEGMENT_SEC: blankIsUnset(z.coerce.number().min(1).max(10)),
    /** the self-hosted egress worker's health address, shown by `pnpm probe` and /admin. Its answer lists every running job
     *  with its storage keys and stream keys, so it must stay on a private network (localhost, 10.x, 172.16-31.x, 192.168.x,
     *  or a *.internal / *.local name): production refuses a public address. */
    ED_EGRESS_HEALTH_URL: optionalUrl,
    /** viewers report how far behind live they are, and the server writes the summary (p50/p95 per room and source) to the
     *  log every minute */
    ED_PLAYBACK_TELEMETRY: flag,
    /** the share of viewers that report (0 to 1), so a big audience does not send a request every 10 s each: default 1
     *  locally, 0.1 in production */
    ED_PLAYBACK_SAMPLE: blankIsUnset(z.coerce.number().min(0).max(1)),
    /** the broadcast page paints the glass-to-glass clock strip (for latency tests; never on in production) */
    ED_STAGE_BENCH: flag,
    ED_BROADCAST_START: z.enum(['doors', 'bell']).default('doors'),
    /** how long the broadcast runs after the show ends, so the result and the champion air (seconds) */
    ED_BROADCAST_TAIL_SEC: z.coerce.number().int().min(0).max(600).default(30),
    /** wait before the first new try when a broadcast fails to start after the recorder took it (then 4 times as long) */
    ED_BROADCAST_START_RETRY_SEC: z.coerce.number().min(0).max(120).default(5),
    /** solo sessions a person may start in a UTC day (10 minutes each, on the live market) */
    ED_SOLO_PER_DAY: positiveInt(2),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV !== 'production') return;
    for (const k of ['DATABASE_URL', 'ROOM_SIGNING_SECRET', 'BETTER_AUTH_SECRET', 'ED_AUTH_URL'] as const)
      if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: `${k} is required in production` });
    if (e.ED_AUTH_URL && !e.ED_AUTH_URL.startsWith('https://'))
      ctx.addIssue({ code: 'custom', path: ['ED_AUTH_URL'], message: 'ED_AUTH_URL must be https in production' });
    if (e.ED_ANON_HOSTS === '1' || e.ED_ANON_HOSTS === 'true')
      ctx.addIssue({ code: 'custom', path: ['ED_ANON_HOSTS'], message: 'ED_ANON_HOSTS is for local runs only' });
    /* one key per purpose, stable across restarts: a key made at start-up would change on every restart and every token,
       assertion and signed call a venue checks against our JWKS would stop verifying */
    for (const k of ['ED_LAUNCH_KEY', 'ED_ASSERT_KEY', 'ED_CONTROL_KEY'] as const)
      if (!e[k])
        ctx.addIssue({
          code: 'custom',
          path: [k],
          message:
            `${k} is required in production (an Ed25519 private JWK; one key per purpose: launch, assert, control)` +
            (e.EARNDUEL_SIGNING_KEYS ? '. EARNDUEL_SIGNING_KEYS is no longer read: see docs/DEPLOY.md' : ''),
        });
    if (e.ED_PREDICTIONS)
      for (const k of ['PANTA_API_KEY', 'ED_RESULT_KEY', 'SOLANA_RPC_URL'] as const)
        if (!e[k])
          ctx.addIssue({
            code: 'custom',
            path: [k],
            message: `${k} is required in production when ED_PREDICTIONS is on`,
          });
    if (e.ED_DEV_KEY_SEED)
      ctx.addIssue({ code: 'custom', path: ['ED_DEV_KEY_SEED'], message: 'ED_DEV_KEY_SEED is for local runs only' });
    if (e.VENUE_NECTARFI_URL && !e.ED_PUBLIC_API_URL)
      ctx.addIssue({
        code: 'custom',
        path: ['ED_PUBLIC_API_URL'],
        message: 'ED_PUBLIC_API_URL is required in production when NectarFi is configured (its signed events)',
      });
    const admin = [e.ADMIN_EMAIL, e.ADMIN_PASSCODE_HASH, e.ADMIN_SIGNING_SECRET].filter(Boolean).length;
    if (admin && admin < 3)
      ctx.addIssue({
        code: 'custom',
        path: ['ADMIN_EMAIL'],
        message: 'ADMIN_EMAIL, ADMIN_PASSCODE_HASH and ADMIN_SIGNING_SECRET must be set together (or none of them)',
      });
    if (!e.APP_ORIGIN.startsWith('https://'))
      ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'APP_ORIGIN must be https in production' });
    /* the media test's settings must not reach a deploy */
    if (e.ED_STAGE_BENCH)
      ctx.addIssue({
        code: 'custom',
        path: ['ED_STAGE_BENCH'],
        message: 'ED_STAGE_BENCH paints a test strip on the broadcast: never in production',
      });
    for (const k of ['R2_ENDPOINT', 'R2_EGRESS_ENDPOINT'] as const)
      if (e[k] && !e[k].startsWith('https://'))
        ctx.addIssue({ code: 'custom', path: [k], message: `${k} must be https in production` });
    if (e.ED_EGRESS_HEALTH_URL && !privateHost(e.ED_EGRESS_HEALTH_URL))
      ctx.addIssue({
        code: 'custom',
        path: ['ED_EGRESS_HEALTH_URL'],
        message:
          'ED_EGRESS_HEALTH_URL must be a private address: the egress health page lists its jobs with their storage and stream keys',
      });
  })
  .superRefine((e, ctx) => {
    if (!!e.GOOGLE_CLIENT_ID !== !!e.GOOGLE_CLIENT_SECRET)
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together (or neither)',
      });
  });

export type Env = Omit<
  z.infer<typeof schema>,
  'ED_MAIL_OUTBOX' | 'ED_BELL_COUNTDOWN_SEC' | 'ED_VIDEO_GRACE_MS' | 'ED_ANON_HOSTS'
> & {
  ROOM_SIGNING_SECRET: string;
  BETTER_AUTH_SECRET: string;
  ED_AUTH_URL: string;
  ED_MAIL_OUTBOX: boolean;
  ED_BELL_COUNTDOWN_SEC: number;
  ED_VIDEO_GRACE_MS: number;
  ED_ANON_HOSTS: boolean;
};

const DEV_SECRET = 'dev-only-room-signing-secret-never-for-deploys-0001';
const DEV_AUTH_SECRET = 'dev-only-sign-in-secret-never-for-deploys-000001';

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error('The server settings are not valid:\n' + lines);
  }
  const e = parsed.data;
  return {
    ...e,
    ROOM_SIGNING_SECRET: e.ROOM_SIGNING_SECRET ?? DEV_SECRET,
    BETTER_AUTH_SECRET: e.BETTER_AUTH_SECRET ?? DEV_AUTH_SECRET,
    ED_AUTH_URL: (e.ED_AUTH_URL ?? `http://localhost:${e.PORT}`).replace(/\/$/, ''),
    ED_ANON_HOSTS: e.ED_ANON_HOSTS ? e.ED_ANON_HOSTS === '1' || e.ED_ANON_HOSTS === 'true' : e.NODE_ENV === 'test',
    ED_BELL_COUNTDOWN_SEC: e.ED_BELL_COUNTDOWN_SEC ?? (e.NODE_ENV === 'test' ? 0 : 15),
    ED_VIDEO_GRACE_MS: e.ED_VIDEO_GRACE_MS ?? (e.NODE_ENV === 'test' ? 0 : 5_000),
    ED_MAIL_OUTBOX: e.ED_MAIL_OUTBOX
      ? e.ED_MAIL_OUTBOX === '1' || e.ED_MAIL_OUTBOX === 'true'
      : e.NODE_ENV === 'development',
  };
}
