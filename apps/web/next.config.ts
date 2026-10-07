import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // the shared contract and tokens are TypeScript/CSS source, compiled here
  transpilePackages: ['@earnduel/contract', '@earnduel/ui', '@earnduel/stage'],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
