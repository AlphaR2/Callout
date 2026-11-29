import { existsSync, readFileSync } from 'node:fs';
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* Trade, rating and share belong to other slices: watch the calls into them and give the record line a fixed rating. */
vi.mock('@/callout/core/trade', async (orig) => {
  const m = await orig<typeof import('@/callout/core/trade')>();
  const { ST } = await import('@/callout/core/state');
  return { ...m, setTrade: vi.fn((pair, tf) => { ST.pair = pair; ST.tf = tf; }), tradeCall: vi.fn(), openAnalyst: vi.fn() };
});
vi.mock('@/callout/core/share', async (orig) => ({ ...(await orig<typeof import('@/callout/core/share')>()), shareCall: vi.fn() }));
vi.mock('@/callout/core/rating', async (orig) => ({ ...(await orig<typeof import('@/callout/core/rating')>()), rateShort: vi.fn(() => 'Rating +8.2') }));

import { CALLS, recOf } from '@/callout/core/calls';
import { PAIRS, pairOf } from '@/callout/core/market';
import { COM, COM_UI, REEL, comOf, extras, openCom, reelTo, tapeStep, titleOf, vcOf } from '@/callout/core/media';
import { Player } from '@/callout/core/player';
import { shareCall } from '@/callout/core/share';
import { ST } from '@/callout/core/state';
import { openAnalyst, tradeCall } from '@/callout/core/trade';
import { UI, applyMode, closeSheets, go } from '@/callout/core/ui';
import { CallsView } from '@/callout/trade/calls/CallsView';
import { CommentsSheet } from '@/callout/trade/reel/CommentsSheet';
import { MediaPane } from '@/callout/trade/reel/MediaPane';
import { Reel } from '@/callout/trade/reel/Reel';
import { ReelSlide } from '@/callout/trade/reel/ReelSlide';
import type { Call } from '@/callout/types/core';
import { TestProvider, boot, flush } from '../helpers';

const btc = () => pairOf('BTC');
const $ = <T extends Element = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
const $$ = (s: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(s));
/** let the "next frame" work (the pick after a build, the jump of reelTo) and the re-renders run */
const frame = () => flush(50);
const tap = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { fireEvent.click(el as Element); }); };
/** open the reel on an item and wait until it is the current slide */
async function open(x: Parameters<typeof reelTo>[0]): Promise<HTMLElement> {
  await act(async () => { reelTo(x); });
  await frame();
  return $$('#reelS .rs')[REEL.RL.indexOf(x)];
}
async function reset(): Promise<void> {
  await act(async () => {
    closeSheets();
    if (UI.mode !== 's') applyMode(390, 844);
    go('trade');
  });
  await frame();
  Player.pause(); Player.load(null);
  ST.started = false; ST.wantPlay = false; ST.pinned = null; ST.pair = PAIRS[0]; ST.tf = '1m';
  Object.assign(REEL, { SCOPE: null, HERO: null, RL: [], RI: 0, rKey: '', tapeI: 0, top: 0, gen: 0 });
  COM_UI.item = null;
  for (const k in COM) delete COM[k];
  vi.mocked(tradeCall).mockClear(); vi.mocked(openAnalyst).mockClear(); vi.mocked(shareCall).mockClear();
}
/** a CSS selector for a crawl signature such as `button.rs-tape[a]` or `section.rs[i]` */
function selOf(sig: string): string {
  const m = sig.match(/^([a-z0-9]+)(#[^.[]+)?((?:\.[^.[]+)*)(?:\[(.*)\])?$/) as RegExpMatchArray;
  return m[1] + (m[2] || '') + (m[3] || '') + (m[4] ? m[4].split(',').map((d) => `[data-${d}]`).join('') : '');
}
/** the controls the prototype shows on the phone reel: from the crawl when it is on this machine, else the same list written out */
function crawlSigs(): string[] {
  const f = '/home/claude/handoff/inventory/crawl.json';
  if (existsSync(f)) {
    const controls = JSON.parse(readFileSync(f, 'utf8'))['calls.reel'].phone.controls as { sig: string }[];
    return [...new Set(controls.map((c) => c.sig))];
  }
  return ['button#thX.th-x', 'section.rs[i]', 'button[a]', 'button.rs-tape[a]'];
}

beforeAll(() => { boot(); });
beforeEach(reset);
afterEach(reset);

describe('CallsView', () => {
  it('renders #vCalls as shell.html has it, with class `on` only while the calls view shows', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const v = $('#vCalls') as HTMLElement;
    expect(v.tagName).toBe('SECTION');
    expect(v.className).toBe('view');
    expect($('#vCalls > header#fBar.fbar > h2')?.textContent).toBe('Feed');
    expect($('#vCalls > div#feed.feed')).not.toBeNull();
    expect($('#vCalls > div#reel.reel > div#reelF.reel-f')).not.toBeNull();
    expect($('#vCalls > div#reel.reel > div#reelS.reel-s')).not.toBeNull();
    expect($$('#vCalls > div#tMedia.t-media > *').map((e) => e.id || e.className)).toEqual(['fdTop', 'mStage', 'mRows', 'mmore']);
    expect($('#reelF')?.children.length).toBe(0);      // nothing in the reel before it is first opened
    expect($('#reelS')?.children.length).toBe(0);
    await act(async () => { go('calls'); });
    expect(v.className).toBe('view on');
    await act(async () => { go('trade'); });
    expect(v.className).toBe('view');
  });

  it('after reelTo(call) the reel shows every control the prototype shows', async () => {
    render(<TestProvider><CallsView /><CommentsSheet /></TestProvider>);
    const x = CALLS.find((c) => c.a === 'chart_witch' && c.pair === btc()) as Call;
    await open(x);
    expect(UI.view).toBe('calls');
    expect($('#vCalls')?.className).toBe('view on');
    const sigs = crawlSigs();
    expect(sigs).toEqual(expect.arrayContaining(['button#thX.th-x', 'section.rs[i]', 'button[a]', 'button.rs-tape[a]']));
    for (const g of sigs) expect($$('#vCalls ' + selOf(g)).length, g).toBeGreaterThan(0);
    /* and nothing else that can be pressed */
    const sig = (e: Element) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '');
    expect([...new Set($$('#reel button, #reel input, #reel a').map(sig))].sort()).toEqual(['button', 'button#thX']);
    expect($$('#reelS > section.rs').length).toBe(7);
    expect($$('#reelS > section.rs').map((e) => e.dataset.i)).toEqual(['0', '1', '2', '3', '4', '5', '6']);
    expect($('#reelF .th-hd > span > b')?.textContent).toBe('BTC');
    expect($('#reelF .th-hd > span > small')?.textContent).toBe('7 calls and stories');
    expect($('#thX')?.getAttribute('aria-label')).toBe('Back to Trade');
    expect($('#thX svg.ic')?.getAttribute('width')).toBe('18');
  });

  it('a call slide has the prototype\'s markup, element for element', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = CALLS.find((c) => c.a === 'chart_witch' && c.pair === btc()) as Call;
    const sl = await open(x);
    expect(sl.getAttribute('style')).toContain('--a');
    expect(sl.style.getPropertyValue('--a')).toBe(x.A.col);
    expect(Array.from(sl.children).map((e) => e.tagName.toLowerCase() + '.' + e.className.split(' ')[0]))
      .toEqual(['div.rs-bg', 'div.rs-tags', 'div.rs-cam', 'div.rs-lv', 'div.rs-cap', 'div.rs-big', 'div.rs-act', 'div.rs-info', 'div.rs-pb']);
    expect(sl.querySelector('.rs-bg > svg')?.getAttribute('viewBox')).toBe('0 0 400 700');
    expect(sl.querySelector('.rs-bg polyline')?.getAttribute('stroke')).toBe('rgba(243,243,238,.08)');
    expect(sl.querySelector('.rs-tags > span.tag.long')?.textContent).toBe('LONG');
    expect(sl.querySelector('.rs-tags > span.lbl')?.textContent).toBe('BTC/USDT · 4H');
    expect(sl.querySelector('.rs-tags > span.tag.live.rs-live')?.textContent).toBe('Video');
    expect(sl.querySelector('.rs-cam > span.face')?.textContent).toBe('CW');
    expect(sl.querySelectorAll('.rs-cam > span.vm.big > i').length).toBe(5);
    expect(Array.from(sl.querySelectorAll('.rs-lv > span')).map((s) => s.querySelector('small')?.textContent)).toEqual(['Entry', 'Take', 'Stop']);
    expect(sl.querySelector('.rs-lv b.up')?.textContent).toBe(Math.round(x.tp).toLocaleString('en-US'));
    expect(sl.querySelector('.rs-lv b.dn')?.textContent).toBe(Math.round(x.sl).toLocaleString('en-US'));
    const acts = Array.from(sl.querySelectorAll<HTMLElement>('.rs-act > button'));
    expect(acts.map((b) => b.dataset.a)).toEqual(['prof', 'copy', 'com', 'share']);
    expect(acts.map((b) => b.getAttribute('aria-label'))).toEqual(['Profile', 'Copy this call', 'Comments', 'Share']);
    expect(acts[0].querySelector('span.av')?.textContent).toBe('CW');
    expect(acts[1].querySelector('i > svg.ic')).not.toBeNull();
    expect(acts[1].querySelector('small')?.textContent).toBe('Copy');
    expect(acts[2].querySelector('small.rs-n')?.textContent).toBe('4');
    expect(acts[3].querySelector('small')?.textContent).toBe('Share');
    expect(sl.querySelector('.rs-info > b')?.textContent).toBe('Reclaimed the weekly open and held it on…');
    const r = recOf(x.a);
    expect(sl.querySelector('.rs-info > small')?.textContent)
      .toBe(`Chart Witch · Rating +8.2 · DD −${(r.dd as number).toFixed(1)}% · ${vcOf(x)} views · 12m ago`);
    const tape = sl.querySelector('.rs-info > button.rs-tape') as HTMLElement;
    expect(tape.dataset.a).toBe('com');
    const last = comOf(x)[3];
    expect(tape.querySelector('span.t')?.innerHTML).toBe(`<b>@${last.h}</b> ${last.txt}`);
    expect(tape.querySelector('span.t')?.className).toBe('t');
    expect(tape.querySelector('em')?.textContent).toBe('4');
    expect(tape.firstElementChild?.getAttribute('width')).toBe('14');
    expect(sl.querySelector('.rs-pb > i')).not.toBeNull();
  });

  it('a story slide has a Breakdown tag, no levels and no Copy button', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = extras(btc())[2];
    const sl = await open(x);
    expect(sl.querySelector('.rs-tags > span.tag.q')?.textContent).toBe('Breakdown');
    expect(sl.querySelector('.rs-tags > span.lbl')?.textContent).toBe('BTC/USDT · 1H');
    expect(sl.querySelector('.rs-lv')).toBeNull();
    expect(Array.from(sl.querySelectorAll<HTMLElement>('.rs-act > button')).map((b) => b.dataset.a)).toEqual(['prof', 'com', 'share']);
    expect(sl.querySelector('.rs-cam .face')?.textContent).toBe('SS');
    expect(sl.querySelector('.rs-info > b')?.textContent).toBe('BTC: waiting for the break');
    expect(sl.querySelector('.rs-info > small')?.textContent).toMatch(/^Sol Sensei · Rating \+8\.2 · DD −\d+\.\d% · 22\.7K views · 2d ago$/);
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe('@dex what timeframe do you use?');
  });

  it('the slide on screen shows its first caption line and a play mark; the others stay blank', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = extras(btc())[2];
    const sl = await open(x);
    expect(Array.from(sl.querySelectorAll('.rs-cap > span')).map((s) => s.textContent)).toEqual(['Quick', 'one', 'on', 'Bitcoin.']);
    expect(sl.querySelector('.rs-cap')?.textContent).toBe('Quick one on Bitcoin.');
    expect(sl.querySelectorAll('.rs-cap > span.s').length).toBe(0);
    expect(sl.querySelector('.rs-big > svg.ic')?.getAttribute('width')).toBe('30');
    expect((sl.querySelector('.rs-pb > i') as HTMLElement).style.width).toBe('0%');
    expect(sl.className).toBe('rs');
    const other = $$('#reelS .rs').find((e) => e !== sl) as HTMLElement;
    expect(other.querySelector('.rs-cap')?.childNodes.length).toBe(0);
    expect(other.querySelector('.rs-big')?.childNodes.length).toBe(0);
    expect((other.querySelector('.rs-pb > i') as HTMLElement).getAttribute('style')).toBeNull();
  });

  it('a tap on the slide plays it: the words light up as they are spoken; another tap pauses', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = extras(btc())[2];
    const sl = await open(x);
    await tap(sl.querySelector('.rs-cam'));
    expect(Player.call).toBe(x);
    expect(Player.playing).toBe(true);
    expect(sl.className).toBe('rs playing');
    expect(sl.querySelector('.rs-live')?.textContent).toBe('Playing');
    expect(sl.querySelector('.vm')?.className).toBe('vm big on');
    expect(sl.querySelector('.rs-big')?.childNodes.length).toBe(0);
    await act(async () => { Player.seek(x.dur / 2); });
    expect(sl.querySelectorAll('.rs-cap > span.s').length).toBeGreaterThan(0);
    expect(parseFloat((sl.querySelector('.rs-pb > i') as HTMLElement).style.width)).toBe(50);
    expect(sl.querySelector('.rs-cap')?.textContent).not.toBe('Quick one on Bitcoin.');
    await tap(sl.querySelector('.rs-cap'));
    expect(Player.playing).toBe(false);
    expect(sl.className).toBe('rs');
    expect(sl.querySelector('.rs-live')?.textContent).toBe('Video');
    expect(sl.querySelector('.rs-big > svg.ic')).not.toBeNull();
  });

  it('the Copy button calls tradeCall with the call, and does not play the slide', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = CALLS.find((c) => c.a === 'macro_mira' && c.pair === btc()) as Call;
    const sl = await open(x);
    await tap(sl.querySelector('[data-a="copy"] small'));
    expect(tradeCall).toHaveBeenCalledTimes(1);
    expect(tradeCall).toHaveBeenCalledWith(x);
    expect(Player.playing).toBe(false);
  });

  it('Profile opens the analyst and Share opens the share sheet for the call', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = CALLS.find((c) => c.a === 'macro_mira' && c.pair === btc()) as Call;
    const sl = await open(x);
    await tap(sl.querySelector('[data-a="prof"]'));
    expect(openAnalyst).toHaveBeenCalledWith('macro_mira');
    await tap(sl.querySelector('[data-a="share"] i'));
    expect(shareCall).toHaveBeenCalledWith(x);
  });

  it('the comments button and the ticker both open shCom on that item', async () => {
    render(<TestProvider><CallsView /><CommentsSheet /></TestProvider>);
    const x = CALLS.find((c) => c.a === 'macro_mira' && c.pair === btc()) as Call;
    const sl = await open(x);
    expect($('#shCom')?.className.trim()).toBe('sheet');
    await tap(sl.querySelector('.rs-act [data-a="com"]'));
    expect(UI.sheet).toBe('shCom');
    expect(COM_UI.item).toBe(x);
    expect($('#shCom')?.className.trim().split(/\s+/)).toEqual(['sheet', 'on']);
    await act(async () => { closeSheets(); });
    expect(UI.sheet).toBeNull();
    await tap(sl.querySelector('.rs-tape .t'));
    expect(UI.sheet).toBe('shCom');
  });

  it('#thX returns to Trade', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    await open(CALLS.find((c) => c.pair === btc()) as Call);
    expect(UI.view).toBe('calls');
    await tap($('#thX'));
    expect(UI.view).toBe('trade');
    expect($('#vCalls')?.className).toBe('view');
    expect(UI.cls.pmedia).toBe(false);
  });

  it('the ticker rolls to the comment before, with its entrance animation', async () => {
    render(<TestProvider><CallsView /></TestProvider>);
    const x = extras(btc())[0];
    const sl = await open(x);
    const C = comOf(x);
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe(`@${C[3].h} ${C[3].txt}`);
    await act(async () => { tapeStep(); });
    expect(sl.querySelector('.rs-tape .t')?.className).toBe('t in');
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe(`@${C[2].h} ${C[2].txt}`);
    const first = sl.querySelector('.rs-tape .t');
    await act(async () => { tapeStep(); });
    expect(sl.querySelector('.rs-tape .t')).not.toBe(first);   // a fresh element, so the animation plays again
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe(`@${C[1].h} ${C[1].txt}`);
  });

  it('reelTo scrolls the pager to the slide, and scrolling to another slide makes that one current', async () => {
    vi.useFakeTimers();
    try {
      render(<TestProvider><CallsView /></TestProvider>);
      const S = $('#reelS') as HTMLElement;
      Object.defineProperty(S, 'clientHeight', { configurable: true, value: 700 });   // jsdom has no layout: give the pager a height
      const x = CALLS.find((c) => c.a === 'whale_watch' && c.pair === btc()) as Call;
      await act(async () => { reelTo(x); });
      await act(async () => { vi.advanceTimersByTime(60); });
      const i = REEL.RL.indexOf(x);
      expect(i).toBeGreaterThan(0);
      expect(S.scrollTop).toBe(700 * i);
      expect(REEL.RI).toBe(i);
      const j = i === 5 ? 4 : 5;
      S.scrollTop = 700 * j + 40;
      fireEvent.scroll(S);
      await act(async () => { vi.advanceTimersByTime(80); });
      expect(REEL.RI).toBe(i);                         // waits until scrolling has stopped for 90 ms
      await act(async () => { vi.advanceTimersByTime(20); });
      expect(REEL.RI).toBe(j);
      expect(REEL.top).toBe(j);
      expect(Player.call).toBe(REEL.RL[j]);
      expect($$('#reelS .rs')[j].querySelector('.rs-big svg')).not.toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('an empty market says so', async () => {
    render(<TestProvider><Reel /></TestProvider>);
    const ghost = { ...btc(), s: 'XYZ' };
    await act(async () => { go('calls'); REEL.SCOPE = ghost; REEL.rKey = 'x'; });
    await act(async () => { (await import('@/callout/core/media')).buildReel(); });
    expect($('#reelS > div.ts-line.mut')?.textContent).toBe('Nothing on XYZ yet.');
    expect($('#reelF small')?.textContent).toBe('0 calls and stories');
  });
});

describe('ReelSlide on its own', () => {
  it('renders one slide from its props', () => {
    const x = CALLS.find((c) => c.side === 'short') as Call;
    render(<TestProvider><ReelSlide item={x} index={3} count={9} /></TestProvider>);
    const sl = $('section.rs') as HTMLElement;
    expect(sl.dataset.i).toBe('3');
    expect(sl.querySelector('.tag.short')?.textContent).toBe('SHORT');
    expect(sl.querySelector('.rs-n')?.textContent).toBe('9');
    expect(sl.querySelector('.rs-tape em')?.textContent).toBe('9');
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe('Be the first to comment');
    expect(sl.querySelector('.rs-info > b')?.textContent).toBe(titleOf(x));
  });
  it('a settled call cannot be copied', () => {
    const x = { ...(CALLS.find((c) => c.side === 'long') as Call), status: 'target' as const };
    render(<TestProvider><ReelSlide item={x} index={0} count={0} /></TestProvider>);
    expect($('[data-a="copy"]')).toBeNull();
    expect($('.rs-lv')).not.toBeNull();
  });
});

describe('CommentsSheet', () => {
  it('renders #shCom, empty until comments are opened', () => {
    render(<TestProvider><CommentsSheet /></TestProvider>);
    expect($('div#shCom.sheet')).not.toBeNull();
    expect($('#shCom')?.children.length).toBe(0);
  });

  it('lists the seed comments and adds yours', async () => {
    render(<TestProvider><CallsView /><CommentsSheet /></TestProvider>);
    const x = extras(btc())[2];
    const sl = await open(x);
    await act(async () => { openCom(x); });
    expect($('#shCom .sh-h h2')?.firstChild?.textContent).toBe('Comments · 4');
    expect($('#shCom .sh-h h2 small')?.textContent).toBe('BTC: waiting for the break');
    expect($('#shCom .sh-h button.xb[data-x]')).not.toBeNull();
    const rows = $$('#shCom > div#comL.com-l > div.cm');
    expect(rows.length).toBe(4);
    expect(rows.map((r) => r.querySelector('div > b')?.textContent)).toEqual(['@ola', '@sami', '@zara.btc', '@dex']);
    expect(rows.map((r) => r.querySelector('span.av')?.textContent)).toEqual(['OL', 'SA', 'ZA', 'DE']);
    expect(rows.map((r) => r.querySelector('div > p')?.textContent)).toEqual(['what timeframe do you use?', 'more of these please', 'saved this one', 'what timeframe do you use?']);
    expect(rows.every((r) => /ago$|^just now$/.test(r.querySelector('div > small')?.textContent || ''))).toBe(true);
    expect(rows.every((r) => !r.classList.contains('me'))).toBe(true);
    const form = $('#shCom > form#comF.com-in') as HTMLFormElement, input = $<HTMLInputElement>('#comF > input#comI') as HTMLInputElement;
    expect(input.placeholder).toBe('Add a comment');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('enterkeyhint')).toBe('send');
    expect($('#comF > button.roundb')?.getAttribute('aria-label')).toBe('Send');
    expect($('#shCom > div.risk')?.textContent).toBe('Comments are public. No financial advice.');

    fireEvent.change(input, { target: { value: '   ' } });
    await act(async () => { fireEvent.submit(form); });
    expect($$('#comL .cm').length).toBe(4);            // blank comments are not posted

    fireEvent.change(input, { target: { value: '  watching <b>this</b>  ' } });
    await act(async () => { fireEvent.submit(form); });
    const after = $$('#comL .cm');
    expect(after.length).toBe(5);
    expect(after[4].className).toBe('cm me');
    expect(after[4].querySelector('.av')?.textContent).toBe('YU');
    expect(after[4].querySelector('b')?.textContent).toBe('@you');
    expect(after[4].querySelector('small')?.textContent).toBe('just now');
    expect(after[4].querySelector('p')?.textContent).toBe('watching <b>this</b>');   // shown as text, never as markup
    expect(after[4].querySelector('p b')).toBeNull();
    expect(input.value).toBe('');
    expect($('#shCom .sh-h h2')?.firstChild?.textContent).toBe('Comments · 5');
    expect(comOf(x).length).toBe(5);
    /* the slide follows: both counts and the ticker */
    expect(sl.querySelector('.rs-n')?.textContent).toBe('5');
    expect(sl.querySelector('.rs-tape em')?.textContent).toBe('5');
    expect(sl.querySelector('.rs-tape .t')?.textContent).toBe('@you watching <b>this</b>');
    expect(sl.querySelector('.rs-tape .t b')?.textContent).toBe('@you');
  });

  it('says so when there are no comments yet', async () => {
    render(<TestProvider><CommentsSheet /></TestProvider>);
    const x = extras(btc())[1];
    COM[x.id] = [];
    await act(async () => { openCom(x); });
    expect($('#comL > div.ts-line.mut')?.textContent).toBe('No comments yet. Say something.');
    expect($('#shCom .sh-h h2')?.firstChild?.textContent).toBe('Comments · 0');
  });
});

describe('MediaPane: where the reel lives', () => {
  it('phone: the reel is a child of #vCalls and the pane sits next to it', () => {
    render(<TestProvider><section id="vCalls"><MediaPane /></section></TestProvider>);
    expect($('#vCalls > #reel')).not.toBeNull();
    expect($('#vCalls > #tMedia > #reel')).toBeNull();
    expect($('#vCalls > #tMedia.t-media')).not.toBeNull();
  });

  it('wide: the pane moves into #vTrade, in front of the chart block, and holds the reel', async () => {
    await act(async () => { applyMode(1300, 800); });
    render(
      <TestProvider wide>
        <CallsView />
        <section className="view" id="vTrade"><header className="t-head" /><div className="t-chart" /><aside className="t-side" id="tSide" /></section>
      </TestProvider>,
    );
    expect($('#vCalls #reel')).toBeNull();
    expect($('#vCalls #tMedia')).toBeNull();
    expect(Array.from(($('#vTrade') as HTMLElement).children).map((e) => e.id || e.className)).toEqual(['t-head', 'tMedia', 't-chart', 'tSide']);
    expect($('#vTrade > div#tMedia.t-media')).not.toBeNull();
    expect($$('#vTrade > #tMedia > *').map((e) => e.id || e.className)).toEqual(['fdTop', 'mStage', 'mRows', 'mmore', 'reel']);
    const x = CALLS.find((c) => c.pair === pairOf('SOL')) as Call;
    const sl = await open(x);
    expect(sl.closest('#tMedia')).not.toBeNull();
    expect(sl.querySelector('.rs-lv')).not.toBeNull();
    expect($('#vTrade #reelF b')?.textContent).toBe('SOL');
    expect(UI.cls.watching).toBe(true);
    expect(ST.pair).toBe(x.pair);
    /* back on the phone the pane and the reel return to #vCalls */
    await act(async () => { applyMode(390, 844); });
    await frame();
    expect($('#vTrade > #tMedia')).toBeNull();
    expect($('#vCalls > #reel')).not.toBeNull();
    expect($('#vCalls > #tMedia')).not.toBeNull();
  });

  it('wide, with no Trade view on the page: the pane stays in #vCalls with the reel inside', async () => {
    await act(async () => { applyMode(1300, 800); });
    render(<TestProvider wide><CallsView /></TestProvider>);
    expect($('#vCalls > #tMedia > #reel')).not.toBeNull();
  });
});
