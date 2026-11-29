/**
 * Sharing: one sheet for every share in the app. The card shows what goes out; the row sends it.
 * X, Telegram and WhatsApp open their own share pages in a new tab with the text and link filled in.
 * Copy link puts the text and link on the clipboard; More opens the phone's own share sheet where the browser has one.
 * (Prototype: "share (only your own trades)" and "sharing" in ui2.js: `openShare`, `shareTo`, `shareCall`.)
 * The sheet itself is `shared/ShareSheet`; it reads `SHARE` and re-renders on the `share` event.
 */
import type { Position } from '../types/core';
import type { ShareContent, ShareDest, Shareable } from '../types/ticket';
import { emit } from './bus';
import { initials, statusTxt } from './calls';
import { agoTxt, short } from './format';
import { pnl } from './positions';
import { openSheet, toast } from './ui';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/** What the share sheet is showing, or null before anything was shared. Set by `shareTo`. */
export let SHARE: ShareContent | null = null;
/** How many times `shareTo` has run. The sheet uses it as a key, so every share starts with its own caption. */
export let SHARE_N = 0;

/**
 * Open the share sheet for `o`: a title, an optional preview card, a caption you can edit and a link.
 * Emits `share`, then opens the sheet `shShare`.
 */
export function shareTo(o: ShareContent): void {
  SHARE = o;
  SHARE_N++;
  emit('share');
  openSheet('shShare');
}

const enc = encodeURIComponent;
/** The full web address of a share link: `callout.app/c/btc-1` → `https://callout.app/c/btc-1`. */
export const shareUrl = (link: string): string => (SEAMS.share ? SEAMS.share.url(link) : 'https://' + link); /* with our server: our own address (seams.ts) */
/** What "Copy link" and WhatsApp send: the caption, a line break, the address. */
export const shareFull = (text: string, link: string): string => `${text}\n${shareUrl(link)}`;
/** The X (Twitter) post page with the caption and the address filled in. Both are URL-encoded. */
export const shareLinkX = (text: string, link: string): string => `https://x.com/intent/post?text=${enc(text)}&url=${enc(shareUrl(link))}`;
/** The Telegram share page with the address and the caption filled in. Both are URL-encoded. */
export const shareLinkTelegram = (text: string, link: string): string => `https://t.me/share/url?url=${enc(shareUrl(link))}&text=${enc(text)}`;
/** The WhatsApp send page with caption and address as one URL-encoded message. */
export const shareLinkWhatsApp = (text: string, link: string): string => `https://wa.me/?text=${enc(shareFull(text, link))}`;

/** The three destinations that open their own share page, in the order they are shown. */
export const SHARE_DESTS: { k: ShareDest; label: string; href: (text: string, link: string) => string }[] = [
  { k: 'x', label: 'X', href: shareLinkX },
  { k: 'tg', label: 'Telegram', href: shareLinkTelegram },
  { k: 'wa', label: 'WhatsApp', href: shareLinkWhatsApp },
];

/** True when the browser has its own share sheet (`navigator.share`), so the "More" button is offered. */
export const canShareNative = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/**
 * "Copy link": put caption and address on the clipboard and say so. Resolves false when the browser blocks
 * copying; the sheet then puts the full text in the box and selects it, and a toast explains.
 */
export async function shareCopy(text: string, link: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(shareFull(text, link));
    toast('Link copied');
    return true;
  } catch (e) {
    toast('Copying is blocked here. The text is selected for you.');
    return false;
  }
}

/** "More": hand title, caption and address to the device's own share sheet. A cancelled share is not an error. */
export async function shareNative(o: Pick<ShareContent, 'title' | 'link'>, text: string): Promise<void> {
  try { await navigator.share({ title: o.title, text, url: shareUrl(o.link) }); } catch (e) { /* cancelled, or not allowed */ }
}

/**
 * Share one of your own open trades: a card with the side, the open result and the levels (as they are right now),
 * and a caption such as "I'm long BTC from 98,420, up 0.39% so far. Come trade it with me."
 */
export function openShare(p: Position): void {
  const { v, pct } = pnl(p), link = `callout.app/t/${p.pair.s.toLowerCase()}-${p.id.toString(36)}${(p.t % 1e4).toString(36)}`;
  /* with our server: the server makes the link to our own page (seams.ts), then the sheet opens with it */
  const open = (link: string) => shareTo({
    title: 'Share your trade', sub: 'Only your own trades can be shared', link,
    card: { kind: 'trade', side: p.side, sym: p.pair.s, v, pct, usd: p.usd, ago: agoTxt(Date.now() - p.t), entry: p.entry, px: p.pair.price, tp: p.tp, sl: p.sl },
    text: `I'm ${p.side} ${p.pair.s} from ${short(p.entry)}, ${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(2)}% so far. Come trade it with me.`,
  });
  if (SEAMS.share) SEAMS.share.make('trade', p, open); else open(link);
}

/** The title of a shared item: its own, or its first eight words (trailing punctuation dropped) and an ellipsis. */
export const shareTitle = (x: Pick<Shareable, 'title' | 'words'>): string => x.title || x.words.slice(0, 8).join(' ').replace(/[,.—-]+$/, '') + '…';

/** The caption `shareCall` writes: side, market and levels for a trade idea, otherwise title and name. */
export function shareCallText(x: Shareable): string {
  const pair = x.pair ? x.pair.s : '', side = x.side;
  return side
    ? `${x.A.name} is ${side} ${pair}${x.entry ? ` from ${short(x.entry)}` : ''}${x.tp ? `, take ${short(x.tp)}` : ''}${x.sl ? `, stop ${short(x.sl)}` : ''}. Hear the call on Callout.`
    : `${shareTitle(x)} · ${x.A.name} on Callout.`;
}

/** The link `shareCall` writes: `callout.app/c/<symbol>-<id and posting time in base 36>`. */
export function shareCallLink(x: Shareable): string {
  const id = (typeof x.id === 'number' ? x.id.toString(36) : String(x.id || 0)) + ((x.t0 || 0) % 1e5).toString(36);
  return `callout.app/c/${(x.pair ? x.pair.s : '').toLowerCase()}-${id}`;
}

/** Share a call (or a reel item shaped like one): a card with who, what and where from, and a caption with the levels. */
export function shareCall(x: Shareable): void {
  const pair = x.pair ? x.pair.s : '', side = x.side || null;
  /* with our server: the server makes the link to our own page (seams.ts), then the sheet opens with it */
  const open = (link: string) => shareTo({
    title: 'Share this call', sub: `${x.A.name} on ${pair}`, link,
    card: {
      kind: 'call', ini: x.a === 'you' ? 'YU' : initials(x.A.name), col: x.A.col, title: shareTitle(x), name: x.A.name, pair, side, entry: x.entry || null,
      status: x.status && x.status !== 'open' ? ((statusTxt as Record<string, string>)[x.status] || x.status) : null,
    },
    text: shareCallText(x),
  });
  if (SEAMS.share) SEAMS.share.make('call', x, open); else open(shareCallLink(x));
}

/** Nothing to start: sharing has no loops and no seed. Present so core/start can treat every module alike. */
export function init(): void {}
