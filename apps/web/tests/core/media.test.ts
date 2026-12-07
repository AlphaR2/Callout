import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* Trade, the ticket and the share sheet belong to other slices: watch the calls into them, do not run them. */
vi.mock('@/callout/core/trade', async (orig) => {
  const m = await orig<typeof import('@/callout/core/trade')>();
  const { ST } = await import('@/callout/core/state');
  return { ...m, setTrade: vi.fn((pair, tf) => { ST.pair = pair; ST.tf = tf; }), tradeCall: vi.fn(), openAnalyst: vi.fn() };
});
vi.mock('@/callout/core/share', async (orig) => ({ ...(await orig<typeof import('@/callout/core/share')>()), shareCall: vi.fn() }));

import { emit, on } from '@/callout/core/bus';
import { AN, CALLS } from '@/callout/core/calls';
import { short } from '@/callout/core/format';
import { PAIRS, pairOf } from '@/callout/core/market';
import {
  COM, COM_UI, EXTRA, FCATS, MEDIA_ON, NAMES, PAINT, REEL, SAY, TAPE, all, buildReel, comOf, emptyMsg, extras, find, ini, isCoin, items, kindOf,
  mediaShow, openCom, paintReel, pool, postComment, predPosts, reelAct, reelPick, reelTap, reelTo, setFilter, setHero, spark, sync, tapeOf, tapeStep,
  titleOf, vcOf, vfmt, views,
} from '@/callout/core/media';
import { Player } from '@/callout/core/player';
import { shareCall } from '@/callout/core/share';
import { ST } from '@/callout/core/state';
import { openAnalyst, setTrade, tradeCall } from '@/callout/core/trade';
import { UI, applyMode, closeSheets, go } from '@/callout/core/ui';
import type { Call } from '@/callout/types/core';
import type { MediaItem } from '@/callout/types/media';
import { boot, flush } from '../helpers';

const btc = () => pairOf('BTC');
/** let the "next frame" work (the pick after a build, the jump of reelTo) run */
const frame = () => flush(50);
/** leave the reel and forget what it showed, so each test starts from Trade on the phone */
async function reset(): Promise<void> {
  closeSheets();
  if (UI.mode !== 's') applyMode(390, 844);
  UI.land = false;
  go('trade');
  await frame();
  Player.pause();
  Player.load(null);
  ST.started = false; ST.wantPlay = false; ST.pinned = null; ST.pair = PAIRS[0]; ST.tf = '1m';
  Object.assign(REEL, { SCOPE: null, HERO: null, RL: [], RI: 0, rKey: '', tapeI: 0, top: 0 });
  setFilter('all');
  vi.mocked(setTrade).mockClear(); vi.mocked(tradeCall).mockClear(); vi.mocked(openAnalyst).mockClear(); vi.mocked(shareCall).mockClear();
}

beforeAll(() => { boot(); });
beforeEach(reset);
afterEach(reset);

describe('items: what there is on one market', () => {
  it('lists the calls on that market first (newest open first), then its three built-in stories', () => {
    const L = items(btc()), calls = CALLS.filter((c) => c.pair === btc());
    expect(calls.length).toBe(4);
    expect(L.length).toBe(calls.length + 3);
    const head = L.slice(0, calls.length);
    expect(head.every((x) => CALLS.includes(x as Call))).toBe(true);
    for (let i = 1; i < head.length; i++) {
      const a = head[i - 1], b = head[i], oa = Number(a.status === 'open'), ob = Number(b.status === 'open');
      expect(oa > ob || (oa === ob && a.t0 >= b.t0)).toBe(true);
    }
    const st = L.slice(calls.length);
    expect(st.map((x) => x.kind)).toEqual(['breakdown', 'breakdown', 'breakdown']);
    expect(st.map((x) => x.id)).toEqual([9660, 9661, 9662]);
    expect(st.map((x) => x.title)).toEqual(['Weekly read on BTC', '3 things I watch on BTC', 'BTC: waiting for the break']);
    expect(st.map((x) => x.tf)).toEqual(['1D', '4H', '1H']);
    expect(st.map((x) => x.a)).toEqual(['0xkai', 'luna.k', 'sol_sensei']);
    expect(st.every((x) => x.side === null && x.listens === 0 && x.copies === 0 && x.pair === btc())).toBe(true);
  });

  it('builds the stories once: same objects, same ids and titles every time', () => {
    const a = extras(btc()), b = extras(btc());
    expect(a).toBe(b);
    expect(EXTRA.BTC).toBe(a);
    expect(items(btc()).slice(-3)).toEqual(a);
    expect(items(btc()).map((x) => x.id)).toEqual(items(btc()).map((x) => x.id));
    for (const p of PAIRS) expect(extras(p).map((x) => x.id)).toEqual([0, 1, 2].map((i) => 9000 + p.s.charCodeAt(0) * 10 + i));
  });

  it('writes each story around the price it was built at, with caption lines and a reading length', () => {
    const [weekly, three, quick] = extras(pairOf('ETH'));
    expect(weekly.words.slice(0, 6).join(' ')).toBe('My weekly read on Ethereum. Price');
    expect(three.words.slice(0, 7).join(' ')).toBe('Three things I watch on Ethereum this');
    expect(quick.words.slice(0, 4).join(' ')).toBe('Quick one on Ethereum.');
    expect(quick.lines[0]).toEqual({ s: 0, e: 4 });
    for (const x of [weekly, three, quick]) {
      expect(x.dur).toBe(Math.max(8, x.words.length * .42 + 2));
      expect(x.lines[x.lines.length - 1].e).toBe(x.words.length);
    }
    const lo = weekly.words[weekly.words.indexOf('below') + 2].replace(/,$/, '');
    const px = Number(weekly.words[weekly.words.indexOf('near') + 1].replace(/[,.]$/g, '').replace(/,/g, ''));
    expect(Number(lo.replace(/,/g, '')) / px).toBeCloseTo(.965, 2);
    expect(Date.now() - weekly.t0).toBeGreaterThanOrEqual(5 * 36e5);
    expect(Date.now() - three.t0).toBeGreaterThanOrEqual(28 * 36e5);
    expect(Date.now() - quick.t0).toBeGreaterThanOrEqual(69 * 36e5);
  });

  it('titles: a story has its own, a call shows its first eight words', () => {
    const c = CALLS.find((q) => q.a === 'whale_watch' && q.pair === btc()) as Call;
    expect(titleOf(c)).toBe('Exchange outflows are at a three month high…');
    expect(titleOf(extras(btc())[2])).toBe('BTC: waiting for the break');
    expect(titleOf({ ...extras(btc())[0], title: undefined, words: 'Hold on, wait.—'.split(' ') })).toBe('Hold on, wait…');
  });

  it('kindOf, ini, isCoin, find', () => {
    const c = CALLS[0], s = extras(btc())[0];
    expect(kindOf(c)).toBe('call');
    expect(kindOf(s)).toBe('breakdown');
    expect(ini(s)).toBe('0X');
    expect(ini({ ...s, a: 'you', A: AN.you })).toBe('YU');
    expect(isCoin(s)).toBe(true);
    expect(isCoin({ ...s, pair: { ...btc() } })).toBe(false);
    expect(find(9662)).toBe(extras(btc())[2]);
    expect(find('9662')).toBe(extras(btc())[2]);
    expect(find(c.id)).toBe(c);
    expect(find(-5)).toBeUndefined();
  });

  it('spark: 60 points across the box, inside it', () => {
    const pts = spark(btc(), 400, 700).split(' ').map((q) => q.split(',').map(Number));
    expect(pts.length).toBe(60);
    expect(pts[0][0]).toBe(0);
    expect(pts[59][0]).toBe(400);
    expect(pts.every(([x, y]) => x >= 0 && x <= 400 && y >= 0 && y <= 700)).toBe(true);
  });
});

describe('views', () => {
  it('are fixed per item: 800 + ((id * 7919) mod 97) * 310 + followers in thousands * 40', () => {
    const s = extras(btc())[2];                       // id 9662, Sol Sensei, 11.8k followers
    expect(views(s)).toBe(22662);                     // 800 + 69 * 310 + 472
    expect(vcOf(s)).toBe('22.7K');
    const c = CALLS[0];
    expect(views(c)).toBe(Math.round(800 + ((c.id * 7919) % 97) * 310 + parseFloat(AN[c.a].fol) * 40));
    expect(views(c)).toBe(views(c));
    expect(vcOf(c)).toBe(vfmt(views(c)));
  });
  it('vfmt shortens thousands', () => {
    expect(vfmt(950)).toBe('950');
    expect(vfmt(1000)).toBe('1K');
    expect(vfmt(1049)).toBe('1K');
    expect(vfmt(1050)).toBe('1.1K');
    expect(vfmt(22662)).toBe('22.7K');
    expect(vfmt(7700)).toBe('7.7K');
  });
});

describe('pool and filters', () => {
  it('all(): every market, market by market', () => {
    expect(all().length).toBe(CALLS.length + PAIRS.length * 3);
    expect(all().slice(0, items(PAIRS[0]).length)).toEqual(items(PAIRS[0]));
    expect(predPosts()).toEqual([]);
  });
  it('without a market in scope the filter decides', () => {
    expect(REEL.SCOPE).toBeNull();
    expect(pool().length).toBe(all().length);
    setFilter('fol');
    expect(REEL.FILT).toBe('fol|all');
    expect(pool().length).toBeGreaterThan(0);
    expect(pool().every((x) => x.a === 'you' || ST.follows.has(x.a))).toBe(true);
    expect(pool().length).toBe(all().filter((x) => ST.follows.has(x.a) || x.a === 'you').length);
    setFilter('crypto');
    expect(pool().length).toBe(all().length);
    setFilter('crypto', 'SOL');
    expect(REEL.CATF).toBe('crypto'); expect(REEL.SUBF).toBe('SOL'); expect(REEL.FILT).toBe('crypto|SOL');
    expect(pool().length).toBe(items(pairOf('SOL')).length);
    expect(pool().every((x) => x.pair.s === 'SOL')).toBe(true);
    setFilter('pred');
    expect(pool()).toEqual([]);
    for (const k of ['rwa', 'eq', 'fx', 'cmd'] as const) { setFilter(k); expect(pool()).toEqual([]); }
    setFilter('crypto', 'SOL'); setFilter('fol');
    expect(REEL.SUBF).toBe('all');
  });
  it('setFilter announces the change', () => {
    const seen = vi.fn(), off = on('reel', seen);
    setFilter('fol');
    off();
    expect(seen).toHaveBeenCalledTimes(1);
  });
  it('with a market in scope: only that market, open calls first', () => {
    const c = CALLS.find((q) => q.pair === btc()) as Call;
    const was = c.status;
    c.status = 'stopped';
    REEL.SCOPE = btc();
    setFilter('pred');                                 // the scope wins over the filter
    const L = pool(), st = L.map((x) => x.status), at = L.indexOf(c);
    c.status = was;
    expect(L.length).toBe(items(btc()).length);
    expect(L.every((x) => x.pair === btc())).toBe(true);
    const firstNotOpen = st.findIndex((q) => q !== 'open');
    expect(firstNotOpen).toBe(3);                      // the three calls that are still open come first
    expect(st.slice(firstNotOpen).every((q) => q !== 'open')).toBe(true);
    expect(at).toBe(firstNotOpen);                     // then the settled call, then the stories
    expect(L.slice(firstNotOpen + 1).every((x) => x.kind === 'breakdown')).toBe(true);
  });
  it('FCATS and the empty messages', () => {
    expect(FCATS.map((f) => f[0])).toEqual(['all', 'fol', 'crypto', 'pred', 'rwa', 'eq', 'fx', 'cmd']);
    expect(FCATS.filter((f) => f[2]).map((f) => f[1])).toEqual(['RWA', 'Equities', 'FX', 'Commodities']);
    setFilter('all'); expect(emptyMsg()).toBe('Nothing here yet.');
    setFilter('fol'); expect(emptyMsg()).toBe('Nothing from analysts you follow yet.');
    setFilter('pred'); expect(emptyMsg()).toBe('No prediction stories yet. Make one in Studio from a prediction market and it shows here.');
    setFilter('rwa'); expect(emptyMsg()).toBe('Real world assets are not connected yet. Real estate content will show here.');
    setFilter('fx'); expect(emptyMsg()).toBe('FX are not connected yet. Their content will show here.');
    setFilter('eq'); expect(emptyMsg()).toBe('Equities are not connected yet. Their content will show here.');
  });
  it('a published post would show: first on its market, last in the reel pool, with no seed comments', () => {
    const base = CALLS.find((q) => q.pair === btc()) as Call;
    const item = { ...base, id: 777001, kind: 'post', title: 'A posted story' } as unknown as Call;
    ST.posts.unshift({ id: 'p1', item });
    try {
      expect(items(btc())[0]).toBe(item);
      REEL.SCOPE = btc();
      const L = pool();
      expect(L[L.length - 1]).toBe(item);
      expect(kindOf(item as unknown as MediaItem)).toBe('post');
      expect(comOf(item as unknown as MediaItem)).toEqual([]);
      expect(predPosts()).toEqual([]);
      ST.posts[0].src = { k: 'pred' };
      expect(predPosts()).toEqual([item]);
      REEL.SCOPE = null; setFilter('pred');
      expect(pool()).toEqual([item]);
    } finally { ST.posts.length = 0; delete COM[777001]; }
  });
});

describe('the reel', () => {
  it('reelTo(x) scopes the reel to the item\'s market, switches to the calls view and emits', async () => {
    ST.pair = pairOf('SOL');
    const x = CALLS.find((q) => q.a === 'macro_mira' && q.pair === btc()) as Call;
    const seen = vi.fn(), off = on('reel', seen);
    const gen = REEL.gen;
    reelTo(x);
    expect(UI.view).toBe('calls');
    expect(REEL.SCOPE).toBe(btc());
    expect(REEL.gen).toBeGreaterThan(gen);
    expect(REEL.RL.length).toBe(items(btc()).length);
    expect(REEL.RL.every((q) => q.pair === btc())).toBe(true);
    for (let i = 1; i < REEL.RL.length; i++) expect(views(REEL.RL[i - 1])).toBeGreaterThanOrEqual(views(REEL.RL[i]));
    expect(REEL.rKey).toBe('all|all|' + REEL.RL.map((q) => q.id).join(','));
    expect(seen).toHaveBeenCalled();
    await frame();
    off();
    expect(REEL.RI).toBe(REEL.RL.indexOf(x));
    expect(REEL.top).toBe(REEL.RL.indexOf(x));
    expect(Player.call).toBe(x);
    expect(ST.pinned).toBe(x);
    expect(Player.playing).toBe(false);               // nothing has been played yet, so it waits for a tap
    expect(UI.cls.pmedia).toBe(true);                 // phone: the reel is full screen
    expect(UI.cls.watching).toBeFalsy();
  });

  it('opening the calls view by itself shows the Trade market, on its most viewed item', async () => {
    go('calls');
    expect(REEL.SCOPE).toBe(ST.pair);
    expect(REEL.RL.length).toBe(items(ST.pair).length);
    expect(REEL.RI).toBe(-1);
    await frame();
    expect(REEL.RI).toBe(0);
    expect(Player.call).toBe(REEL.RL[0]);
    expect(views(REEL.RL[0])).toBe(Math.max(...items(ST.pair).map(views)));
    go('trade');
    expect(UI.cls.pmedia).toBe(false);
  });

  it('plays the slide it lands on once playback was started', async () => {
    ST.started = true;
    const x = extras(btc())[1];
    reelTo(x);
    await frame();
    expect(Player.call).toBe(x);
    expect(Player.playing).toBe(true);
    expect(x.listens).toBe(1);
    expect(ST.pinned === (x as unknown)).toBe(false);  // a story is not a call: it is never pinned
  });

  it('a story can be opened, and an item that is not in the reel changes nothing on screen', async () => {
    const x = extras(pairOf('DOGE'))[0];
    reelTo(x);
    await frame();
    expect(REEL.SCOPE).toBe(pairOf('DOGE'));
    expect(REEL.RL[REEL.RI]).toBe(x);
    const ghost = { ...x, id: 123456 }, was = REEL.RI;
    reelTo(ghost);
    await frame();
    expect(REEL.RI).toBe(was);                          // nothing changes on screen
  });

  it('a rebuild while one is being watched keeps that slide on screen: the order moving never starts another call', async () => {
    go('calls');
    await frame();
    const j = REEL.RL.findIndex((x) => CALLS.includes(x as never));
    const i = REEL.RL.findIndex((x, k) => k > j && j >= 0 && CALLS.includes(x as never));
    expect(i).toBeGreaterThan(0);
    const watched = REEL.RL[i];
    reelTo(watched);
    await frame();
    expect(REEL.RL[REEL.RI]).toBe(watched);
    const before = Player.call;
    const gone = REEL.RL[j], at = CALLS.indexOf(gone as never);
    CALLS.splice(at, 1);                               // the list shifts under the viewer (a call settles, views change)
    try {
      emit('calls');
      await frame();
      expect(REEL.RL).not.toContain(gone);
      expect(REEL.RL[REEL.RI]).toBe(watched);
      expect(Player.call).toBe(before);
    } finally { CALLS.splice(at, 0, gone as never); emit('calls'); }
  });

  it('buildReel does nothing while the list is the same, and rebuilds when a call is posted', async () => {
    go('calls');
    await frame();
    const gen = REEL.gen, L = REEL.RL;
    buildReel();
    expect(REEL.gen).toBe(gen);
    expect(REEL.RL).toBe(L);
    emit('calls');
    expect(REEL.gen).toBe(gen + 1);
    expect(REEL.RL).not.toBe(L);
    expect(REEL.RL).toEqual(L);
    expect(REEL.RI).toBe(0);                           // the slide on screen stays the one on screen
    await frame();
    expect(REEL.RI).toBe(0);
    go('trade');
    const g2 = REEL.gen;
    emit('calls');                                     // away from the reel: only marked for the next visit
    expect(REEL.gen).toBe(g2);
    expect(REEL.rKey).toBe('');
  });

  it('reelPick does nothing away from the calls view', async () => {
    go('calls'); await frame();
    go('trade');
    REEL.RI = -1;
    reelPick();
    expect(REEL.RI).toBe(-1);
  });

  it('reelTap plays the slide, then pauses and resumes it', async () => {
    const x = CALLS.find((q) => q.pair === btc()) as Call;
    reelTo(x); await frame();
    const other = REEL.RL.find((q) => q !== x) as MediaItem;
    reelTap(other);
    expect(Player.call).toBe(other);
    expect(Player.playing).toBe(true);
    expect(ST.started).toBe(true);
    reelTap(other);
    expect(Player.playing).toBe(false);
    reelTap(other);
    expect(Player.playing).toBe(true);
  });

  it('the slide on screen follows the player; a slide that scrolled away keeps its last paint', async () => {
    const x = extras(btc())[0];
    reelTo(x); await frame();
    expect(x.words.slice(0, 5).join(' ')).toBe('My weekly read on Bitcoin.');
    expect(PAINT[x.id]).toEqual({ pl: false, icon: 'play', w: '0.0%', wi: -1, s: 0, e: 5 });
    const top = REEL.RL[0];
    expect(top).not.toBe(x);
    expect(PAINT[top.id]).toEqual({ pl: false, icon: 'play', w: '0.0%', wi: -1, s: top.lines[0].s, e: top.lines[0].e });   // the reel lands on its top slide first
    expect(REEL.RL.filter((q) => PAINT[q.id]).length).toBe(2);
    const seen = vi.fn(), off = on('reel', seen);
    paintReel();
    expect(seen).not.toHaveBeenCalled();               // nothing changed, nothing announced
    reelTap(x);
    expect(PAINT[x.id]).toMatchObject({ pl: true, icon: '', w: '0.0%', wi: 0, s: 0, e: 5 });
    expect(seen).toHaveBeenCalled();
    Player.seek(x.dur / 2);
    expect(PAINT[x.id].w).toBe('50.0%');
    expect(PAINT[x.id].wi).toBeGreaterThan(4);
    expect(PAINT[x.id].s).toBeLessThanOrEqual(PAINT[x.id].wi);
    expect(PAINT[x.id].e).toBeGreaterThan(PAINT[x.id].wi);
    const mid = { ...PAINT[x.id] };
    /* scroll to the next slide: it becomes current, loads and plays; the one before keeps what it showed */
    const i = REEL.RL.indexOf(x), j = i + 1 < REEL.RL.length ? i + 1 : i - 1, y = REEL.RL[j];
    REEL.top = j;
    reelPick();
    off();
    expect(REEL.RI).toBe(j);
    expect(Player.call).toBe(y);
    expect(PAINT[y.id]).toMatchObject({ pl: true, icon: '' });
    expect(PAINT[x.id]).toEqual(mid);
    /* played to the end: the replay mark, a full bar */
    Player.t = y.dur; Player.tick();
    expect(Player.ended).toBe(true);
    expect(PAINT[y.id]).toMatchObject({ pl: false, icon: 'replay', w: '100.0%' });
    /* a rebuild starts every slide afresh */
    emit('calls');
    expect(Object.keys(PAINT).length).toBe(0);
    go('trade');
    Player.load(null);
    paintReel();
    expect(Object.keys(PAINT).length).toBe(0);         // away from the calls view nothing is painted
  });

  it('reelAct routes the four buttons', async () => {
    const x = CALLS.find((q) => q.pair === btc()) as Call;
    reelTo(x); await frame();
    reelAct(x, 'copy');
    expect(tradeCall).toHaveBeenCalledWith(x);
    reelAct(x, 'prof');
    expect(openAnalyst).toHaveBeenCalledWith(x.a);
    reelAct(x, 'share');
    expect(shareCall).toHaveBeenCalledWith(x);
    reelAct(x, 'com');
    expect(UI.sheet).toBe('shCom');
    expect(COM_UI.item).toBe(x);
    closeSheets();
    reelAct({ ...x, a: 'you', A: AN.you }, 'prof');
    expect(UI.view).toBe('you');
    expect(openAnalyst).toHaveBeenCalledTimes(1);
  });

  it('mediaShow(pair) opens the reel on the first item of that market', async () => {
    const sol = pairOf('SOL');
    mediaShow(sol);
    expect(UI.view).toBe('calls');
    expect(REEL.SCOPE).toBe(sol);
    await frame();
    expect(REEL.RL[REEL.RI]).toBe(items(sol)[0]);
  });

  it('setHero makes Trade follow an item', () => {
    const x = CALLS.find((q) => q.pair === pairOf('ETH')) as Call;
    setHero(x, false);
    expect(REEL.HERO).toBe(x);
    expect(setTrade).toHaveBeenCalledWith(x.pair, x.tf);
    expect(ST.pinned).toBe(x);
    expect(Player.call).toBe(x);
    expect(Player.playing).toBe(false);
    vi.mocked(setTrade).mockClear();
    setHero(x, true);
    expect(setTrade).not.toHaveBeenCalled();           // already on that market and candle length
    expect(Player.playing).toBe(true);
    expect(ST.wantPlay).toBe(true);
  });
});

describe('MEDIA_ON: the reel covers the chart only on wide layouts', () => {
  it('is false on the phone and on other views, true in the calls view on a wide layout', async () => {
    expect(MEDIA_ON()).toBe(false);
    go('calls');
    expect(MEDIA_ON()).toBe(false);
    expect(UI.cls.pmedia).toBe(true);
    applyMode(1300, 800);
    expect(UI.mode).toBe('l');
    expect(MEDIA_ON()).toBe(true);
    expect(UI.cls.pmedia).toBe(false);
    expect(UI.cls.watching).toBe(true);
    go('trade');
    expect(MEDIA_ON()).toBe(false);
    expect(UI.cls.watching).toBe(false);
    applyMode(900, 800);
    expect(UI.mode).toBe('m');
    go('calls');
    expect(MEDIA_ON()).toBe(true);
    await frame();
  });

  it('on a wide layout the first visit follows the most viewed item of all, and the slide on screen moves Trade', async () => {
    applyMode(1300, 800);
    const side = vi.fn(), off = on('side', side);
    const hot = all().sort((a, b) => views(b) - views(a))[0];
    go('calls');
    expect(setTrade).toHaveBeenCalledWith(hot.pair, hot.tf);
    expect(REEL.SCOPE).toBe(hot.pair);                 // the reel opens on the market Trade now shows
    expect(side).toHaveBeenCalled();
    await frame();
    expect(REEL.HERO).toBe(REEL.RL[0]);
    const x = CALLS.find((q) => q.a === '0xkai' && q.pair === pairOf('TON')) as Call;
    vi.mocked(setTrade).mockClear();
    reelTo(x);
    await frame();
    off();
    expect(REEL.HERO).toBe(x);
    /* the reel is rebuilt on TON and lands on its top slide for a moment, which is what moves Trade to TON */
    expect(setTrade).toHaveBeenCalledTimes(1);
    expect(setTrade).toHaveBeenCalledWith(x.pair, REEL.RL[0].tf);
    expect(ST.pair).toBe(x.pair);
    expect(ST.pinned).toBe(x);
    /* whatever starts playing while the reel covers the chart becomes the item Trade follows */
    const y = CALLS.find((q) => q.pair === btc()) as Call;
    Player.load(y);
    expect(REEL.HERO).toBe(y);
  });

  it('sync() can be called by hand and keeps the root classes right', () => {
    go('calls');
    UI.cls.pmedia = false;
    sync();
    expect(UI.cls.pmedia).toBe(true);
    expect(REEL.PM).toBe(true);
  });
});

describe('comments', () => {
  it('comOf seeds the same four comments for an item every time', () => {
    const x = extras(btc())[2];                        // id 9662, a breakdown
    delete COM[x.id];
    const C = comOf(x);
    expect(C.map((m) => m.h)).toEqual(['ola', 'sami', 'zara.btc', 'dex']);
    expect(C.map((m) => m.txt)).toEqual(['what timeframe do you use?', 'more of these please', 'saved this one', 'what timeframe do you use?']);
    expect(comOf(x)).toBe(C);
    expect(COM[x.id]).toBe(C);
    for (let i = 0; i < C.length; i++) {
      expect(C[i].t).toBeGreaterThan(i ? C[i - 1].t : x.t0);
      expect(C[i].t).toBeLessThan(Date.now());
    }
    delete COM[x.id];
    expect(comOf(x).map((m) => [m.h, m.txt])).toEqual(C.map((m) => [m.h, m.txt]));
  });
  it('seed comments follow the side of the call', () => {
    for (const c of CALLS.slice(0, 6)) {
      const C = comOf(c);
      expect(C.length).toBe(4);
      C.forEach((m, i) => {
        expect(m.h).toBe(NAMES[(c.id * 3 + i * 5) % 12]);
        expect(m.txt).toBe(SAY[c.side][(c.id + i * 2) % 6]);
      });
    }
  });
  it('openCom opens the sheet on the item; posting appends your comment and bumps the count', async () => {
    const x = CALLS.find((q) => q.pair === btc()) as Call;
    reelTo(x); await frame();
    const C = comOf(x), n = C.length;
    openCom(x);
    expect(UI.sheet).toBe('shCom');
    expect(COM_UI.item).toBe(x);
    const seen = vi.fn(), off = on('reel', seen);
    expect(postComment('   ')).toBe(false);
    expect(seen).not.toHaveBeenCalled();
    expect(postComment('  nice level  ')).toBe(true);
    off();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(comOf(x).length).toBe(n + 1);
    const last = comOf(x)[n];
    expect(last.h).toBe('you');
    expect(last.txt).toBe('nice level');
    expect(Math.abs(Date.now() - last.t)).toBeLessThan(2000);
    expect(tapeOf(x)).toBe(last);
    C.pop();
  });
  it('postComment needs an open item', () => {
    COM_UI.item = null;
    expect(postComment('hello')).toBe(false);
  });
  it('the ticker rolls back through the comments of the slide on screen', async () => {
    const x = extras(btc())[0];
    reelTo(x); await frame();
    const C = comOf(x);
    expect(tapeOf(x)).toBe(C[3]);
    expect(TAPE[x.id]).toBeUndefined();
    tapeStep();
    expect(REEL.tapeI).toBe(1);
    expect(tapeOf(x)).toBe(C[2]);
    expect(TAPE[x.id].n).toBe(1);
    tapeStep(); tapeStep();
    expect(tapeOf(x)).toBe(C[0]);
    tapeStep();
    expect(tapeOf(x)).toBe(C[3]);
    expect(TAPE[x.id].n).toBe(4);
    openCom(x);                                        // opening the thread puts the latest back on the ticker
    expect(tapeOf(x)).toBe(C[3]);
    closeSheets();
    go('trade');
    const before = REEL.tapeI;
    tapeStep();                                        // not in the calls view: nothing moves
    expect(REEL.tapeI).toBe(before);
  });
  it('short() keeps the story prices readable', () => {
    expect(extras(btc())[0].words.join(' ')).toContain(short(Number(extras(btc())[0].words[9].replace(/[,.]$/, '').replace(/,/g, ''))));
  });
});
