import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '../helpers';
import * as S from '@/callout/core/share';
import { on } from '@/callout/core/bus';
import { CALLS, initials } from '@/callout/core/calls';
import { short } from '@/callout/core/format';
import { pnl } from '@/callout/core/positions';
import { ST } from '@/callout/core/state';
import { UI, closeSheets } from '@/callout/core/ui';
import type { Call, Position } from '@/callout/types/core';
import type { ShareCallCard, ShareTradeCard, Shareable } from '@/callout/types/ticket';

const callOf = (a: string, s: string): Call => CALLS.find((c) => c.a === a && c.pair.s === s) as Call;

beforeAll(() => boot());
beforeEach(() => { UI.mode = 's'; UI.sheet = null; });
afterEach(() => { closeSheets(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('shareTo', () => {
  it('keeps what is being shared, counts the share, emits and opens the sheet', () => {
    let seen = 0;
    const off = on('share', () => { seen++; });
    const n = S.SHARE_N, o = { title: 'Share your solo session', sub: 'The link opens the replay with its record', link: 'callout.app/s/abc', rows: 4, text: 'Solo session on Callout' };
    S.shareTo(o);
    off();
    expect(S.SHARE).toBe(o);
    expect(S.SHARE_N).toBe(n + 1);
    expect(seen).toBe(1);
    expect(UI.sheet).toBe('shShare');
  });
});

describe('the link builders', () => {
  const text = 'Chart Witch is long BTC from 98,723, take 102,179 & stop 97,242. 50% sure?', link = 'callout.app/c/btc-12k3';

  it('shareUrl and shareFull', () => {
    expect(S.shareUrl(link)).toBe('https://callout.app/c/btc-12k3');
    expect(S.shareFull('Hello', link)).toBe('Hello\nhttps://callout.app/c/btc-12k3');
  });

  it('X: text and url as separate, URL-encoded parameters', () => {
    const u = S.shareLinkX(text, link);
    expect(u).toBe('https://x.com/intent/post?text=Chart%20Witch%20is%20long%20BTC%20from%2098%2C723%2C%20take%20102%2C179%20%26%20stop%2097%2C242.%2050%25%20sure%3F&url=https%3A%2F%2Fcallout.app%2Fc%2Fbtc-12k3');
    const q = new URL(u).searchParams;
    expect(q.get('text')).toBe(text);
    expect(q.get('url')).toBe('https://callout.app/c/btc-12k3');
  });

  it('Telegram: url first, then the text', () => {
    const u = S.shareLinkTelegram(text, link);
    expect(u.startsWith('https://t.me/share/url?url=https%3A%2F%2Fcallout.app%2Fc%2Fbtc-12k3&text=Chart%20Witch')).toBe(true);
    const q = new URL(u).searchParams;
    expect(q.get('text')).toBe(text);
    expect(q.get('url')).toBe('https://callout.app/c/btc-12k3');
  });

  it('WhatsApp: one message, text then a line break then the address', () => {
    const u = S.shareLinkWhatsApp(text, link);
    expect(u.startsWith('https://wa.me/?text=Chart%20Witch')).toBe(true);
    expect(u.endsWith('sure%3F%0Ahttps%3A%2F%2Fcallout.app%2Fc%2Fbtc-12k3')).toBe(true);
    expect(new URL(u).searchParams.get('text')).toBe(text + '\nhttps://callout.app/c/btc-12k3');
  });

  it('nothing unsafe is left raw in any of them', () => {
    const nasty = 'a&b=c #tag ?x "q" <i> é\n2';
    for (const f of [S.shareLinkX, S.shareLinkTelegram, S.shareLinkWhatsApp]) {
      const tail = f(nasty, link).split('?')[1];
      expect(tail).not.toMatch(/[ #"<>\n]/);
      expect(tail.split('&').length).toBeLessThanOrEqual(2);     // the & of the text did not make a new parameter
    }
  });

  it('SHARE_DESTS lists X, Telegram and WhatsApp in that order', () => {
    expect(S.SHARE_DESTS.map((d) => [d.k, d.label])).toEqual([['x', 'X'], ['tg', 'Telegram'], ['wa', 'WhatsApp']]);
    expect(S.SHARE_DESTS[0].href('a b', link)).toBe(S.shareLinkX('a b', link));
    expect(S.SHARE_DESTS[1].href('a b', link)).toBe(S.shareLinkTelegram('a b', link));
    expect(S.SHARE_DESTS[2].href('a b', link)).toBe(S.shareLinkWhatsApp('a b', link));
  });
});

describe('shareCall', () => {
  it('a long call: the caption, the link and the card', () => {
    const c = callOf('chart_witch', 'BTC');
    S.shareCall(c);
    const o = S.SHARE!;
    expect(o.title).toBe('Share this call');
    expect(o.sub).toBe('Chart Witch on BTC');
    expect(o.text).toBe(`Chart Witch is long BTC from ${short(c.entry)}, take ${short(c.tp)}, stop ${short(c.sl)}. Hear the call on Callout.`);
    expect(o.text).toBe(S.shareCallText(c));
    expect(o.link).toBe(`callout.app/c/btc-${c.id.toString(36)}${(c.t0 % 1e5).toString(36)}`);
    expect(o.link).toBe(S.shareCallLink(c));
    const card = o.card as ShareCallCard;
    expect(card).toEqual({ kind: 'call', ini: 'CW', col: c.A.col, title: 'Reclaimed the weekly open and held it on…', name: 'Chart Witch', pair: 'BTC', side: 'long', entry: c.entry, status: null });
    expect(UI.sheet).toBe('shShare');
  });

  it('a short call', () => {
    const c = callOf('macro_mira', 'ETH');
    S.shareCall(c);
    const o = S.SHARE!;
    expect(o.sub).toBe('Macro Mira on ETH');
    expect(o.text).toBe(`Macro Mira is short ETH from ${short(c.entry)}, take ${short(c.tp)}, stop ${short(c.sl)}. Hear the call on Callout.`);
    expect(o.text).toMatch(/^Macro Mira is short ETH from [\d,.]+, take [\d,.]+, stop [\d,.]+\. Hear the call on Callout\.$/);
    expect(o.link.startsWith('callout.app/c/eth-')).toBe(true);
    expect((o.card as ShareCallCard).side).toBe('short');
    expect((o.card as ShareCallCard).ini).toBe(initials('Macro Mira'));
  });

  it('a settled call carries its status; your own call has your initials', () => {
    const c = { ...callOf('sol_sensei', 'SOL'), status: 'target' } as Call;
    S.shareCall(c);
    expect((S.SHARE!.card as ShareCallCard).status).toBe('Target hit');
    const mine = { ...callOf('sol_sensei', 'SOL'), a: 'you', A: { name: 'You', col: '#A2A6B0' } } as Call;
    S.shareCall(mine);
    expect((S.SHARE!.card as ShareCallCard).ini).toBe('YU');
    expect(S.SHARE!.text.startsWith('You is long SOL from ')).toBe(true);
  });

  it('the title is the first eight words without trailing punctuation, or the item\'s own', () => {
    expect(S.shareTitle({ words: 'Daily bull flag. This is a swing, not a scalp — giving it room'.split(' ') })).toBe('Daily bull flag. This is a swing, not…');
    expect(S.shareTitle({ words: 'One two three four five six seven eight, nine'.split(' ') })).toBe('One two three four five six seven eight…');
    expect(S.shareTitle({ title: 'Weekly read on BTC', words: ['x'] })).toBe('Weekly read on BTC');
  });

  it('a reel item that is not a trade idea: title and name, no levels', () => {
    const x: Shareable = { id: 9661, t0: 1700000012345, a: 'chart_witch', A: { name: 'Chart Witch', col: '#B9BCC4' }, title: 'Weekly read on BTC', words: ['Weekly'], pair: callOf('chart_witch', 'BTC').pair, side: null };
    S.shareCall(x);
    const o = S.SHARE!;
    expect(o.text).toBe('Weekly read on BTC · Chart Witch on Callout.');
    expect(o.link).toBe(`callout.app/c/btc-${(9661).toString(36)}${(12345).toString(36)}`);
    expect(o.card).toMatchObject({ kind: 'call', side: null, entry: null, title: 'Weekly read on BTC' });
    /* no id, no time, no pair */
    expect(S.shareCallLink({ a: 'x', A: { name: 'N', col: '#000' }, words: [] })).toBe('callout.app/c/-00');
  });
});

describe('openShare', () => {
  it('one of your trades: a card with the numbers as they are now, and a caption', () => {
    const p = ST.positions.find((x) => x.pair.s === 'ETH' && x.tp && x.sl) as Position, { v, pct } = pnl(p);
    S.openShare(p);
    const o = S.SHARE!;
    expect(o.title).toBe('Share your trade');
    expect(o.sub).toBe('Only your own trades can be shared');
    expect(o.link).toBe(`callout.app/t/eth-${p.id.toString(36)}${(p.t % 1e4).toString(36)}`);
    expect(o.text).toBe(`I'm short ETH from ${short(p.entry)}, ${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(2)}% so far. Come trade it with me.`);
    const card = o.card as ShareTradeCard;
    expect(card).toMatchObject({ kind: 'trade', side: 'short', sym: 'ETH', usd: 1200, entry: p.entry, px: p.pair.price, tp: p.tp, sl: p.sl, ago: '15m ago' });
    expect(card.v).toBeCloseTo(v, 8);
    expect(card.pct).toBeCloseTo(pct, 8);
    expect(UI.sheet).toBe('shShare');
  });

  it('says down when the trade is losing', () => {
    const p = ST.positions.find((x) => x.pair.s === 'SOL') as Position, px = p.pair.price;
    p.pair.price = p.entry * .98;
    try {
      S.openShare(p);
      expect(S.SHARE!.text).toBe(`I'm long SOL from ${short(p.entry)}, down 2.00% so far. Come trade it with me.`);
      expect((S.SHARE!.card as ShareTradeCard).tp).toBeNull();
    } finally { p.pair.price = px; }
  });
});

describe('copy and the device share sheet', () => {
  it('copy puts caption and address on the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await S.shareCopy('Hello', 'callout.app/c/btc-1')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('Hello\nhttps://callout.app/c/btc-1');
    expect(UI.toast).toBe('Link copied');
  });

  it('copy says so when the browser blocks it', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    expect(await S.shareCopy('Hello', 'callout.app/c/btc-1')).toBe(false);
    expect(UI.toast).toBe('Copying is blocked here. The text is selected for you.');
    vi.stubGlobal('navigator', {});
    expect(await S.shareCopy('Hello', 'callout.app/c/btc-1')).toBe(false);          // no clipboard at all
  });

  it('More is offered only where the browser can share, and a cancelled share is not an error', async () => {
    vi.stubGlobal('navigator', {});
    expect(S.canShareNative()).toBe(false);
    const share = vi.fn().mockRejectedValue(new Error('AbortError'));
    vi.stubGlobal('navigator', { share });
    expect(S.canShareNative()).toBe(true);
    await expect(S.shareNative({ title: 'Share this call', link: 'callout.app/c/btc-1' }, 'Hello')).resolves.toBeUndefined();
    expect(share).toHaveBeenCalledWith({ title: 'Share this call', text: 'Hello', url: 'https://callout.app/c/btc-1' });
  });
});
