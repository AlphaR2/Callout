import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';

/* the Live chat is another slice: watch the call, do not open it */
vi.mock('@/callout/core/predictions', async (orig) => {
  const real = await orig<typeof import('@/callout/core/predictions')>();
  return { ...real, openChat: vi.fn() };
});
/* spies that call through */
vi.mock('@/callout/core/trade', async (orig) => {
  const real = await orig<typeof import('@/callout/core/trade')>();
  return { ...real, setTrade: vi.fn(real.setTrade), unpin: vi.fn(real.unpin) };
});

import { TestProvider, boot, flush } from '../helpers';
import { AssetsSheet } from '@/callout/trade/AssetsSheet';
import { TimeframeSheet } from '@/callout/trade/TimeframeSheet';
import { ShareSheet } from '@/callout/shared/ShareSheet';
import { DeskSheet } from '@/callout/trade/DeskSheet';
import { PredSheet } from '@/callout/trade/PredSheet';
import { SEAMS } from '@/callout/seams';
import * as T from '@/callout/core/ticket';
import * as S from '@/callout/core/share';
import { CALLS } from '@/callout/core/calls';
import { fmt, money, sgnPct, sgnUsd, short } from '@/callout/core/format';
import { PAIRS, TFK, TFNAME, chgOf, pairOf } from '@/callout/core/market';
import { pnl } from '@/callout/core/positions';
import { MARKETS, openChat } from '@/callout/core/predictions';
import { ST } from '@/callout/core/state';
import { readList, setTrade, unpin } from '@/callout/core/trade';
import { UI, closeSheets, openSheet } from '@/callout/core/ui';
import type { Call, Position } from '@/callout/types/core';
import type { Market } from '@/callout/types/predictions';

const STATE = /^(on|sel|open|up|dn|live|playing|off|done|me|act|cur)$/;
const sig = (e: Element): string => {
  let s = e.tagName.toLowerCase();
  if (e.id) s += '#' + e.id;
  const c = [...e.classList].filter((x) => !STATE.test(x));
  if (c.length) s += '.' + c.join('.');
  const d = [...e.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-ev').map((a) => a.name.slice(5));
  if (d.length) s += '[' + d.join(',') + ']';
  return s;
};
const expectSigs = (root: Element, want: string[]): void => {
  const have = [...root.querySelectorAll('*')].map(sig), missing: string[] = [];
  const count = (l: string[], g: string): number => l.filter((x) => x === g).length;
  for (const g of new Set(want)) if (count(have, g) < count(want, g)) missing.push(g);
  expect(missing).toEqual([]);
};
const rep = (g: string, n: number): string[] => Array.from({ length: n }, () => g);
/* the controls of each sheet, copied from /home/claude/handoff/inventory/crawl.json */
const ASSETS = ['button.xb[x]', ...rep('button[ac]', 5), 'input#asQ', ...rep('button.row[p]', 6), ...rep('button.st[f]', 6)];
const TFS = ['button.xb[x]', ...rep('button.arow[t]', 7)];
const SHARE = ['button.xb[x]', 'textarea#shrTxt.ta', ...rep('a.shr-d[d]', 3), 'button#shrCopy.shr-d'];
const CRAWL = '/home/claude/handoff/inventory/crawl.json';
const crawled = (surface: string): string[] | null => {
  if (!existsSync(CRAWL)) return null;
  const s = JSON.parse(readFileSync(CRAWL, 'utf8'))[surface]?.phone;
  return s && !s.err ? (s.controls as { sig: string }[]).map((c) => c.sig) : null;
};

const $ = (sel: string): HTMLElement => document.querySelector(sel) as HTMLElement;
const $$ = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)];
const txt = (e: Element): string => (e.textContent || '').replace(/\s+/g, ' ').trim();
const callOf = (a: string, s: string): Call => CALLS.find((c) => c.a === a && c.pair.s === s) as Call;
const type = (el: HTMLElement, value: string): void => { act(() => { fireEvent.change(el, { target: { value } }); }); };
let coins: string[] = [];

beforeEach(() => {
  boot();
  UI.mode = 's'; UI.view = 'trade'; UI.sheet = null;
  ST.pair = pairOf('BTC'); ST.tf = '1m'; ST.pinned = null;
  coins = [...ST.coins];
  ST.coins.clear(); ST.coins.add('BTC'); ST.coins.add('SOL');
  T.setAssetCat('crypto');
  vi.mocked(setTrade).mockClear(); vi.mocked(unpin).mockClear(); vi.mocked(openChat).mockClear();
});
afterEach(() => {
  act(() => { closeSheets(); });
  ST.coins.clear(); coins.forEach((s) => ST.coins.add(s));
  UI.view = 'trade';
  vi.restoreAllMocks();
});

describe('AssetsSheet', () => {
  const mount = (): void => { render(<TestProvider><AssetsSheet /></TestProvider>); };

  it('is empty until opened, then shows tabs, search and six crypto rows', async () => {
    mount();
    expect($('#shAssets').className).toBe('sheet ');
    expect($('#shAssets').children.length).toBe(0);
    act(() => T.openAssets());
    await flush(30);
    const R = $('#shAssets');
    expect(R.classList.contains('on')).toBe(true);
    expectSigs(R, ASSETS);
    const fromCrawl = crawled('trade.assets');
    if (fromCrawl) expectSigs(R, fromCrawl);
    expect([...R.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div#asT.dzt.as-t', 'div#asS.search', 'div#asL']);
    expect(txt($('#shAssets .sh-h h2'))).toBe('Markets');
    expect(sig($('#asT').children[0])).toBe('i.dzt-pill');
    expect($$('#asT button').map((b) => [b.dataset.ac, b.textContent, b.className])).toEqual([['crypto', 'Perps', 'on'], ['pred', 'Predictions', ''], ['tok', 'Tokens', ''], ['eq', 'Equities', ''], ['ng', 'NGX', ''], ['cmd', 'Commodities', ''], ['rwa', 'RWA', ''], ['ai', 'AI', ''], ['meme', 'Memes', '']]);
    expect($('.dzt-pill').style.transition).toBe('none');                 // placed, not slid, when the sheet opens
    expect(sig($('#asS').children[0])).toBe('svg.ic');
    const q = $('#asQ') as HTMLInputElement;
    expect(q.placeholder).toBe('Search perps');   // main app: the Phoenix tab is Perps
    expect(q.getAttribute('autocomplete')).toBe('off');
    expect(q.value).toBe('');
    const rows = $$('#asL > .arow');
    expect(rows.length).toBe(6);
    expect($$('#asL [data-p]').map((b) => b.dataset.p).slice(0, 2).sort()).toEqual(['BTC', 'SOL']);        // the coins you follow come first
    expect($$('#asL [data-p]').map((b) => b.dataset.p).sort()).toEqual(PAIRS.map((p) => p.s).sort());
    expect($$('#asL .arow.sel').length).toBe(1);
    expect($('#asL .arow.sel [data-p]').dataset.p).toBe('BTC');
  });

  it('a row shows the coin, its name and open calls, price and change, and its star', () => {
    mount();
    act(() => T.openAssets());
    const p = pairOf('BTC'), n = readList(p).length, ch = chgOf(p), row = $('#asL [data-p="BTC"]');
    expect(row.className).toBe('row');
    expect(row.style.flex).toMatch(/^1/);
    expect(row.style.gap).toBe('12px');
    expect(n).toBeGreaterThan(1);
    expect(row.innerHTML).toBe(
      `<span class="dot" style="background: ${$('#asL [data-p="BTC"] .dot').style.background};">B</span>`
      + `<span class="m"><b>BTC/USDT</b><small>Bitcoin · <span class="acn">${n} calls</span></small></span>`
      + `<span class="r">${fmt(p.price)}<small class="${ch >= 0 ? 'up' : 'dn'}">${sgnPct(ch)}</small></span>`);
    const star = $('#asL [data-f="BTC"]');
    expect(star.className).toBe('st on');
    expect(star.getAttribute('aria-label')).toBe('Follow');
    expect(star.querySelector('svg')).not.toBeNull();
    expect($('#asL [data-f="ETH"]').className).toBe('st ');
    expect(row.parentElement).toBe(star.parentElement);
  });

  it('search filters by symbol or name and says when nothing matches', () => {
    mount();
    act(() => T.openAssets());
    type($('#asQ'), 'sol');
    expect($$('#asL [data-p]').map((b) => b.dataset.p)).toEqual(['SOL']);
    expect(($('#asQ') as HTMLInputElement).value).toBe('sol');
    type($('#asQ'), 'Coin');
    expect($$('#asL [data-p]').map((b) => b.dataset.p).sort()).toEqual(['BTC', 'DOGE', 'TON']);
    type($('#asQ'), 'zzz');
    expect($$('#asL .arow').length).toBe(0);
    expect($('#asL').innerHTML).toBe('<div class="empty">No asset matches that.</div>');
    type($('#asQ'), '');
    expect($$('#asL .arow').length).toBe(6);
  });

  it('a row tap calls setTrade with that pair and closes the sheet', () => {
    mount();
    act(() => T.openAssets());
    act(() => { fireEvent.click($('#asL [data-p="ETH"]')); });
    expect(setTrade).toHaveBeenCalledWith(pairOf('ETH'), '1m');
    expect(ST.pair).toBe(pairOf('ETH'));
    expect(UI.sheet).toBeNull();
    expect($('#shAssets').classList.contains('on')).toBe(false);
    expect($('#shAssets').children.length).toBe(0);
    /* the next time it opens, that market is the selected row */
    act(() => T.openAssets());
    expect($('#asL .arow.sel [data-p]').dataset.p).toBe('ETH');
  });

  it('the star toggles ST.coins, saves it and re-sorts the list', () => {
    mount();
    act(() => T.openAssets());
    expect(ST.coins.has('TON')).toBe(false);
    act(() => { fireEvent.click($('#asL [data-f="TON"]')); });
    expect(ST.coins.has('TON')).toBe(true);
    expect($('#asL [data-f="TON"]').className).toBe('st on');
    expect($$('#asL [data-p]').map((b) => b.dataset.p).slice(0, 3).sort()).toEqual(['BTC', 'SOL', 'TON']);
    expect(JSON.parse(localStorage.getItem('v2_coins') as string).sort()).toEqual(['BTC', 'SOL', 'TON']);
    expect(UI.sheet).toBe('shAssets');                                    // the sheet stays open
    act(() => { fireEvent.click($('#asL [data-f="TON"]')); });
    expect(ST.coins.has('TON')).toBe(false);
    expect($('#asL [data-f="TON"]').className).toBe('st ');
  });

  it('the other tabs: not connected yet', () => {
    mount();
    act(() => T.openAssets());
    act(() => { fireEvent.click($('[data-ac="eq"]')); });
    expect(T.ASSETS_UI.cat).toBe('eq');
    expect($$('#asT button').map((b) => b.className)).toEqual(['', '', '', 'on', '', '', '', '', '']);   // main app: Perps, then NGX, AI and Memes beside his tabs
    expect($('.dzt-pill').style.transition).toBe('');                     // a tapped tab slides
    expect(($('#asQ') as HTMLInputElement).placeholder).toBe('Search equities');
    expect($('#asL .row').style.gap).toBe('12px');
    expect($('#asL .row').style.flex).toMatch(/^1/);
    expect($('#asL').innerHTML.replace(/ style="[^"]*"/g, '')).toBe(
      ['Stocks', 'ETFs', 'Earnings'].map((n) => `<div class="arow soon"><span class="row"><span class="dot">${n[0]}</span><span class="m"><b>${n}</b><small>Not connected yet</small></span></span></div>`).join('')
      + '<div class="empty">Equities will trade here once they are connected.</div>');
    type($('#asQ'), 'et');
    expect($$('#asL .arow.soon b').map((b) => b.textContent)).toEqual(['ETFs']);
    act(() => { fireEvent.click($('[data-ac="cmd"]')); });                // the search text carries over to the next tab
    expect($$('#asL .arow.soon').length).toBe(0);
    expect(txt($('#asL .empty'))).toBe('Commodities will trade here once they are connected.');
    type($('#asQ'), '');
    expect($$('#asL .arow.soon b').map((b) => b.textContent)).toEqual(['Gold', 'Oil', 'Grains']);
    act(() => { fireEvent.click($('[data-ac="rwa"]')); });
    expect($$('#asL .arow.soon b').map((b) => b.textContent)).toEqual(['Real estate']);
    expect(($('#asQ') as HTMLInputElement).placeholder).toBe('Search rwa');
    /* the Nigerian stocks (NGX, in naira) have a tab of their own, empty until the server lists them */
    type($('#asQ'), '');
    act(() => { fireEvent.click($('[data-ac="ng"]')); });
    expect(($('#asQ') as HTMLInputElement).placeholder).toBe('Search ngx');
    expect($$('#asL .arow.soon b').map((b) => b.textContent)).toEqual(['Nigerian stocks']);
    expect(txt($('#asL .empty'))).toBe('NGX will trade here once they are connected.');
    /* the tab is remembered, the search is not */
    type($('#asQ'), 'nig');
    act(() => { closeSheets(); });
    act(() => T.openAssets());
    expect($('#asT button.on').dataset.ac).toBe('ng');
    expect(($('#asQ') as HTMLInputElement).value).toBe('');
  });

  it('the predictions tab lists the open markets and opens the show\'s chat in Live', async () => {
    const sh = { cfg: { title: 'The Bout' } };
    const mk = (id: number, q: string, status: string, yes: number, no: number): Market => ({ id, q, status, yes, no, sh }) as unknown as Market;
    const kept = MARKETS.splice(0, MARKETS.length);
    MARKETS.push(mk(25, 'Will @ALPHAR finish round 1 green?', 'open', 60, 40), mk(26, 'Old one', 'no', 1, 1), mk(27, 'Will BTC close <up>?', 'open', 1, 3));
    try {
      mount();
      act(() => T.openAssets());
      act(() => { fireEvent.click($('[data-ac="pred"]')); });
      expect(($('#asQ') as HTMLInputElement).placeholder).toBe('Search predictions');
      const rows = $$('#asL > .arow');
      expect(rows.length).toBe(2);
      expect(rows[0].className).toBe('arow');
      expect(sig(rows[0].children[0])).toBe('button.row[m]');
      expect($('#asL [data-m="25"]').innerHTML.replace(/<svg.*?<\/svg>/, '<svg/>')).toBe(
        '<span class="dot pr"><svg/></span><span class="m"><b>Will @ALPHAR finish round 1 green?</b><small>The Bout · in Live · Coins, not money</small></span><span class="r">60¢<small>yes</small></span>');
      expect($('#asL [data-m="27"] b').textContent).toBe('Will BTC close <up>?');     // text, never markup
      expect(txt($('#asL [data-m="27"] .r'))).toBe('25¢yes');
      type($('#asQ'), 'alphar');
      expect($$('#asL [data-m]').map((b) => b.dataset.m)).toEqual(['25']);
      type($('#asQ'), 'nothing like it');
      expect($('#asL').innerHTML).toBe('<div class="empty">No open market matches that.</div>');
      type($('#asQ'), '');
      act(() => { fireEvent.click($('#asL [data-m="25"]')); });
      await flush(40);
      expect(UI.sheet).toBeNull();
      expect(UI.view).toBe('live');
      expect(openChat).toHaveBeenCalledWith(sh, true);
      MARKETS.splice(0, MARKETS.length);
      act(() => { UI.view = 'trade'; T.openAssets(); });
      expect($('#asL').innerHTML).toBe('<div class="empty">No open prediction markets right now. They open during Live shows.</div>');
    } finally { MARKETS.splice(0, MARKETS.length, ...kept); }
  });
});

describe('TimeframeSheet', () => {
  const mount = (): void => { render(<TestProvider><TimeframeSheet /></TestProvider>); };

  it('lists the seven candle lengths with Current on the chart\'s', () => {
    mount();
    expect($('#shTf').children.length).toBe(0);
    act(() => T.openTf());
    const R = $('#shTf');
    expect(R.className).toBe('sheet  on');
    expectSigs(R, TFS);
    const fromCrawl = crawled('trade.timeframe');
    if (fromCrawl) expectSigs(R, fromCrawl);
    expect([...R.children].map(sig)).toEqual(['div.grab', 'div.sh-h', ...rep('button.arow[t]', 7)]);
    expect(txt($('#shTf .sh-h h2'))).toBe('Candle lengthBTC/USDT');
    expect($('#shTf .sh-h h2 small').textContent).toBe('BTC/USDT');
    const rows = $$('#shTf [data-t]');
    expect(rows.map((b) => b.dataset.t)).toEqual(TFK);
    expect(rows.map((b) => b.dataset.t)).toEqual(['1m', '5m', '15m', '30m', '1H', '4H', '1D']);
    expect(rows[0].outerHTML).toBe('<button class="arow sel" data-t="1m"><span class="m"><b>1m</b><small>1 minute candles</small></span><span class="r mut">Current</span></button>');
    expect(rows[4].outerHTML).toBe('<button class="arow " data-t="1H"><span class="m"><b>1H</b><small>1 hour candles</small></span><span class="r mut"></span></button>');
    expect(rows.map((b) => b.querySelector('small')?.textContent)).toEqual(TFK.map((k) => `${TFNAME[k]} candles`));
    expect($$('#shTf .arow.sel').length).toBe(1);
  });

  it('a tap changes ST.tf, unpins the pinned call and closes', () => {
    mount();
    act(() => T.openTf());
    ST.pinned = callOf('chart_witch', 'BTC');
    act(() => { fireEvent.click($('#shTf [data-t="15m"]')); });
    expect(ST.tf).toBe('15m');
    expect(setTrade).toHaveBeenCalledWith(pairOf('BTC'), '15m');
    expect(unpin).toHaveBeenCalledTimes(1);
    expect(ST.pinned).toBeNull();
    expect(UI.sheet).toBeNull();
    expect($('#shTf').children.length).toBe(0);
    /* reopened: Current has moved, and nothing was pinned to unpin */
    act(() => T.openTf());
    expect($('#shTf .arow.sel').dataset.t).toBe('15m');
    expect($('#shTf .arow.sel .r').textContent).toBe('Current');
    act(() => { fireEvent.click($('#shTf [data-t="1D"]')); });
    expect(ST.tf).toBe('1D');
    expect(unpin).toHaveBeenCalledTimes(1);
  });

  it('names the market that is on the chart', () => {
    mount();
    ST.pair = pairOf('SOL');
    act(() => T.openTf());
    expect($('#shTf .sh-h h2 small').textContent).toBe('SOL/USDT');
  });
});

describe('ShareSheet', () => {
  const mount = (): void => { render(<TestProvider><ShareSheet /></TestProvider>); };
  const setNav = (k: string, v: unknown): void => { Object.defineProperty(navigator, k, { value: v, configurable: true, writable: true }); };
  afterEach(() => { setNav('clipboard', undefined); setNav('share', undefined); });

  it('a call: the card, the caption in the text box, three links and copy', () => {
    mount();
    expect($('#shShare').children.length).toBe(0);
    const c = callOf('chart_witch', 'BTC');
    act(() => S.shareCall(c));
    const R = $('#shShare');
    expect(R.classList.contains('on')).toBe(true);
    expectSigs(R, SHARE);
    const fromCrawl = crawled('trade.share');
    if (fromCrawl) expectSigs(R, fromCrawl);
    expect([...R.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div.shr-card', 'textarea#shrTxt.ta', 'div.shr-row', 'div.shr-url.mono', 'div.risk']);
    expect(txt($('#shShare .sh-h h2'))).toBe('Share this callChart Witch on BTC');
    const card = $('.shr-card');
    expect(card.innerHTML).toBe(
      `<span class="av" style="background: ${$('.shr-card .av').style.background}; color: ${$('.shr-card .av').style.color};">CW</span>`
      + `<span class="m"><b>Reclaimed the weekly open and held it on…</b><small>Chart Witch · BTC · <span class="up">long</span> from ${short(c.entry)}</small></span>`);
    const ta = $('#shrTxt') as HTMLTextAreaElement, text = `Chart Witch is long BTC from ${short(c.entry)}, take ${short(c.tp)}, stop ${short(c.sl)}. Hear the call on Callout.`;
    expect(ta.value).toBe(text);
    expect(ta.getAttribute('rows')).toBe('3');
    expect(ta.getAttribute('maxlength')).toBe('280');
    const link = S.SHARE!.link, as = $$('.shr-row a.shr-d');
    expect(as.map((a) => a.dataset.d)).toEqual(['x', 'tg', 'wa']);
    expect(as.map((a) => a.getAttribute('href'))).toEqual([S.shareLinkX(text, link), S.shareLinkTelegram(text, link), S.shareLinkWhatsApp(text, link)]);
    expect(as[0].getAttribute('href')).toMatch(/^https:\/\/x\.com\/intent\/post\?text=Chart%20Witch%20is%20long%20BTC%20from%20/);
    expect(as[1].getAttribute('href')).toMatch(/^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Fcallout\.app%2Fc%2Fbtc-/);
    expect(as[2].getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=Chart%20Witch.*%0Ahttps%3A%2F%2Fcallout\.app%2Fc%2Fbtc-/);
    as.forEach((a) => { expect(a.getAttribute('target')).toBe('_blank'); expect(a.getAttribute('rel')).toBe('noopener'); expect(sig(a.children[0])).toBe('i'); expect(a.querySelector('i > svg')).not.toBeNull(); });
    expect(as.map((a) => a.querySelector('small')?.textContent)).toEqual(['X', 'Telegram', 'WhatsApp']);
    expect(txt($('#shrCopy'))).toBe('Copy link');
    expect($('#shrMore')).toBeNull();                                     // this browser has no share sheet of its own
    expect($('.shr-url').innerHTML).toBe(`<span>${link}</span>`);
    expect($('#shShare > .risk').textContent).toBe('Paper money · simulated prices · not advice');
  });

  it('a short call colours its side red, and a settled call carries its status', () => {
    mount();
    const c = callOf('macro_mira', 'ETH');
    act(() => S.shareCall(c));
    expect($('.shr-card small span').className).toBe('dn');
    expect($('.shr-card .tag')).toBeNull();
    act(() => S.shareCall({ ...c, status: 'stopped' } as Call));
    expect($('.shr-card').lastElementChild?.outerHTML).toBe('<span class="tag q">Stopped</span>');
  });

  it('editing the caption changes what the links send', () => {
    mount();
    act(() => S.shareCall(callOf('chart_witch', 'BTC')));
    const link = S.SHARE!.link;
    type($('#shrTxt'), '  Look at this & tell me 100% why  ');
    expect(($('#shrTxt') as HTMLTextAreaElement).value).toBe('  Look at this & tell me 100% why  ');
    const as = $$('.shr-row a.shr-d');
    expect(as[0].getAttribute('href')).toBe(S.shareLinkX('Look at this & tell me 100% why', link));
    expect(as[0].getAttribute('href')).toContain('text=Look%20at%20this%20%26%20tell%20me%20100%25%20why&url=');
    expect(as[2].getAttribute('href')).toBe(S.shareLinkWhatsApp('Look at this & tell me 100% why', link));
    /* a tap says where it is going */
    as[1].addEventListener('click', (e) => e.preventDefault());
    act(() => { fireEvent.click(as[1]); });
    expect(UI.toast).toBe('Opening Telegram');
  });

  it('every share starts with its own caption', () => {
    mount();
    act(() => S.shareCall(callOf('chart_witch', 'BTC')));
    type($('#shrTxt'), 'my words');
    const b = callOf('macro_mira', 'ETH');
    act(() => S.shareCall(b));
    expect(($('#shrTxt') as HTMLTextAreaElement).value).toBe(S.shareCallText(b));
  });

  it('copy link writes caption and address to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNav('clipboard', { writeText });
    mount();
    act(() => S.shareCall(callOf('chart_witch', 'BTC')));
    type($('#shrTxt'), 'Short and sweet ');
    await act(async () => { fireEvent.click($('#shrCopy')); await Promise.resolve(); });
    expect(writeText).toHaveBeenCalledWith(`Short and sweet\nhttps://${S.SHARE!.link}`);
    expect(UI.toast).toBe('Link copied');
    expect(($('#shrTxt') as HTMLTextAreaElement).value).toBe('Short and sweet ');
  });

  it('when copying is blocked the full text is put in the box and selected', async () => {
    setNav('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) });
    mount();
    act(() => S.shareCall(callOf('chart_witch', 'BTC')));
    type($('#shrTxt'), 'Short and sweet');
    await act(async () => { fireEvent.click($('#shrCopy')); await flush(5); });
    const ta = $('#shrTxt') as HTMLTextAreaElement, full = `Short and sweet\nhttps://${S.SHARE!.link}`;
    expect(ta.value).toBe(full);
    expect(document.activeElement).toBe(ta);
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([0, full.length]);
    expect(UI.toast).toBe('Copying is blocked here. The text is selected for you.');
  });

  it('More appears where the browser can share, and hands over title, caption and address', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNav('share', share);
    mount();
    act(() => S.shareCall(callOf('chart_witch', 'BTC')));
    const more = $('#shrMore');
    expect(sig(more)).toBe('button#shrMore.shr-d');
    expect(txt(more)).toBe('More');
    expect(more.previousElementSibling?.id).toBe('shrCopy');
    await act(async () => { fireEvent.click(more); await Promise.resolve(); });
    expect(share).toHaveBeenCalledWith({ title: 'Share this call', text: ($('#shrTxt') as HTMLTextAreaElement).value, url: `https://${S.SHARE!.link}` });
  });

  it('one of your trades: the big card with the numbers of that moment', () => {
    mount();
    const p = ST.positions.find((x) => x.pair.s === 'ETH' && x.tp && x.sl) as Position, { v, pct } = pnl(p), ud = v >= 0 ? 'up' : 'dn';
    act(() => S.openShare(p));
    const R = $('#shShare');
    expect([...R.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div.tcard', 'textarea#shrTxt.ta', 'div.shr-row', 'div.shr-url.mono', 'div.risk']);
    expect(txt($('#shShare .sh-h h2'))).toBe('Share your tradeOnly your own trades can be shared');
    expect($('.tcard').innerHTML).toBe(
      `<div class="row"><span class="lbl ${ud}" style="color: inherit;">short ETH/USDT</span><span class="sp"></span><span class="lbl f">@you · paper</span></div><div class="big ${ud}">${sgnPct(pct)}</div>`
      + `<div class="mono mut" style="font-size: 13px;">${sgnUsd(v)} on ${money(1200)} · open 15m ago</div>`
      + `<div class="inner"><div class="kv"><div><small>Entry</small><b>${short(p.entry)}</b></div><div><small>Now</small><b>${short(p.pair.price)}</b></div><div><small>Take</small><b class="up">${short(p.tp as number)}</b></div><div><small>Stop</small><b class="dn">${short(p.sl as number)}</b></div></div></div>`);
    expect(($('#shrTxt') as HTMLTextAreaElement).value).toBe(`I'm short ETH from ${short(p.entry)}, ${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(2)}% so far. Come trade it with me.`);
    expect($('.shr-url span').textContent).toMatch(/^callout\.app\/t\/eth-[0-9a-z]+$/);
    /* a trade without levels shows dashes */
    act(() => S.openShare(ST.positions.find((x) => x.pair.s === 'SOL' && !x.tp) as Position));
    expect($$('.tcard .kv b').slice(2).map((b) => b.textContent)).toEqual(['–', '–']);
  });

  it('a share with extra markup: more rows, the markup under the link, and the caller wires it up', () => {
    mount();
    const after = vi.fn((sheet: HTMLElement) => { (sheet.querySelector('#ssDl') as HTMLElement).onclick = () => { UI.toast = 'clicked'; }; });
    act(() => S.shareTo({
      title: 'Share your solo session', sub: 'The link opens the replay with its record', link: 'callout.app/s/abc', rows: 4, text: 'Solo session on Callout: 1 round of 40 seconds.',
      extra: '<button class="btn ghost" id="ssDl" style="width:100%;margin-top:10px">Download the video</button>', after,
    }));
    expect(($('#shrTxt') as HTMLTextAreaElement).getAttribute('rows')).toBe('4');
    expect($('.shr-card')).toBeNull();
    expect($('.tcard')).toBeNull();
    expect(after).toHaveBeenCalledTimes(1);
    expect(after.mock.calls[0][0]).toBe($('#shShare'));
    const dl = $('#ssDl');
    expect(dl.closest('#shShare')).not.toBeNull();
    expect($('.shr-url').compareDocumentPosition(dl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dl.compareDocumentPosition($('#shShare > .risk')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    dl.click();
    expect(UI.toast).toBe('clicked');
    expect($$('.shr-row a.shr-d')[0].getAttribute('href')).toBe(S.shareLinkX('Solo session on Callout: 1 round of 40 seconds.', 'callout.app/s/abc'));
  });

  it('a card handed over as markup is shown as it is', () => {
    mount();
    act(() => S.shareTo({ title: 'T', link: 'callout.app/x', text: 'hello', card: '<div class="shr-card"><b>custom</b></div>' }));
    expect($('.shr-card').innerHTML).toBe('<b>custom</b>');
    expect($('#shShare .sh-h h2 small')).toBeNull();                      // no subtitle given
  });
});

/* main app (December batch): two sheets of its own beside his */
describe('DeskSheet', () => {
  afterEach(() => { SEAMS.desk = null; });
  it('is empty without the main app, and draws its market page for the chart\'s market when it has one', () => {
    render(<TestProvider><DeskSheet /></TestProvider>);
    act(() => openSheet('shDesk'));
    expect($('#shDesk').className).toContain('co-desk-sh');
    expect($('#shDesk').textContent).toBe('');
    act(() => { closeSheets(); });
    SEAMS.desk = { render: (sym, tf) => <p className="dk-x">{sym} · {tf}</p> };
    act(() => openSheet('shDesk'));
    expect(txt($('#shDesk .dk-x'))).toBe('BTC · 1m');
  });
});

describe('PredSheet', () => {
  it('shows one question\'s card, or says it is gone', () => {
    const m = { id: 1_000_001, q: 'Will SOL be above 190 at 18:00?', status: 'open', yes: 56, no: 44, sh: null, hist: [[0, .5], [30, .56]], pool: 0, kind: 'above',
      pm: { id: 'pm_1', currency: 'coins', state: 'open', rule: '', closesAt: Date.now() + 60_000, settlesAt: Date.now() + 120_000, vol: 0, traders: 0, sym: 'SOL', voidWhy: null } } as unknown as Market;
    const kept = MARKETS.splice(0, MARKETS.length);
    MARKETS.push(m);
    try {
      render(<TestProvider><PredSheet /></TestProvider>);
      T.PRED_UI.id = m.id;
      act(() => openSheet('shPred'));
      expect(txt($('#shPred .sh-h h2'))).toMatch(/^Prediction · SOL/);
      expect($('#shPred .pred-one')).not.toBeNull();
      expect($('#shPred .pred-one').textContent).toContain('Will SOL be above 190 at 18:00?');
      act(() => { closeSheets(); });
      T.PRED_UI.id = 42;
      act(() => openSheet('shPred'));
      expect(txt($('#shPred .empty'))).toBe('This prediction is no longer listed.');
    } finally {
      T.PRED_UI.id = null;
      MARKETS.splice(0, MARKETS.length, ...kept);
    }
  });
});
