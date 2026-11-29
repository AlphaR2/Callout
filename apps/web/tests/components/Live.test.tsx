/**
 * The Live stage components: the stage and its layers, the renderer that paints them, the control row and the
 * paged Live view. jsdom has no layout, so sizes are zero unless a test gives the stage box one.
 * core/bouts is mocked: these tests seat you by setting `BOUT` directly and never run a real bout.
 */
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/callout/core/bouts');

import { BOUT } from '@/callout/core/bouts';
import { emit, on } from '@/callout/core/bus';
import { PAIRS } from '@/callout/core/market';
import { COL, SHOWS, WATCH } from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { UI, applyMode, go } from '@/callout/core/ui';
import { LiveStage } from '@/callout/live/LiveStage';
import { LiveView, PageDots, SwipeHint } from '@/callout/live/LiveView';
import { PickHint, ShowChips, StageControls } from '@/callout/live/StageControls';
import { STAGE_KEYS, StageRenderer, avHTML, camHTML, collectStage, eqDraw, vuDraw } from '@/callout/live/stage/StageRenderer';
import {
  AirTab, AlertBanner, CameraTape, Countdown, ExitFullScreen, HeroCanvas, LeaderSpotlight, MoneyPot, NameTag, RacePanel, RoundClock, RulesBar,
  SeatCell, SeatCells, ShowBug, SourceTag, StageBackdrops, StandingsPanel, UpNext, WinnerCard, WinnersChair,
} from '@/callout/live/stage/layers';
import type { Room } from '@/callout/types/core';
import type { Show, Trader } from '@/callout/types/show';
import { TestProvider, boot, flush } from '../helpers';

/** The children of `.wst`, in the order the prototype's build() made them (wPot is moved to the end by layout()). */
const ORDER = ['wShade', 'wWipe', 'wScrim', 'wStudio', 'wSrc', 'wNp', 'wBug', 'wTape', 'wCells', 'wAir', 'wClock', 'wRace', 'wStand', 'wSpot', 'wCta', 'wAlert', 'wCd', 'wWin', 'wBump', 'wIv', 'wNext', 'wBar', 'wPot'];
const $ = (root: ParentNode, sel: string): HTMLElement => root.querySelector(sel) as HTMLElement;
const $$ = (root: ParentNode, sel: string): HTMLElement[] => Array.from(root.querySelectorAll(sel)) as HTMLElement[];
/** Give an element a layout size (jsdom has none). */
const size = (el: Element, w: number, h: number): void => {
  Object.defineProperty(el, 'clientWidth', { value: w, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: h, configurable: true });
};
/** Put the show on screen and paint one frame, letting React commit whatever the frame asked for. */
async function frame(show: Show): Promise<void> {
  await act(async () => { show.render(); });
  await act(async () => { show.render(); });
}
function mountStage(show: Show) {
  const r = render(<TestProvider><LiveStage show={show} /></TestProvider>);
  act(() => { go('live'); show.setInView(true); });
  return r;
}

beforeEach(() => {
  boot();
  act(() => { applyMode(390, 844); UI.view = 'trade'; });
  BOUT.on = false; BOUT.show = null;
});
afterEach(() => {
  WATCH.shows.forEach((s) => { if (s.full) s.setFull(false); s.setInView(false); s.S.picking = false; s.S.backed = null; });
  ST.room = null;
  if (WATCH.priv()) emit('room');
});

describe('layers', () => {
  it('each renders the prototype\'s markup for its layer', () => {
    const seat = WATCH.shows[0].S.lineup[0];
    const { container: c } = render(
      <TestProvider>
        <HeroCanvas /><StageBackdrops /><CameraTape /><SourceTag /><NameTag /><ShowBug /><AirTab /><RoundClock /><MoneyPot /><RacePanel /><StandingsPanel />
        <LeaderSpotlight /><AlertBanner /><Countdown /><WinnerCard /><WinnersChair host={{ h: '@amdonatusprince', ini: 'AD' }} /><UpNext /><RulesBar rmin="2-MIN" /><ExitFullScreen />
        <SeatCells build="1:1" seats={[seat]} />
      </TestProvider>,
    );
    expect($(c, 'canvas.whero.wHero')).toBeTruthy();
    ['wShade', 'wWipe', 'wScrim', 'wStudio', 'wTape', 'wSrc', 'wNp', 'wBug', 'wAir', 'wClock', 'wSpot', 'wAlert', 'wCd', 'wWin', 'wBump', 'wIv', 'wNext', 'wBar'].forEach((k) => expect($(c, 'div.a.' + k), k).toBeTruthy());
    expect($(c, '.wSrc').innerHTML).toBe('<div class="k">ON SCREEN</div><div class="w"></div><div class="m"></div>');
    expect($(c, '.wNp').innerHTML).toBe('<div class="bg"></div><div class="ring"></div><div class="wvuh" style="position: absolute;"></div><div class="h"></div><div class="ac"></div>');
    expect($(c, '.wBug .r1 .mk svg.clg').getAttribute('width')).toBe('64');
    expect($(c, '.wBug .r1 .wt').innerHTML).toBe('<div class="wd"></div><div class="ws"></div>');
    expect($(c, '.wBug .r2').innerHTML).toBe('<div class="wlive"><i></i>LIVE</div><div class="wWatch"></div>');
    expect($(c, '.wAir').innerHTML).toBe('<div class="tab">ON SCREEN</div>');
    expect($(c, '.wClock').innerHTML).toBe('<div class="l"></div><div class="d"></div>');
    expect($(c, 'div.wPot').innerHTML).toBe('<div class="lb"></div><div class="v"></div>');
    expect($(c, 'div.a.wpanel.wRace').innerHTML).toBe('<div class="pk">THE LEADERBOARD · LIVE</div><div class="pt"></div><div class="ps">P&amp;L THIS ROUND<br>RANKED BY CALLOUT SCORE</div><svg class="wRaceSvg"></svg>');
    expect($(c, 'div.a.wpanel.wStand').innerHTML).toBe('<div class="pk">THE LEADERBOARD · FINAL</div><div class="pt"></div><div class="ps">EDGE = RESULT FOR THE RISK TAKEN<br>−100 TO +100 · RANKS THE BOUT</div><div class="wRows"></div>');
    expect($(c, '.wSpot').innerHTML).toBe('<div class="cam"></div><div class="np2"><div class="k">LEADER</div><div class="t"></div></div>');
    const cta = $(c, 'div.a.tap.wCta');
    expect([cta.getAttribute('role'), cta.getAttribute('aria-label')]).toEqual(['button', 'Copy the leader']);
    expect(cta.innerHTML).toBe('<div class="av"></div><div class="m"><div class="a1"></div><div class="a2"></div></div><div class="btn">Copy</div>');
    expect($(c, '.wAlert').innerHTML).toBe('<div class="tg"></div><div class="tx"></div>');
    expect($(c, '.wWin').innerHTML).toBe('<div class="wr"></div><div class="k"></div><div class="nm"></div><div class="st"></div><div class="pill"><span></span></div>');
    expect($(c, '.wBump').innerHTML).toBe('<div class="k"></div><div class="t">After the bell</div><div class="u"></div>');
    expect($(c, '.wIv > .kick')).toBeTruthy(); expect($(c, '.wIv > .ttl')).toBeTruthy();
    expect($(c, '.wIv > .wtile.wTH .off .c').textContent).toBe('AD');
    expect($(c, '.wTH .off .m').textContent).toBe('HOST CAMERA');
    expect($(c, '.wTH .nmp .k').textContent).toBe('HOST');
    expect($(c, '.wTH .nmp .t').textContent).toBe('@amdonatusprince');
    expect($$(c, '.wTH > .wvu > i')).toHaveLength(5);
    expect($(c, '.wIv > .wtile.wTG').innerHTML).toBe('<div class="in" style="position: absolute; inset: 0px;"></div><div class="nmp"><div class="k"></div><div class="t"></div></div><div class="wvu"><i></i><i></i><i></i><i></i><i></i></div>');
    expect($(c, '.wIv > .wIvL3').innerHTML).toBe('<div class="wIvRes"></div><div class="wIvWho"><div class="n"></div><div class="l"></div></div><div class="wIvSt"></div>');
    expect($(c, '.wIv > .wAsk').innerHTML).toBe('<div class="k">THE HOST ASKS</div><div class="q"></div>');
    expect($(c, '.wNext').innerHTML).toBe('<div class="k">UP NEXT · AFTER THE BREAK</div><div class="t"></div><div class="row"></div><div class="f"></div>');
    expect($(c, '.wBar').innerHTML).toBe('<div class="rules"><span>RULES</span>2-MIN ROUNDS / 50× MAX / RANKED ON RISK</div><div class="rt"><div class="s">PAPER · SIMULATED PRICES</div><div class="b"></div></div>');
    const x = $(c, 'button.wexit.wExit');
    expect(x.getAttribute('aria-label')).toBe('Exit full screen');
    expect(x.hidden).toBe(true);
    expect($(x, 'svg.ic').getAttribute('width')).toBe('16');
    // a seat cell with a camera
    const cell = $(c, '.wCells > div.a.wcell.tap');
    expect(cell.dataset.id).toBe('zuby');
    expect($(cell, '.cam > img').getAttribute('src')).toContain('zuby-cam');
    expect($(cell, '.cam').innerHTML.replace(/<img[^>]*>/, '')).toBe('<div class="rk"></div><div class="rec"><i></i>LIVE</div><div class="out">OUT</div>');
    expect($(cell, '.nm').innerHTML).toBe('<span>@</span>ZUBY');
    expect($(cell, '.pl').innerHTML).toBe('<b class="pn"></b><span class="wpos"></span>');
    expect($(cell, '.hit')).toBeTruthy();
  });
  it('SeatCell shows initials without a camera, says YOU for your seat, and reports taps', () => {
    const base = WATCH.shows[0].S.lineup[1];
    const you = { ...base, id: 'you', name: 'YOU', ini: 'YU', you: true, col: COL.volt } as Trader;
    const onPick = vi.fn();
    const { container: c } = render(<TestProvider><SeatCell seat={base} onPick={onPick} /><SeatCell seat={you} /></TestProvider>);
    const [a, b] = $$(c, '.wcell');
    expect($(a, '.cam > .wfeed').textContent).toBe('AL');
    expect($(a, '.cam > .wfeed').style.color).toBe('rgb(185, 188, 196)');
    expect($(a, '.nm').textContent).toBe('@ALPHAR');
    expect($(b, '.nm').textContent).toBe('@YOU');
    fireEvent.click(a);
    expect(onPick).toHaveBeenCalledWith('alphar');
    fireEvent.click(b);                                     // no handler: nothing happens
  });
  it('LeaderSpotlight and ExitFullScreen call through', () => {
    const onCopy = vi.fn(), onExit = vi.fn();
    const { container: c } = render(<TestProvider><LeaderSpotlight onCopy={onCopy} /><ExitFullScreen onExit={onExit} /></TestProvider>);
    fireEvent.click($(c, '.wCta'));
    fireEvent.click($(c, '.wexit'));
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('LiveStage', () => {
  it('mounts for a show with every layer class inside .wst, in the prototype\'s order', () => {
    const show = WATCH.shows[0];
    const { container: c, unmount } = render(<TestProvider><LiveStage show={show} /></TestProvider>);
    const box = $(c, 'div.wbox');
    expect(box).toBeTruthy();
    expect(Array.from(box.children).map((e) => e.tagName.toLowerCase() + '.' + e.className)).toEqual(['canvas.whero wHero', 'div.wst P', 'button.wexit wExit', 'div.wpick wPick']);
    const wst = $(box, '.wst');
    expect(Array.from(wst.children).map((e) => e.classList[e.classList.length - 1])).toEqual(ORDER);
    STAGE_KEYS.forEach((k) => expect(box.querySelector('.' + k), k).toBeTruthy());
    STAGE_KEYS.filter((k) => !['wHero', 'wst', 'wExit', 'wPick'].includes(k)).forEach((k) => expect(wst.querySelector('.' + k), k).toBeTruthy());
    expect(collectStage(box)).not.toBeNull();
    expect(collectStage(document.createElement('div'))).toBeNull();
    expect(show.stage).toBeInstanceOf(StageRenderer);       // the renderer attached itself
    expect(show.page).toBeNull();                           // no .wpage around a bare stage
    expect($(box, '.wTH .off .c').textContent).toBe('AD');
    expect($(box, '.wBar .rules').textContent).toBe('RULES2-MIN ROUNDS / 50× MAX / RANKED ON RISK');
    expect($$(box, '.wcell')).toHaveLength(0);              // cells come with the first painted frame
    expect($(box, '.wpick').hidden).toBe(true);
    unmount();
    expect(show.stage).toBeNull();
  });
  it('does not paint while the show is off screen, then seat cells appear after a frame', async () => {
    const show = WATCH.shows[0];
    const { container: c } = render(<TestProvider><LiveStage show={show} /></TestProvider>);
    await flush(60);
    expect($$(c, '.wcell')).toHaveLength(0);                // the Trade view is showing
    expect($(c, '.wBug .wd').textContent).toBe('');
    act(() => { go('live'); show.setInView(true); });
    await flush(80);
    const cells = $$(c, '.wCells > .a.wcell.tap');
    expect(cells.map((e) => e.dataset.id)).toEqual(show.alive().map((t) => t.id));
    expect(cells).toHaveLength(4);
    expect(cells.map((e) => $(e, '.nm').textContent)).toEqual(show.alive().map((t) => '@' + t.name));
    await flush(60);                                        // the next frames paint into them
    cells.forEach((e) => { expect($(e, '.pn').textContent).not.toBe(''); expect($(e, '.rk').textContent).not.toBe(''); expect(e.style.left).toMatch(/px$/); });
    expect($(c, '.wBug .wd').textContent).toBe('The Bout');
    expect($(c, '.wBug .ws').textContent).toBe(`BOUT ${show.S.bout} · PAPER MONEY`);
    expect($(c, '.wWatch').textContent).toMatch(/^[\d,]+ WATCHING$/);
    expect($(c, '.wClock .l').textContent).toMatch(/^(ROUND \d OF 3 · (ENDS IN|OVER)|BREAK · )/);
    expect($(c, '.wClock .d svg')).toBeTruthy();            // the LED clock
    expect($(c, '.wSrc .w').textContent).toMatch(/^@.+ SCREEN$/);
    expect($(c, '.wSrc .m').textContent).toMatch(/-PERP .+% · 1m · PAPER$/);
    expect($(c, '.wNp .h').textContent).toMatch(/^@/);
    expect($(c, '.wNp .ring .wvu')).toBeTruthy();
  });
  it('paints the round in progress: the pot, the name tag, an alert, the copy lower third, the race', async () => {
    const show = WATCH.shows[0], S = show.S;
    const copy = vi.spyOn(show, 'copyLeader').mockImplementation(() => {});
    const { container: c } = mountStage(show);
    show.jump(40);
    S.lineup.forEach((t, i) => { t.pos = { pair: t.pair, side: i % 2 ? 'short' : 'long', lev: 10, notional: 100000, entry: PAIRS.find((p) => p.s === t.pair)!.price, t: 10 }; t.hist = [[5, 0], [20, 40 * (i + 1)], [39, 90 * (i + 1)]]; });
    S.cues.cuts = [[0, 'zuby']];
    S.cues.alerts = [{ t: 39, e: 43, tag: 'LEAD CHANGE', c: COL.volt, x: '@ZUBY TAKES #1 FROM @CHEN' }];
    S.cues.cta = [38, 44]; S.cues.ctaId = 'zuby';
    S.cues.race = [38, 46];
    await frame(show);
    expect($(c, '.wPot .lb').textContent).toBe('In the market');
    expect($(c, '.wPot .v').textContent).toBe('$400.0K');
    expect($(c, '.wSrc .w').innerHTML).toBe('<span class="at">@</span>ZUBY’S SCREEN');
    expect($(c, '.wNp .h').textContent).toMatch(/^@ZUBYBTC-PERP .* · 1m · PAPER$/);   // the phone tag before the chart has a price to ride
    expect($(c, '.wNp .ring img').getAttribute('src')).toContain('zuby-cam');
    expect($(c, '.wNp .ring').style.borderColor).toBe('rgb(215, 240, 74)');
    expect($(c, '.wAlert .tg').textContent).toBe('LEAD CHANGE');
    expect($(c, '.wAlert .tg').style.background).toBe('rgb(215, 240, 74)');
    expect($(c, '.wAlert .tx').textContent).toBe('@ZUBY TAKES #1 FROM @CHEN');
    expect(Number($(c, '.wAlert').style.opacity)).toBe(1);
    expect($(c, '.wCta .a1').textContent).toBe('Copy @zuby');
    expect($(c, '.wCta .a2').textContent).toMatch(/^LONG BTC 10× · \d+ COPYING · /);
    expect($(c, '.wCta .av img').getAttribute('src')).toContain('zuby-face');
    expect($(c, '.wCta').style.pointerEvents).toBe('auto');
    fireEvent.click($(c, '.wCta'));
    expect(copy).toHaveBeenCalledTimes(1);
    expect($(c, '.wRace .pt').textContent).toBe(`The race, round ${S.round}`);
    const svg = $(c, '.wRaceSvg');
    expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['1000', '1000']);     // the P layout's panel
    expect(svg.querySelectorAll('polyline')).toHaveLength(4);
    expect(svg.querySelectorAll('circle')).toHaveLength(4);
    expect(svg.textContent).toContain('@ZUBY');
    expect(svg.textContent).toContain('+$90');
    const cells = $$(c, '.wcell');
    expect($(cells[0], '.wpos').textContent).toBe('▲BTC 10×');
    expect($(cells[1], '.wpos').textContent).toBe('▼SOL 10×');
    expect($(cells[0], '.rk').textContent).toBe('1 · LEAD');
    expect($(cells[0], '.rk').style.background).toBe('rgb(215, 240, 74)');
    expect($(cells[1], '.rk').textContent).toBe('2');
    expect($(c, '.wAir').style.width).toMatch(/px$/);       // the ON SCREEN frame is on the tape
    copy.mockRestore();
  });
  it('paints the aftermath: standings on Edge, the winner card, the winner\'s chair and up next', async () => {
    const show = WATCH.shows[2], S = show.S;
    const { container: c } = mountStage(show);
    show.jump(show.T_BELL + 2);
    await frame(show);                                      // the frame rings the bell
    expect(S.cues.bellDone).toBe(true);
    const rows = $$(c, '.wRows > .wsrow');
    expect(rows).toHaveLength(show.alive().length + 1);     // every seat, then Zuby's ghost
    expect(rows[rows.length - 1].classList.contains('gh')).toBe(true);
    expect($(rows[rows.length - 1], '.h').textContent).toBe('ZUBY AI · GHOST');
    expect($(rows[rows.length - 1], '.dd').textContent).toMatch(/^WOULD BE #\d · (LONG|SHORT) BTC 10×$/);
    expect($(rows[0], '.bt').textContent).toBe('BELT');
    expect($(rows[0], '.h').textContent).toBe(show.nm((S.cues.rows as Trader[])[0]));
    expect($(rows[0], '.dd').textContent).toMatch(/^DD \d+\.\d%/);
    expect($(c, '.wStand .pt').textContent).toBe(S.cues.final ? `Round ${S.round} · final standings` : `Round ${S.round} standings`);
    expect($(c, '.wClock .l').textContent).toBe(`ROUND ${S.round} OF 3 · OVER`);
    expect($(c, '.wPot .lb').textContent).toBe(S.cues.final ? 'Takes the belt' : `Round ${S.round} belt`);
    expect($(c, '.wPot .v').textContent).toBe(show.nm(show.T(S.cues.final ? S.cues.champ : S.cues.winner) as Trader));
    // the winner card
    show.jump(show.T_BELL + 6);
    await frame(show);
    const w = show.T(S.cues.winner) as Trader;
    expect($(c, '.wWin .nm').textContent).toBe(show.nm(w));
    expect($(c, '.wWin .k').textContent).toMatch(/^WINS (ROUND \d|THE BOUT) · TAKES THE BELT$/);
    expect($$(c, '.wWin .st .c .l').map((e) => e.textContent)).toEqual(['EDGE', 'P&L', 'DRAWDOWN']);
    expect(['TOP SCORE AND TOP P&L', 'WON ON RISK, NOT ON SIZE']).toContain($(c, '.wWin .pill span').textContent);
    expect(Number($(c, '.wWin').style.opacity)).toBeGreaterThan(0);
    // the winner's chair
    show.jump(show.AFT + 3);
    await frame(show);
    expect($(c, '.wBump .k').textContent).toBe(`ROUND ${S.round} · OVER`);
    expect($(c, '.wIv .kick').textContent).toBe('AFTER THE BELL · THE WINNER');
    expect($(c, '.wIv .ttl').textContent).toBe('The winner’s chair');
    expect($(c, '.wTG .nmp .k').textContent).toBe('WINNER');
    expect($(c, '.wTG .nmp .t').textContent).toBe('@' + w.name.toLowerCase());
    expect($(c, '.wTG .in .off .m').textContent).toBe('CAMERA OFF · VOICE ONLY');
    expect(['ADVANCES', 'TAKES THE BELT']).toContain($(c, '.wIvRes').textContent);
    expect($(c, '.wIvWho .l').textContent).toMatch(new RegExp(`^WON ROUND ${S.round} ON EDGE · `));
    expect($$(c, '.wIvSt .c .l').map((e) => e.textContent)).toEqual(['EDGE', 'P&L', 'DRAWDOWN', 'BEST TRADE']);
    expect($(c, '.wAsk .q').textContent).toMatch(/^Why /);
    expect($(c, '.wClock .l').textContent).toMatch(/^BREAK · /);
    expect(Number($(c, '.wStudio').style.opacity)).toBe(1);
    // up next
    show.jump(show.AFT_END - 3);
    await frame(show);
    expect(Number($(c, '.wNext').style.opacity)).toBe(1);
    expect($(c, '.wNext .t').textContent).toMatch(S.cues.final ? /^A new bout · round 1$/ : new RegExp(`^Round ${S.round + 1}`));
    expect($$(c, '.wNext .row .p').length).toBeGreaterThan(0);
    expect($(c, '.wNext .f').textContent).toMatch(S.cues.final ? /^3 NEW CHALLENGERS · 2-MIN ROUNDS · GUARDRAIL 15%$/ : /TRADERS · 2-MIN ROUND · SCORES CARRY OVER$/);
    // and the next round starts on a frame
    const r0 = S.round, b0 = S.bout;
    show.jump(show.AFT_END + .1);
    await frame(show);
    expect(S.round !== r0 || S.bout !== b0).toBe(true);
    expect($$(c, '.wcell').map((e) => e.dataset.id)).toEqual(show.alive().map((t) => t.id));
  });
  it('lays the stage out: P on the phone, L on wide layouts, L in full screen', () => {
    const show = WATCH.shows[1];
    const { container: c } = render(<TestProvider><LiveStage show={show} /></TestProvider>);
    const box = $(c, '.wbox'), wst = $(c, '.wst'), hero = $(c, '.wHero'), stage = show.stage as StageRenderer;
    show.layout();                                          // no size yet: nothing changes
    expect(wst.className).toBe('wst P');
    size(box, 390, 690);
    show.layout();
    const s = 390 / 1080, H = 690 / s;
    expect(wst.className).toBe('wst P lo2');
    expect(stage.LAY).toBe('P');
    expect(stage.scale).toBeCloseTo(s);
    expect(parseFloat(wst.style.height)).toBeCloseTo(H, 1);
    expect(parseFloat(wst.style.getPropertyValue('--H'))).toBeCloseTo(H, 1);
    expect(wst.style.transform).toMatch(/^translate\(0px(, ?0px)?\) scale\(0\.361\d*\)$/);   // jsdom normalises the string
    expect(parseFloat(hero.style.top)).toBeCloseTo(196 * s, 1);          // the chart starts under the top band
    expect(parseFloat(hero.style.width)).toBeCloseTo(390, 1);
    expect(parseFloat(hero.style.height)).toBeCloseTo((H - 196 - 300) * s, 1);   // and leaves 300 for the seat cells
    expect(stage.heroR).toEqual({ x: 0, y: 196, w: 1080, h: H - 196 - 300 });
    expect(stage.hero.horiz).toBe(true);
    expect($(c, '.wexit').hidden).toBe(true);
    // a short box: the stage never gets shorter than 1700
    size(box, 390, 500); show.layout();
    expect(wst.style.height).toBe('1700px');
    expect(stage.scale).toBeCloseTo(500 / 1700);
    // wide: the stage keeps its 1920 width and grows taller, the chart takes the extra height
    act(() => applyMode(1440, 900));
    size(box, 976, 836); show.layout();
    expect(wst.className).toBe('wst L X');
    expect(stage.LAY).toBe('L');
    expect(stage.scale).toBeCloseTo(976 / 1920);
    expect(wst.style.height).toBe('1620px');
    expect(wst.style.getPropertyValue('--dH')).toBe('540px');
    expect(stage.heroR).toEqual({ x: 0, y: 196, w: 1920, h: 790 + 540 });
    // full screen: plain 16:9
    size(box, 1440, 900);
    act(() => show.setFull(true));
    expect(wst.className).toBe('wst L');
    expect(wst.style.height).toBe('');
    expect(stage.scale).toBeCloseTo(.75);
    expect(wst.style.transform).toMatch(/^translate\(0px, ?45px\) scale\(0\.75\)$/);
    expect($(c, '.wexit').hidden).toBe(false);
    fireEvent.click($(c, '.wexit'));
    expect(show.full).toBe(false);
    expect($(c, '.wexit').hidden).toBe(true);
    // full screen on a phone held upright: the broadcast is turned on its side
    act(() => applyMode(390, 844));
    size(box, 390, 844);
    act(() => show.setFull(true));
    expect(wst.className).toBe('wst L');
    expect(wst.style.transform).toMatch(/rotate\(90deg\)/);
    expect(hero.style.transform).toBe('rotate(90deg)');
    act(() => show.setFull(false));
    expect(wst.className).toBe('wst P lo2');
    expect(hero.style.transform).toBe('none');
  });
  it('backing a trader: the pick hint shows while picking and a tapped cell is backed', async () => {
    const show = WATCH.shows[3];
    const { container: c } = mountStage(show);
    await frame(show);
    const pick = $(c, '.wpick.wPick');
    expect(pick.hidden).toBe(true);
    act(() => { show.S.picking = true; show.ctl(); });
    expect(pick.hidden).toBe(false);
    expect(pick.textContent).toBe('Tap a trader on the tape to back them for this bout.');
    expect($(pick, 'button.xb').getAttribute('aria-label')).toBe('Cancel');
    await frame(show);
    const cell = $$(c, '.wcell')[1], id = cell.dataset.id as string;
    expect(cell.style.boxShadow).toMatch(/0(px)? 0(px)? 0(px)? 3px/);     // every backable cell is ringed
    act(() => { fireEvent.click(cell); });
    expect(show.S.backed).toBe(id);
    expect(show.S.picking).toBe(false);
    expect(UI.toast).toBe(`You're backing @${id} this bout`);
    expect(pick.hidden).toBe(true);
    await frame(show);
    expect(cell.style.boxShadow).toContain('inset');
    act(() => { show.S.picking = true; show.ctl(); });
    act(() => { fireEvent.click($(pick, 'button.xb')); });
    expect(show.S.picking).toBe(false);
    expect(pick.hidden).toBe(true);
  });
});

describe('renderer helpers', () => {
  it('camHTML and avHTML', () => {
    const [z, a] = WATCH.shows[0].S.lineup;
    expect(camHTML(z)).toMatch(/^<img src=".*zuby-cam\.jpg" alt="">$/);
    expect(camHTML(a)).toBe('<div class="wfeed" style="color:#B9BCC4">AL</div>');
    expect(avHTML(z)).toMatch(/^<img src=".*zuby-face\.jpg" alt="">$/);
    expect(avHTML({ ...a, still: 'bigdaddy' })).toMatch(/bigdaddy\.jpg/);
    expect(avHTML(a)).toBe('<span style="color:#B9BCC4">AL</span>');
  });
  it('vuDraw and eqDraw move the bars only while on', () => {
    const el = document.createElement('div');
    el.innerHTML = '<i></i><i></i><i></i>';
    vuDraw(el, false, 1, 0, 20);
    expect(Array.from(el.children).map((b) => (b as HTMLElement).style.height)).toEqual(['3px', '3px', '3px']);
    expect(el.classList.contains('on')).toBe(false);
    vuDraw(el, true, 1.37, 7, 20);
    Array.from(el.children).forEach((b) => { const h = parseFloat((b as HTMLElement).style.height); expect(h).toBeGreaterThanOrEqual(3); expect(h).toBeLessThanOrEqual(20); });
    expect((el.children[0] as HTMLElement).style.background).toBe('rgb(215, 240, 74)');
    expect(el.classList.contains('on')).toBe(true);
    eqDraw(el, false, 1, 0);
    expect((el.children[0] as HTMLElement).style.height).toBe('12%');
    eqDraw(el, true, 1.37, 2);
    expect(parseFloat((el.children[0] as HTMLElement).style.height)).toBeGreaterThanOrEqual(18);
    vuDraw(null, true, 0, 0, 1); eqDraw(null, true, 0, 0);    // no element: nothing to do
  });
});

describe('StageControls', () => {
  it('renders the phone row: chat ticker, Panta, and the 16:9 button', () => {
    const show = WATCH.shows[0];
    const { container: c } = render(<TestProvider><StageControls show={show} /></TestProvider>);
    const ctl = $(c, 'div.wctl');
    expect(ctl).toBeTruthy();
    expect(Array.from(ctl.children).map((e) => e.getAttribute('data-a'))).toEqual(['chat', 'pred', 'full']);
    expect($(ctl, 'button.wchat[data-a="chat"] .t')).toBeTruthy();
    expect($(ctl, 'button.btn.ghost.wpred[data-a="pred"]').textContent).toMatch(/^Panta/);
    const full = $(ctl, 'button.btn.quiet.icon[data-a="full"]');
    expect(full.getAttribute('aria-label')).toBe('Watch in 16:9');
    expect($(full, 'svg.ic').getAttribute('width')).toBe('16');
    expect($(ctl, '.wshows')).toBeNull();
    expect($(ctl, '[data-a="screen"]')).toBeNull();
    act(() => { fireEvent.click(full); });
    expect(show.full).toBe(true);
    expect(UI.view).toBe('live');
    act(() => show.setFull(false));
  });
  it('renders the show chips on the widest layout', () => {
    const show = WATCH.shows[1];
    const { container: c } = render(<TestProvider wide><StageControls show={show} /></TestProvider>);
    expect($(c, '.wctl .wshows')).toBeNull();
    act(() => applyMode(1440, 900));
    const chips = $$(c, '.wctl > .wshows > button[data-a="show"]');
    expect(chips.map((b) => b.textContent)).toEqual(['The Bout', 'Meme Hour', 'Majors Only', 'Rookie Night']);
    expect(chips.map((b) => b.dataset.k)).toEqual(['0', '1', '2', '3']);
    expect(chips.map((b) => b.className)).toEqual(['', 'on', '', '']);
    chips.forEach((b) => expect(b.firstElementChild?.tagName).toBe('I'));
    expect($(c, '.wctl .wchat')).toBeNull();
    expect($(c, '.wctl > .wshows + button[data-a="full"]')).toBeTruthy();
    const showMe = vi.spyOn(WATCH.shows[2], 'showMe').mockImplementation(() => {});
    fireEvent.click(chips[2]);
    expect(showMe).toHaveBeenCalledTimes(1);
    showMe.mockRestore();
    act(() => applyMode(900, 700));                         // the rail layout has the chat row again
    expect($(c, '.wctl .wshows')).toBeNull();
    expect($(c, '.wctl .wchat')).toBeTruthy();
  });
  it('ShowChips lights the chip of its own show', () => {
    const { container: c } = render(<TestProvider><ShowChips show={WATCH.shows[3]} /></TestProvider>);
    expect($$(c, '.wshows button').map((b) => b.className)).toEqual(['', '', '', 'on']);
  });
  it('shows "Your screen" while you are seated in this show', () => {
    const show = WATCH.shows[2];
    const { container: c } = render(<TestProvider><StageControls show={show} /></TestProvider>);
    const you = { ...show.S.lineup[0], id: 'you', name: 'YOU', you: true, manual: true, out: false } as Trader;
    show.S.lineup.push(you);
    act(() => { emit('bout'); });
    expect($(c, '[data-a="screen"]')).toBeNull();           // a seat is not enough: the bout must be yours
    act(() => { BOUT.on = true; BOUT.show = show; emit('bout'); });
    const b = $(c, '.wctl > button.btn[data-a="screen"]');
    expect(b.textContent).toBe('Your screen');
    expect(b.style.flex).toBe('0 0 auto');
    expect(b).toBe($(c, '.wctl').firstElementChild);
    act(() => { go('live'); });
    act(() => { fireEvent.click(b); });
    expect(UI.view).toBe('trade');
    act(() => { you.out = true; emit('live'); });
    expect($(c, '[data-a="screen"]')).toBeNull();           // tapped out: no screen to go to
    show.S.lineup.pop();
  });
  it('PickHint is hidden until you are picking', () => {
    const show = WATCH.shows[0];
    const { container: c } = render(<TestProvider><PickHint show={show} /></TestProvider>);
    expect($(c, '.wpick').hidden).toBe(true);
    expect($(c, '.wpick').children).toHaveLength(0);
    act(() => { show.S.picking = true; emit('live'); });
    expect($(c, '.wpick').hidden).toBe(false);
    expect($(c, '.wpick > span b').textContent).toBe('back');
    expect($(c, '.wpick > span.sp')).toBeTruthy();
  });
});

describe('LiveView', () => {
  it('renders one page per show, with the stage, the controls, the swipe hint and the dots', () => {
    const { container: c } = render(<TestProvider><LiveView /></TestProvider>);
    const v = $(c, 'section#vLive.view');
    expect(v).toBeTruthy();
    expect(v.classList.contains('on')).toBe(false);         // Trade is showing
    const feed = $(v, 'div#wScroll.wscroll');
    expect(feed).toBe(v.firstElementChild);
    expect(WATCH.feed).toBe(feed);
    const pages = $$(feed, ':scope > section.wpage');
    expect(pages).toHaveLength(4);
    expect(pages.map((p) => p.dataset.i)).toEqual(['0', '1', '2', '3']);
    pages.forEach((p, i) => {
      expect(p.className).toBe('wpage');
      expect(p.children[0].className).toBe('wbox');
      expect(p.children[1].className).toBe('wctl');
      expect(p.children).toHaveLength(i === 0 ? 3 : 2);
      expect(WATCH.shows[i].page).toBe(p);                  // each show knows its page
    });
    const sw = $(pages[0], ':scope > .wswipe');
    expect(sw.textContent).toBe('Swipe for 3 more live shows');
    expect(sw.className).toBe('wswipe');
    expect($(sw, 'svg.ic').getAttribute('width')).toBe('14');
    const dots = $(v, ':scope > .wdots');
    expect(dots.getAttribute('aria-hidden')).toBe('true');
    expect(dots.children).toHaveLength(4);
    expect(dots).toBe(v.lastElementChild);
    act(() => { go('live'); });
    expect(v.className).toBe('view on');
    act(() => { go('you'); });
    expect(v.className).toBe('view');
  });
  it('the pager tells the shows and the registry which page is in view', () => {
    type Cb = (es: { target: Element; intersectionRatio: number }[]) => void;
    const made: { cb: Cb; seen: Element[]; opts: IntersectionObserverInit }[] = [];
    const Real = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver: unknown }).IntersectionObserver = class {
      seen: Element[] = [];
      constructor(cb: Cb, opts: IntersectionObserverInit) { made.push({ cb, seen: this.seen, opts }); }
      observe(e: Element) { this.seen.push(e); }
      unobserve() {}
      disconnect() {}
    };
    try {
      const { container: c } = render(<TestProvider><LiveView /></TestProvider>);
      act(() => { go('live'); });
      const pages = $$(c, '.wpage'), dots = (): string[] => $$(c, '.wdots i').map((d) => d.className);
      const io = made[made.length - 1];
      expect(io.seen).toEqual(pages);
      expect(io.opts.root).toBe($(c, '#wScroll'));
      expect(io.opts.threshold).toEqual([0, .01, .25, .5, .75, .99, 1]);
      expect(dots()).toEqual(['', '', '', '']);
      const shown: unknown[] = []; const off = on('show', (s: unknown) => shown.push(s));
      act(() => io.cb([{ target: pages[0], intersectionRatio: 1 }]));
      expect(WATCH.shows.map((s) => s.inView)).toEqual([true, false, false, false]);
      expect(dots()).toEqual(['on', '', '', '']);
      expect($(c, '.wswipe').className).toBe('wswipe');
      expect(shown).toEqual([]);
      act(() => io.cb([{ target: pages[0], intersectionRatio: .4 }, { target: pages[1], intersectionRatio: .6 }]));     // mid-swipe
      expect(WATCH.shows.map((s) => s.inView)).toEqual([true, true, false, false]);
      expect(WATCH.index).toBe(1);
      expect(WATCH.cur()).toBe(WATCH.shows[1]);
      expect(shown).toEqual([WATCH.shows[1]]);
      expect(dots()).toEqual(['', 'on', '', '']);
      expect($(c, '.wswipe').className).toBe('wswipe gone');                // you found the other shows
      act(() => io.cb([{ target: pages[0], intersectionRatio: 0 }, { target: pages[1], intersectionRatio: 1 }]));
      expect(WATCH.shows.map((s) => s.inView)).toEqual([false, true, false, false]);
      act(() => io.cb([{ target: pages[0], intersectionRatio: 1 }, { target: pages[1], intersectionRatio: .01 }]));
      expect(WATCH.index).toBe(0);
      off();
    } finally {
      (globalThis as { IntersectionObserver: unknown }).IntersectionObserver = Real;
      WATCH.setCur(0);
    }
  });
  it('full screen puts `full` on the view and `cur` on the show\'s page', () => {
    const { container: c } = render(<TestProvider><LiveView /></TestProvider>);
    const v = $(c, '#vLive'), pages = $$(c, '.wpage');
    act(() => { fireEvent.click($(pages[1], '[data-a="full"]')); });
    expect(WATCH.shows[1].full).toBe(true);
    expect(v.className).toBe('view on full');
    expect(pages.map((p) => p.className)).toEqual(['wpage', 'wpage cur', 'wpage', 'wpage']);
    act(() => { fireEvent.click($(pages[1], '.wexit')); });
    expect(v.className).toBe('view on');
    expect(pages[1].className).toBe('wpage');
  });
  it('your own bout gets the first page while its room is live', () => {
    const { container: c } = render(<TestProvider><LiveView /></TestProvider>);
    const room = { pair: PAIRS[0], friends: [{ f: { h: 'ada.trades', n: 'Ada' }, st: 'joined', side: 'long' }], msg: '', t0: Date.now(), status: 'live', len: 60, rounds: 1, market: null, title: 'Your bout' } as Room;
    const first = $$(c, '.wpage')[0];
    act(() => { ST.room = room; emit('room'); });
    let pages = $$(c, '#wScroll > .wpage');
    expect(pages).toHaveLength(5);
    expect(pages[0].className).toBe('wpage priv');
    expect(pages[0].dataset.i).toBe('you');
    expect(pages.slice(1).map((p) => p.dataset.i)).toEqual(['0', '1', '2', '3']);
    expect(pages[1]).toBe(first);                           // the public pages are the same elements
    expect($(pages[0], '.wTH .nmp .t').textContent).toBe('@you');
    expect($(pages[0], '.wBar .rules').textContent).toBe('RULES1-MIN ROUNDS / 50× MAX / RANKED ON RISK');
    expect($(pages[0], '.wswipe')).toBeNull();
    expect($(pages[1], '.wswipe')).toBeTruthy();            // the hint stays on The Bout
    expect($$(c, '.wdots i')).toHaveLength(5);
    const P = WATCH.priv() as Show;
    expect(P.page).toBe(pages[0]);
    expect(SHOWS).toHaveLength(4);
    act(() => { ST.room = null; emit('room'); });
    pages = $$(c, '#wScroll > .wpage');
    expect(pages).toHaveLength(4);
    expect(pages[0]).toBe(first);
    expect(P.dead).toBe(true);
    expect(P.stage).toBeNull();                             // its stage was torn down
    expect($$(c, '.wdots i')).toHaveLength(4);
  });
  it('SwipeHint and PageDots', () => {
    const { container: c } = render(<TestProvider><SwipeHint gone /><PageDots count={3} cur={2} /></TestProvider>);
    expect($(c, '.wswipe').className).toBe('wswipe gone');
    expect($$(c, '.wdots i').map((d) => d.className)).toEqual(['', '', 'on']);
  });
});
