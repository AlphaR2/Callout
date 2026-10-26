// Where a visitor came from, worked out in the browser and kept in the browser: the tag in the link they arrived by (?src=, utm_source,
// or the site that sent them) and, from someone's share link, who sent them (?ref=<handle>). The first one is remembered for 30 days
// and, once they sign in, told to the server a single time. Visits to the public pages are counted as a page kind and a source tag:
// never an address (a pass link carries a secret), never anything that identifies the visitor. Pure functions here; the glue that
// touches the page and the network is in components/site/attribution.tsx.
import type { PageKind } from '@earnduel/contract';

/** pages that are never counted: the admin area, passes, the host's console, the stage, the API */
const SKIP = /^\/(admin|pass|host|stage|api|link|_next)(\/|$)/;
const KINDS: Array<[RegExp, PageKind]> = [
  [/^\/$/, 'home'],
  [/^\/leaderboard\/?$/, 'leaderboard'],
  [/^\/u\/[^/]+\/?$/, 'profile'],
  [/^\/w\/[^/]+\/?$/, 'watch'],
  [/^\/x\/[^/]+\/?$/, 'callout'],
  [/^\/r\/[^/]+\/?$/, 'recap'],
  [/^\/s\/[^/]+\/?$/, 'show'],
  [/^\/signin\/?$/, 'signin'],
  [/^\/welcome\/?$/, 'welcome'],
  [/^\/(terms|privacy)\/?$/, 'legal'],
  [/^\/predict(\/|$)/, 'predict'],
  [/^\/play(\/|$)/, 'play'],
  [/^\/(home|me|new|notifications)(\/|$)/, 'dashboard'],
];

/** the kind of page a path is, or null when it must not be counted */
export function pageKind(pathname: string): PageKind | null {
  if (SKIP.test(pathname)) return null;
  for (const [re, kind] of KINDS) if (re.test(pathname)) return kind;
  return 'other';
}

/** a clean source tag, or null: lower-case letters, digits, dot, dash, underscore, at most 40 */
export const cleanTag = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim().toLowerCase();
  return /^[a-z0-9._-]{1,40}$/.test(t) ? t : null;
};
const cleanHandle = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim().toLowerCase().replace(/^@/, '');
  return /^[a-z0-9_]{1,20}$/.test(t) ? t : null;
};

/** well-known sites, by the name a marketer would use */
const SITES: Array<[RegExp, string]> = [
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'],
  [/(^|\.)(facebook\.com|fb\.com|l\.facebook\.com|m\.facebook\.com)$/, 'facebook'],
  [/(^|\.)(instagram\.com|l\.instagram\.com)$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(tiktok\.com)$/, 'tiktok'],
  [/(^|\.)(reddit\.com)$/, 'reddit'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(discord\.com|discord\.gg)$/, 'discord'],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$/, 'telegram'],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/, 'search'],
];

/** the tag in the link, else the site that sent them, else "direct"; and the referrer's handle from ?ref= */
export function sourceFrom(search: string, referrer: string, ownHost: string): { src: string; ref: string | null } {
  const q = new URLSearchParams(search);
  const ref = cleanHandle(q.get('ref'));
  const tagged = cleanTag(q.get('src')) ?? cleanTag(q.get('utm_source'));
  if (tagged) return { src: tagged, ref };
  let host = '';
  try {
    host = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : '';
  } catch {
    host = '';
  }
  if (!host || host === ownHost.replace(/^www\./, '')) return { src: ref ? 'referral' : 'direct', ref };
  const known = SITES.find(([re]) => re.test(host));
  return { src: known ? known[1] : (cleanTag(host) ?? 'other'), ref };
}

export interface Stored {
  src: string;
  ref: string | null;
  /** when this was first seen (ms) */
  at: number;
  /** already told to the server */
  sent: boolean;
}
export const KEEP_MS = 30 * 86_400_000;

/** the first touch wins for 30 days; "direct" (no information) gives way to a real source, and a ref link fills in a missing ref */
export function firstTouch(stored: Stored | null, found: { src: string; ref: string | null }, now: number): Stored {
  if (!stored || now - stored.at > KEEP_MS) return { ...found, at: now, sent: false };
  const better = stored.src === 'direct' && found.src !== 'direct';
  const ref = stored.ref ?? found.ref;
  if (!better && ref === stored.ref) return stored;
  return { ...stored, src: better ? found.src : stored.src, ref, sent: stored.sent && !better && ref === stored.ref };
}

/** a share link with the sharer's handle on it, so the people who arrive by it can be counted as theirs */
export function withRef(url: string, handle: string | null | undefined): string {
  const h = cleanHandle(handle);
  if (!h) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has('ref')) u.searchParams.set('ref', h);
    return u.toString();
  } catch {
    return url;
  }
}
