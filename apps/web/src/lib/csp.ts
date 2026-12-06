// The Content-Security-Policy header: which addresses a page may load from, connect to and frame. Built once at build
// time by next.config.ts from the web app's settings, so every page stays static.
//
// What it guards: scripts only from this site (no outside script can be pulled in), connections only to our server, the
// video and media hosts and Sentry (injected markup cannot send data elsewhere), frames only from the venues, no plugins,
// no <base> rewriting, and no other site may frame ours. Inline scripts are allowed: Next.js writes small inline scripts
// on every page, and the alternative (a nonce per request) would render every page on each request. The escaping in
// the Callout library and React's own escaping are what stop injected markup.
//
// Rollout (decided 25 Nov 2026): the header is sent as Report-Only, so nothing is blocked and every would-be block is
// reported to Sentry. Once production runs clean, CSP_ENFORCE=1 switches it to enforcing.

export interface CspSettings {
  /** our server, `NEXT_PUBLIC_API_URL`: REST, uploads, avatars and logos; its live socket on the same address */
  api: string;
  /** Sentry's browser DSN, `NEXT_PUBLIC_SENTRY_DSN`: errors are sent there, and violation reports with them */
  sentryDsn?: string | undefined;
  /** LiveKit, `CSP_VIDEO_ORIGINS`: the cameras and the producer's stage (wss:// and https://) */
  video?: string | undefined;
  /** the broadcast, `CSP_MEDIA_ORIGINS`: the R2 public address and the Cloudflare Stream customer address (HLS) */
  media?: string | undefined;
  /** the venues' trading screens, `CSP_FRAME_ORIGINS`: NectarFi and the reference venue's public addresses */
  frames?: string | undefined;
  /** `CSP_PRIVY=1`: "Create a wallet" is on (PRIVY_APP_ID on the server): Privy's sign-in frame and services are allowed */
  privy?: boolean;
  /** `CSP_ENFORCE=1`: block instead of only reporting */
  enforce?: boolean;
  /** `next dev` needs eval for its fast refresh */
  dev?: boolean;
}

/** Space- or comma-separated addresses to their origins (scheme, host, port; a `*.` host wildcard is kept). */
export function origins(list: string | undefined): string[] {
  const out: string[] = [];
  for (const raw of (list ?? '').split(/[\s,]+/)) {
    if (!raw) continue;
    const wild = /^([a-z]+:\/\/)\*\.(.+)$/i.exec(raw);
    try {
      if (wild) {
        const u = new URL(`${wild[1]}x.${wild[2]}`);
        out.push(`${u.protocol}//*.${u.host.slice(2)}`);
      } else out.push(new URL(raw).origin);
    } catch {
      throw new Error(`CSP: "${raw}" is not an address (scheme://host[:port])`);
    }
  }
  return [...new Set(out)];
}

/** The live socket shares the server's address: https → wss, http → ws. */
function socketOf(origin: string): string {
  return origin.replace(/^http/, 'ws');
}

/** Sentry's security-report address for a browser DSN (`https://KEY@HOST/PROJECT`), or null when there is none. */
export function sentryReportUrl(dsn: string | undefined): string | null {
  if (!dsn) return null;
  const u = new URL(dsn);
  const project = u.pathname.replace(/^\/+|\/+$/g, '');
  if (!u.username || !project) throw new Error('CSP: NEXT_PUBLIC_SENTRY_DSN is not a Sentry DSN');
  return `${u.protocol}//${u.host}/api/${project}/security/?sentry_key=${u.username}`;
}

/* "Create a wallet" (Privy, lib/solana/privy.tsx): its sign-in and wallet frames and services (docs.privy.io, Content Security
   Policy), and the public Solana address its wallet reads. Added only with `CSP_PRIVY=1`. */
const PRIVY_FRAME = ['https://auth.privy.io', 'https://verify.walletconnect.com', 'https://verify.walletconnect.org'];
const PRIVY_CONNECT = [
  'https://auth.privy.io',
  'https://*.rpc.privy.systems',
  'https://api.mainnet-beta.solana.com',
  'wss://api.mainnet-beta.solana.com',
  'https://explorer-api.walletconnect.com',
  'wss://relay.walletconnect.com',
  'wss://relay.walletconnect.org',
  'wss://www.walletlink.org',
];

export function csp(s: CspSettings): { key: string; value: string; reportTo: string | null } {
  const api = origins(s.api)[0];
  if (!api) throw new Error('CSP: the API address is missing');
  const video = origins(s.video);
  const media = origins(s.media);
  const frames = origins(s.frames);
  const report = sentryReportUrl(s.sentryDsn);
  const sentry = s.sentryDsn ? [new URL(s.sentryDsn).origin] : [];

  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", "'unsafe-inline'", ...(s.dev ? ["'unsafe-eval'"] : [])]],
    /* React style attributes, Tailwind and the Callout stage's inline styles */
    ['style-src', ["'self'", "'unsafe-inline'"]],
    /* data: for wallet icons and the library's inline pictures; blob: for pictures picked on this device */
    ['img-src', ["'self'", 'data:', 'blob:', api, ...media]],
    ['font-src', ["'self'", 'data:']],
    /* blob: for hls.js (media source) and recorded clips */
    ['media-src', ["'self'", 'blob:', 'data:', api, ...media, ...video]],
    ['connect-src', ["'self'", api, socketOf(api), ...video, ...media, ...sentry, ...(s.privy ? PRIVY_CONNECT : [])]],
    ['frame-src', frames.length || s.privy ? [...frames, ...(s.privy ? PRIVY_FRAME : [])] : ["'none'"]],
    /* the steady clock that a hidden tab does not slow (lib/ticker.ts) is a blob: worker */
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'", api]],
    ['frame-ancestors', ["'none'"]],
  ];
  if (report) directives.push(['report-uri', [report]], ['report-to', ['csp']]);

  return {
    key: s.enforce ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only',
    value: directives.map(([k, v]) => `${k} ${[...new Set(v)].join(' ')}`).join('; '),
    reportTo: report,
  };
}
