import type { MetadataRoute } from 'next';

/** Search engines see the landing page and the legal pages; every page of the app itself (passes carry a secret in
 *  their address) stays out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/$', '/terms', '/privacy'],
        disallow: [
          '/home',
          '/trade',
          '/live',
          '/you',
          '/bouts',
          '/console',
          '/new',
          '/me',
          '/leaderboard',
          '/u/',
          '/x/',
          '/s/',
          '/notifications',
          '/play',
          '/predict',
          '/host/',
          '/pass/',
          '/w/',
          '/stage/',
          '/link/',
          '/signin',
          '/welcome',
          '/admin',
          '/dev/',
          '/api/',
        ],
      },
    ],
  };
}
