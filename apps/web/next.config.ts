import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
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
        ],
      },
      /* the development stand-in for a venue's page is framed by our own harness (it answers 404 in production) */
      { source: '/dev/vcp-widget', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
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
};

export default nextConfig;
