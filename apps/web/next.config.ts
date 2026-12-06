import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import { csp } from './src/lib/csp';

/* The Callout parity page (`app/(test)/callout-parity/page.parity.tsx`) runs the founder's library on its simulation so
   the parity check can compare it with his prototype. Its file ends in `.parity.tsx`, which is a page extension only
   when CALLOUT_PARITY=1 at build time: in every other build the route does not exist, so neither the page nor the
   simulation it starts is in the bundle. */
const PARITY = process.env.CALLOUT_PARITY === '1';

/* Callout preview (decided 27 Nov 2026): with CALLOUT_PREVIEW=1 in a local .env, a part our server has nothing for right
   now runs the founder's simulation, so every screen can be seen as he designed it (lib/callout/start.ts). Local
   `next dev` only: a production build or start refuses to run with it, so made-up data never reaches real users. */
const PREVIEW = process.env.CALLOUT_PREVIEW === '1';
/* `next build` and `next start` refuse it outright. Other commands that read this file in the build phase (`next typegen`,
   run by the type check) simply leave it off: only the dev server ever turns preview on. */
const SHIPPING = process.argv.some((a) => a === 'build' || a === 'start');
if (PREVIEW && SHIPPING)
  throw new Error('CALLOUT_PREVIEW=1 is for local `next dev` only: remove it before building or deploying.');

/* Staging, for looking only (29 Nov 2026): CALLOUT_PREVIEW_STAGING=1 on Vercel's Preview environment turns the same preview on
   in a deployed staging build, so testers also see the screens as he designed them where our server has nothing yet.
   It is its own switch, never CALLOUT_PREVIEW, and a production deployment refuses it. */
const STAGING_PREVIEW = process.env.CALLOUT_PREVIEW_STAGING === '1';
if (STAGING_PREVIEW && process.env.VERCEL_ENV === 'production')
  throw new Error('CALLOUT_PREVIEW_STAGING=1 is for the Preview environment only: remove it from Production.');

/* Content-Security-Policy (src/lib/csp.ts), worked out once from the build's settings. Report-Only until CSP_ENFORCE=1. */
const policy = csp({
  api: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  video: process.env.CSP_VIDEO_ORIGINS,
  media: process.env.CSP_MEDIA_ORIGINS,
  frames: process.env.CSP_FRAME_ORIGINS,
  privy: process.env.CSP_PRIVY === '1',
  enforce: process.env.CSP_ENFORCE === '1',
  dev: process.env.NODE_ENV === 'development',
});

const config = (phase: string): NextConfig => ({
  env: { CALLOUT_PREVIEW: STAGING_PREVIEW || (PREVIEW && phase === PHASE_DEVELOPMENT_SERVER) ? '1' : '' },
  /* the dev-mode badge sat on the phone tab bar, over Trade */
  devIndicators: false,
  pageExtensions: PARITY ? ['parity.tsx', 'tsx', 'ts', 'jsx', 'js'] : ['tsx', 'ts', 'jsx', 'js'],
  cacheComponents: true,
  partialPrefetching: true,
  // pass links carry a secret in the path: never leak it in a Referer, never let another site frame the console
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), display-capture=(self), geolocation=()',
          },
          { key: policy.key, value: policy.value },
          ...(policy.reportTo ? [{ key: 'Reporting-Endpoints', value: `csp="${policy.reportTo}"` }] : []),
        ],
      },
    ];
  },
  // Callout's addresses (27 Nov 2026, app/(callout)): /home became /trade; the screens retired into Callout open the same
  // place in it. Their pages stay in the code, unreachable, until the switch has been tried out.
  async redirects() {
    return [
      { source: '/home', destination: '/trade', permanent: false },
      { source: '/play', destination: '/you/bouts', permanent: false },
      { source: '/notifications', destination: '/you?sheet=notes', permanent: false },
      { source: '/x/new', destination: '/bouts/new', permanent: false },
      { source: '/x/:callout', destination: '/you/bouts', permanent: false },
      { source: '/analyst/:key', destination: '/u/:key', permanent: false },
    ];
  },
  // the shared contract and tokens are TypeScript/CSS source, compiled here
  transpilePackages: ['@earnduel/contract', '@earnduel/ui', '@earnduel/stage', '@earnduel/solana'],
  turbopack: {
    // ConnectorKit lazily imports the legacy @solana/web3.js, only to hand back a web3.js transaction object when the caller
    // passed one in. This app passes and expects raw bytes, so that path never runs: the import is pointed at a stub that
    // fails loudly, which keeps a large SDK out of a wallet-facing bundle.
    resolveAlias: { '@solana/web3.js': './src/lib/solana/web3js-stub.ts' },
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
});

export default config;
