// A shared card for its public page and preview image (app/t, app/c, app/b; decided 28 Nov 2026). Read from our server
// (GET /v1/shares/:id) and checked with the contract's schema; cached for a few seconds (a call's card follows the call).
import { cacheLife } from 'next/cache';
import { shareView, type ShareCard, type ShareView } from '@earnduel/contract';
import { API_URL } from './api';

export async function loadShare(id: string): Promise<ShareView | null> {
  'use cache';
  cacheLife('seconds');
  try {
    const r = await fetch(`${API_URL}/v1/shares/${encodeURIComponent(id)}`);
    if (!r.ok) return null;
    const S = shareView.safeParse(await r.json());
    return S.success ? S.data : null;
  } catch {
    return null;
  }
}

/** a price as the app writes it: more decimals for small prices */
export const px = (v: number): string =>
  v >= 1000
    ? v.toLocaleString('en-US', { maximumFractionDigits: 2 })
    : v >= 1
      ? v.toLocaleString('en-US', { maximumFractionDigits: 4 })
      : v.toPrecision(4);
export const usd = (v: number): string =>
  (v < 0 ? '-$' : '+$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const pctTxt = (v: number): string => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
export const who = (s: ShareView): string => '@' + s.by.handle;

/** the card's one line, for the page title, the preview and the caption */
export function headline(s: ShareView): string {
  const c: ShareCard = s.card;
  if (c.kind === 'trade')
    return `${who(s)} ${c.closed ? 'closed' : 'is'} ${c.side} ${c.sym}${c.closed ? `: ${pctTxt(c.pct)}` : ` from ${px(c.entry)}`}`;
  if (c.kind === 'call') return `${who(s)}'s ${c.sym} ${c.side} call`;
  return c.solo
    ? `${who(s)}'s solo session: ${c.pnl != null ? usd(c.pnl) : 'done'}`
    : `${who(s)} finished #${c.place ?? '—'} of ${c.of} in ${c.title}`;
}

/** where the card's button goes in the app (sign-in first, then there) */
export function inApp(c: ShareCard): string {
  if (c.kind === 'trade') return `/trade/${encodeURIComponent(c.sym)}`;
  if (c.kind === 'call') return `/trade/${encodeURIComponent(c.sym)}/calls`;
  return '/you/bouts';
}
