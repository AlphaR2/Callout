import fs from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { TestProvider, boot } from '../helpers';
import * as bouts from '@/callout/core/bouts';
import { CALLS, mkCall } from '@/callout/core/calls';
import { emit } from '@/callout/core/bus';
import { money, qtyFmt, sgnUsd, short } from '@/callout/core/format';
import { pairOf } from '@/callout/core/market';
import { openPos, pnl } from '@/callout/core/positions';
import * as share from '@/callout/core/share';
import { SET, ST } from '@/callout/core/state';
import { THREAD, kSay, note } from '@/callout/core/thread';
import * as ticket from '@/callout/core/ticket';
import * as trade from '@/callout/core/trade';
import { UI, applyMode, closeSheets, go } from '@/callout/core/ui';
import { ISEEN, YOU, openNotes, openSettings, setYouTab, unseen } from '@/callout/core/you';
import { NotesSheet } from '@/callout/shared/NotesSheet';
import { SettingsSheet } from '@/callout/shared/SettingsSheet';
import type { Position } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';
import { HistoryList } from '@/callout/you/HistoryList';
import { LibraryList } from '@/callout/you/LibraryList';
import { PositionRow } from '@/callout/you/PositionRow';
import { YouActions } from '@/callout/you/YouActions';
import { YouHeader } from '@/callout/you/YouHeader';
import { YouStats } from '@/callout/you/YouStats';
import { YouView } from '@/callout/you/YouView';
import { YourCalls } from '@/callout/you/YourCalls';

/* what the buttons hand over to other slices: watched here, not run */
const setTrade = vi.spyOn(trade, 'setTrade').mockImplementation(() => {});
const openAnalyst = vi.spyOn(trade, 'openAnalyst').mockImplementation(() => {});
const playCall = vi.spyOn(trade, 'playCall').mockImplementation(() => {});
const openTicket = vi.spyOn(ticket, 'openTicket').mockImplementation(() => {});
const openShare = vi.spyOn(share, 'openShare').mockImplementation(() => {});
const openBoutSetup = vi.spyOn(bouts, 'openBoutSetup').mockImplementation(() => {});
const boutCreate = vi.spyOn(bouts, 'boutCreate').mockImplementation(() => {});
vi.spyOn(bouts, 'boutBusy').mockReturnValue(false);
/* the liquidation rule as the prototype has it (core/ticket owns the real one): margin runs out at 1/leverage */
vi.spyOn(ticket, 'liqOf').mockImplementation((p: Position) => {
  const L = p.lev || 1, d = p.side === 'long' ? 1 : -1;
  if (L <= 1 && d > 0) return null;
  const liq = p.entry * (1 - d / L), px = p.pair.price;
  return { liq, pct: Math.max(0, (d > 0 ? px - liq : liq - px) / px * 100) };
});

/** The controls the crawler found on the phone You screen with the first position row open (crawl.json → you.positions → phone). */
const CRAWL = '/home/claude/handoff/inventory/crawl.json';
interface Control { sig: string; in: string }
const FALLBACK: Control[] = [
  { sig: 'button#yBell.xb.ybell', in: 'div#youPage.page > div.y-top' }, { sig: 'button#ySet.xb', in: 'div#youPage.page > div.y-top' },
  { sig: 'button#yEdge.yeg', in: 'div#youPage.page > div.ystat' }, { sig: 'button#ySeason.yeg', in: 'div#youPage.page > div.ystat' }, { sig: 'button#yCoins.yeg', in: 'div#youPage.page > div.ystat' },
  { sig: 'button#yBouts.ybout', in: 'div#youPage.page > div.yact' }, { sig: 'button#ySolo.btn.ghost', in: 'div#youPage.page > div.yact' }, { sig: 'button#yNew.btn', in: 'div#youPage.page > div.yact' },
  { sig: 'button[t]', in: 'div#youPage.page > div.seg' }, { sig: 'button[t]', in: 'div#youPage.page > div.seg' }, { sig: 'button[t]', in: 'div#youPage.page > div.seg' }, { sig: 'button[t]', in: 'div#youPage.page > div.seg' },
  { sig: 'button.ph[a]', in: 'div#youPage.page > div.pos.p8.long[id]' },
  { sig: 'button.btn.sm.ghost[a]', in: 'div.pos.p8.long[id] > div.pd > div.acts' }, { sig: 'button.btn.sm.ghost[a]', in: 'div.pos.p8.long[id] > div.pd > div.acts' },
  { sig: 'button.btn.sm.ghost[a]', in: 'div.pos.p8.long[id] > div.pd > div.acts' }, { sig: 'button.btn.sm.quiet[a]', in: 'div.pos.p8.long[id] > div.pd > div.acts' },
  { sig: 'button.ph[a]', in: 'div#youPage.page > div.pos.p8.long[id]' }, { sig: 'button.ph[a]', in: 'div#youPage.page > div.pos.p8.short[id]' },
];
function crawled(surface: string, mode: 'phone' | 'desktop'): Control[] | null {
  try { return (JSON.parse(fs.readFileSync(CRAWL, 'utf8'))[surface][mode].controls as Control[]).map((c) => ({ sig: c.sig, in: c.in })); } catch (e) { return null; }
}
/** A crawler signature as a CSS selector: `[a,i]` lists data attributes. */
const css = (sig: string): string => sig.replace(/\[([\w,-]+)\]/g, (_, a: string) => a.split(',').map((k) => `[data-${k}]`).join(''));
/** How many elements match each control signature inside its parent path; every one must be there at least as often as crawled. */
function expectControls(root: Element, controls: Control[]): void {
  const need = new Map<string, number>();
  controls.forEach((c) => { const sel = (c.in ? css(c.in) + ' > ' : '') + css(c.sig); need.set(sel, (need.get(sel) || 0) + 1); });
  need.forEach((n, sel) => { expect([sel, root.querySelectorAll(sel).length >= n]).toEqual([sel, true]); });
}

const txt = (el: Element | null): string => (el?.textContent || '').replace(/\s+/g, ' ').trim();
const q = (sel: string): HTMLElement => document.querySelector(sel) as HTMLElement;
const qa = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll(sel));
const click = (el: Element | null): void => { fireEvent.click(el as Element); };

/** The demo account as core/positions seeds it, so each test starts from the same three positions and three closed trades. */
let seedPos: Position[] = [], seedHist: typeof ST.history = [], seedCash = 0;

describe('You screen', () => {
  beforeAll(() => { boot(); seedPos = ST.positions.slice(); seedHist = ST.history.slice(); seedCash = ST.cash; });
  beforeEach(() => {
    ST.positions = seedPos.slice(); ST.history = seedHist.slice(); ST.cash = seedCash;
    ST.invites = []; ST.saved = []; ISEEN.clear(); YOU.tab = 'pos'; YOU.open.clear();
    for (let i = CALLS.length - 1; i >= 0; i--) if (CALLS[i].a === 'you') CALLS.splice(i, 1);
    applyMode(390, 844); closeSheets(); go('you'); UI.toast = '';
    [setTrade, openAnalyst, playCall, openTicket, openShare, openBoutSetup, boutCreate].forEach((s) => s.mockClear());
  });

  describe('YouView on the phone', () => {
    it('renders #vYou > #youPage and is on screen only on You', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const v = q('#vYou');
      expect(v.tagName).toBe('SECTION');
      expect(v.className).toBe('view on');
      expect(v.firstElementChild?.id).toBe('youPage');
      expect(v.firstElementChild?.className).toBe('page');
      expect(Array.from(q('#youPage').children).map((c) => c.className.trim().split(' ')[0])).toEqual(['y-top', 'ystat', 'yact', 'seg', 'pos', 'pos', 'pos']);
      act(() => go('trade'));
      expect(q('#vYou').className).toBe('view');
    });

    it('has every control the crawler found on the prototype', () => {
      render(<TestProvider><YouView /></TestProvider>);
      click(q('#youPage .pos.p8 .ph')); // the recipe opens the first row
      const fromFile = crawled('you.positions', 'phone');
      expect(FALLBACK.length).toBe(19);
      expectControls(document.body, FALLBACK);
      if (fromFile) expectControls(document.body, fromFile);
      /* and nothing but those: 12 fixed controls, 3 row headers, 4 actions on the open row */
      expect(qa('#youPage button').filter((b) => b.offsetParent !== undefined && !b.closest('.pos.p8:not(.open) .pd')).length).toBe(19);
    });

    it('the header shows the account, equity, open profit and the live count', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const up = ST.positions.reduce((s, p) => s + pnl(p).v, 0);
      expect(txt(q('.y-top .av.l.you'))).toBe('YU');
      expect(txt(q('.y-top .lbl'))).toBe('Paper account Paper');
      expect(q('.y-top .lbl .tag').className).toBe('tag q');
      expect(q('#yEq').className).toBe('eq');
      expect(txt(q('#yEq'))).toBe(money(ST.cash + 4400 + up));
      expect(txt(q('#ySub'))).toBe(`${sgnUsd(up)} open · 3 live`);
      expect(q('#ySub').className).toBe(up >= 0 ? 'up' : 'dn');
      expect(q('#yBell').getAttribute('aria-label')).toBe('Notifications');
      expect(q('#ySet').getAttribute('aria-label')).toBe('Settings');
    });

    it('the stat row has the three chips, then Vs Zuby and Listens', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const kids = Array.from(q('.ystat').children);
      expect(kids.map((k) => k.id || k.tagName)).toEqual(['yEdge', 'ySeason', 'yCoins', 'SPAN', 'SPAN']);
      expect(txt(kids[3])).toBe('Vs Zuby 0–0');
      expect(kids[3].querySelector('b')?.className).toBe('aiC');
      expect(txt(kids[4])).toBe('Listens 0');
    });

    it('tabs switch the list', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const tabs = qa('.seg [data-t]');
      expect(tabs.map((b) => [b.dataset.t, txt(b)])).toEqual([['pos', 'Positions'], ['calls', 'Calls'], ['hist', 'History'], ['lib', 'Library']]);
      expect(tabs.map((b) => b.className)).toEqual(['on', '', '', '']);
      expect(qa('#youPage .pos.p8').length).toBe(3);

      click(tabs[1]);
      expect(YOU.tab).toBe('calls');
      expect(qa('.seg [data-t]').map((b) => b.className)).toEqual(['', 'on', '', '']);
      expect(qa('#youPage .pos.p8').length).toBe(0);
      expect(txt(q('#youPage > .empty'))).toBe('No calls yet. After you open a trade you can say why. That recording becomes your call, and it gets graded.');

      click(qa('.seg [data-t]')[2]);
      expect(YOU.tab).toBe('hist');
      expect(qa('#youPage > .crow').length).toBe(3);

      click(qa('.seg [data-t]')[3]);
      expect(YOU.tab).toBe('lib');
      expect(qa('#youPage > .h-sec').map(txt)).toEqual(['Analysts you follow', 'Assets you follow']);

      click(qa('.seg [data-t]')[0]);
      expect(qa('#youPage .pos.p8').length).toBe(3);
    });

    it('the Bouts button swaps the bouts list in and out', () => {
      render(<TestProvider><YouView /></TestProvider>);
      expect(q('#yBouts').className.trim()).toBe('ybout');
      click(q('#yBouts'));
      expect(YOU.tab).toBe('bouts');
      expect(q('#yBouts').className).toBe('ybout on');
      expect(qa('.seg [data-t]').map((b) => b.className)).toEqual(['', '', '', '']); // no tab is lit
      expect(qa('#youPage .pos.p8').length).toBe(0);
      expect(qa('#youPage > .h-sec').map(txt).some((t) => t.startsWith('Results'))).toBe(true);
      click(q('#yBouts'));
      expect(YOU.tab).toBe('pos');
      expect(qa('#youPage .pos.p8').length).toBe(3);
    });

    it('Solo and New bout open the setup', () => {
      render(<TestProvider><YouView /></TestProvider>);
      click(q('#ySolo'));
      expect(openBoutSetup).toHaveBeenLastCalledWith('solo');
      click(q('#yNew'));
      expect(openBoutSetup).toHaveBeenLastCalledWith();
      expect(txt(q('#ySolo'))).toBe('Solo');
      expect(txt(q('#yNew'))).toBe('New bout');
      expect(txt(q('#yBouts .m b'))).toBe('Bouts');
    });

    it('the bell shows what you have not seen and opens the notifications', () => {
      openNotes(); closeSheets();
      render(<TestProvider><YouView /></TestProvider>);
      expect(q('#yBellN').hidden).toBe(true);
      act(() => { note('Target hit · +$40.00', 'Your Toncoin long closed at its target.', 'up'); });
      expect(q('#yBellN').hidden).toBe(false);
      expect(txt(q('#yBellN'))).toBe('1');
      act(() => { for (let i = 0; i < 11; i++) note('N' + i, 'x'); });
      expect(txt(q('#yBellN'))).toBe('9+');
      click(q('#yBell'));
      expect(UI.sheet).toBe('shNotes');
      expect(unseen()).toBe(0);
      expect(q('#yBellN').hidden).toBe(true);
    });

    it('the gear opens settings', () => {
      render(<TestProvider><YouView /></TestProvider>);
      click(q('#ySet'));
      expect(UI.sheet).toBe('shSettings');
    });

    it('follows the market: equity and the row numbers move on tick', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const btc = ST.positions[0], was = btc.pair.price;
      act(() => { btc.pair.price = btc.entry * 1.01; emit('tick'); });
      const row = q(`.pos.p8[data-id="${btc.id}"]`);
      expect(txt(row.querySelector('.pnlp.v'))).toBe('+$24.00');
      expect(txt(row.querySelector('.pc'))).toBe('+1.00%');
      expect(row.querySelector('.pnlp.v')?.className).toBe('pnlp v up');
      act(() => { btc.pair.price = btc.entry * .99; emit('tick'); });
      expect(txt(row.querySelector('.pnlp.v'))).toBe('−$24.00');
      expect(row.querySelector('.pnlp.v')?.className).toBe('pnlp v dn');
      expect(row.querySelector('.pc')?.className).toBe('pc dn');
      expect(txt(row.querySelector('.now'))).toBe(short(btc.pair.price));
      const up = ST.positions.reduce((s, p) => s + pnl(p).v, 0);
      expect(txt(q('#yEq'))).toBe(money(ST.cash + 4400 + up));
      btc.pair.price = was;
    });
  });

  describe('PositionRow', () => {
    it('shows the seeded BTC copy trade, closed until tapped', () => {
      const p = ST.positions[0];
      render(<TestProvider><PositionRow pos={p} /></TestProvider>);
      const row = q('.pos.p8');
      expect(row.className.trim()).toBe('pos p8 long');
      expect(row.dataset.id).toBe(String(p.id));
      const ph = row.querySelector('.ph') as HTMLElement;
      expect(ph.dataset.a).toBe('tog');
      expect(ph.getAttribute('aria-expanded')).toBe('false');
      expect(txt(ph.querySelector('.m b'))).toBe('BTC long');
      expect(txt(ph.querySelector('.sd'))).toBe('long');
      expect(txt(ph.querySelector('.liq'))).toBe('1× long · no liquidation');
      expect(ph.querySelector('.liq')?.className).toBe('liq');
      expect(Array.from(row.querySelector('.pd')?.children || []).map((c) => c.className.split(' ')[0])).toContain('ruler');
      expect(txt(row.querySelector('.pd .sub'))).toBe(`$2,400.00 · ${(2400 / p.entry).toPrecision(4)} BTC · from Chart Witch`);
      expect(qa('.kv > div').map((d) => txt(d.querySelector('small')))).toEqual(['Entry', 'Take', 'Stop', 'Now']);
      expect(qa('.kv > div b').map((b) => [txt(b), b.className])).toEqual([
        [short(p.entry), ''], [short(p.tp as number), 'up'], [short(p.sl as number), 'dn'], [short(p.pair.price), 'now'],
      ]);
      expect(qa('.acts [data-a]').map((b) => [b.dataset.a, txt(b), b.className])).toEqual([
        ['share', 'Share', 'btn sm ghost'], ['edit', 'Edit', 'btn sm ghost'], ['chart', 'Chart', 'btn sm ghost'], ['close', 'Close', 'btn sm quiet'],
      ]);
      click(ph);
      expect(q('.pos.p8').className).toBe('pos p8 long open');
      expect(q('.ph').getAttribute('aria-expanded')).toBe('true');
      expect(YOU.open.has(p.id)).toBe(true);
      click(q('.ph'));
      expect(q('.pos.p8').className.trim()).toBe('pos p8 long');
    });

    it('a position with no levels has no ruler, dashes for take and stop, and offers "Add stop"', () => {
      const sol = ST.positions[1];
      render(<TestProvider><PositionRow pos={sol} /></TestProvider>);
      expect(q('.pos.p8 .ruler')).toBeNull();
      expect(qa('.kv > div b').slice(1, 3).map((b) => [txt(b), b.className])).toEqual([['–', 'faint'], ['–', 'faint']]);
      expect(txt(q('[data-a="edit"]'))).toBe('Add stop');
      expect(txt(q('.pd .sub'))).toBe(`$800.00 · ${(800 / sol.entry).toPrecision(4)} SOL`);
    });

    it('a short shows how far liquidation is, and warns as it gets close', () => {
      const eth = ST.positions[2], was = eth.pair.price;
      render(<TestProvider><PositionRow pos={eth} /></TestProvider>);
      expect(q('.pos.p8').className.trim()).toBe('pos p8 short');
      const liq = eth.entry * 2;
      expect(txt(q('.liq'))).toBe(`Liquidation ${((liq - was) / was * 100).toFixed(1)}% away`);
      expect(q('.liq').className).toBe('liq');
      act(() => { eth.pair.price = liq / 1.1; emit('tick'); }); // 10% away
      expect(txt(q('.liq'))).toBe('Liquidation 10.0% away');
      expect(q('.liq').className).toBe('liq warn');
      act(() => { eth.pair.price = liq / 1.03; emit('tick'); }); // 3% away
      expect(q('.liq').className).toBe('liq dn');
      eth.pair.price = was;
    });

    it('shows leverage and a fade against Zuby in the header', () => {
      const ton = pairOf('TON') as Pair;
      const p = { ...ST.positions[1], id: 9001, pair: ton, lev: 10, tag: 'fade', from: 'Fading Zuby', qty: 8000 / ton.price, entry: ton.price } as Position;
      render(<TestProvider><PositionRow pos={p} /></TestProvider>);
      expect(qa('.ph .m b em').map((e) => [e.className, txt(e)])).toEqual([['sd', 'long'], ['lv', '10×'], ['lv ai', 'Fading Zuby']]);
      expect(txt(q('.pd .sub'))).toBe(`$800.00 · 10× · ${qtyFmt(8000 / ton.price, 'TON')}`); // a fade does not say "from"
    });

    it('Share, Edit and Chart hand over to their slices', () => {
      const p = ST.positions[0];
      render(<TestProvider><PositionRow pos={p} /></TestProvider>);
      click(q('[data-a="share"]'));
      expect(openShare).toHaveBeenCalledWith(p);
      click(q('[data-a="edit"]'));
      expect(openTicket).toHaveBeenCalledWith({ pair: p.pair, edit: p });
      click(q('[data-a="chart"]'));
      expect(setTrade).toHaveBeenCalledWith(p.pair, ST.tf);
      expect(UI.view).toBe('trade');
    });
  });

  describe('closing from the list', () => {
    it('a position row expands, and Close closes it: the cash comes back and the row is gone', () => {
      render(<TestProvider><YouView /></TestProvider>);
      const p = ST.positions[0], { v } = pnl(p), cash = ST.cash;
      const row = (): HTMLElement => q(`.pos.p8[data-id="${p.id}"]`);
      expect(row().classList.contains('open')).toBe(false);
      click(row().querySelector('.ph'));
      expect(row().classList.contains('open')).toBe(true);
      expect(qa('#youPage .pos.p8.open').length).toBe(1);
      click(row().querySelector('[data-a="close"]'));
      expect(row()).toBeNull();
      expect(qa('#youPage .pos.p8').length).toBe(2);
      expect(ST.positions).not.toContain(p);
      expect(ST.cash).toBeCloseTo(cash + 2400 + v, 6);
      expect(ST.cash).not.toBe(cash);
      expect(UI.toast.startsWith(`Closed BTC ${sgnUsd(v)}`)).toBe(true);
      expect(txt(q('#ySub')).endsWith('open · 2 live')).toBe(true);
      /* and it is at the top of History */
      click(q('.seg [data-t="hist"]'));
      expect(txt(q('#youPage > .crow .m b'))).toBe('BTC long');
      expect(txt(q('#youPage > .crow .m small')).startsWith('Closed by you · from Chart Witch · just now')).toBe(true);
    });

    it('with nothing open the list says where trades come from', () => {
      ST.positions = [];
      render(<TestProvider><YouView /></TestProvider>);
      expect(txt(q('#youPage > .empty'))).toBe('No live trades. Copy a call from the Feed, or open one on Trade.');
      expect(txt(q('#ySub'))).toBe('+$0.00 open · 0 live');
    });

    it('a new position shows up at the top', () => {
      render(<TestProvider><YouView /></TestProvider>);
      let p: Position | null = null;
      act(() => { p = openPos({ pair: pairOf('DOGE') as Pair, side: 'short', usd: 150, tpP: 2, slP: 1 }); });
      const rows = qa('#youPage .pos.p8');
      expect(rows.length).toBe(4);
      expect(rows[0].dataset.id).toBe(String((p as unknown as Position).id));
      expect(rows[0].className.trim()).toBe('pos p8 short');
    });
  });

  describe('YourCalls', () => {
    it('lists the calls you posted and plays one when tapped', () => {
      const btc = pairOf('BTC') as Pair;
      const c = mkCall({ a: 'you', pair: btc, side: 'long', tf: '1m', entry: btc.price / 1.01, tp: btc.price * 1.05, sl: btc.price * .95, t0: Date.now() - 5 * 6e4, text: 'Bitcoin is holding the level it broke out from.', mine: true });
      c.listens = 12; c.copies = 3;
      CALLS.unshift(c);
      render(<TestProvider><YourCalls /></TestProvider>);
      const b = q(`button.pos[data-c="${c.id}"]`);
      expect(b.className).toBe('pos long');
      expect(b.style.textAlign).toBe('left');
      expect(txt(b.querySelector('.h b'))).toBe('BTC/USDT');
      expect(txt(b.querySelector('.h .tag.long'))).toBe('LONG');
      expect(b.querySelector('.h .tag.q')?.textContent).toBe('Open');
      expect(txt(b.querySelector('.h .pnlp'))).toBe('+1.00%');
      expect(b.querySelectorAll('.vnote .wave i').length).toBe(40);
      expect(txt(b.querySelector('.vt'))).toBe('0:06'); // typed, 9 words: max(6, 9 × 0.42 + 2) seconds of captions
      expect(txt(b.querySelector('q'))).toBe('Bitcoin is holding the level it broke out from.');
      expect(txt(b.querySelector('.sub span')).startsWith('12 listens · 3 copies')).toBe(true);
      expect(txt(b.querySelector('.sub > span:last-child'))).toBe('5m ago');
      expect(b.querySelector('.sub > span:first-child .egv')).not.toBeNull(); // the call's Edge sits after the counts
      click(b);
      expect(playCall).toHaveBeenCalledWith(c);
      /* a settled call shows how it ended */
      act(() => { c.status = 'target'; c.result = 5; emit('callClosed', c); });
      expect(txt(q('.h .tag.lead'))).toBe('Target hit');
      act(() => { c.status = 'stopped'; c.result = -4; emit('callClosed', c); });
      expect(txt(q('.h .tag.out'))).toBe('Stopped');
      expect(txt(q('.h .pnlp'))).toBe('−4.00%');
      CALLS.splice(CALLS.indexOf(c), 1);
    });

    it('says what to do when you have none', () => {
      render(<TestProvider><YourCalls /></TestProvider>);
      expect(txt(q('.empty'))).toBe('No calls yet. After you open a trade you can say why. That recording becomes your call, and it gets graded.');
    });
  });

  describe('HistoryList', () => {
    it('shows the seeded rows: how each closed, where it came from, and what it made', () => {
      render(<TestProvider><HistoryList /></TestProvider>);
      const rows = qa('.crow');
      expect(rows.length).toBe(3);
      expect(rows.map((r) => txt(r.querySelector('.m b')))).toEqual(['DOGE long', 'PEPE short', 'TON long']);
      const small = rows.map((r) => txt(r.querySelector('.m small')));
      expect(small[0].startsWith('Target hit · from Luna K · 40m ago')).toBe(true);
      expect(small[1].startsWith('Stopped · 2h ago')).toBe(true);
      expect(small[2].startsWith('Closed by you · 5h ago')).toBe(true);
      expect(rows.map((r) => r.querySelector('.g')?.className)).toEqual(['g ok', 'g no', 'g ok']);
      expect(rows.map((r) => txt(r.querySelector('.r .pnlp')))).toEqual(ST.history.map((h) => sgnUsd(h.pnl)));
      expect(rows.map((r) => r.querySelector('.r .pnlp')?.className.trim())).toEqual(['pnlp up', 'pnlp dn', 'pnlp up']);
    });

    it('other ways of closing read "Closed"; an empty history says so', () => {
      ST.history = [{ ...seedHist[0], id: -9, why: 'bell', from: null }];
      const { unmount } = render(<TestProvider><HistoryList /></TestProvider>);
      expect(txt(q('.crow .m small')).startsWith('Closed · 40m ago')).toBe(true);
      unmount();
      ST.history = [];
      render(<TestProvider><HistoryList /></TestProvider>);
      expect(txt(q('.empty'))).toBe('Closed trades show up here.');
    });
  });

  describe('LibraryList', () => {
    it('lists the analyst and the markets you follow', () => {
      render(<TestProvider><LibraryList /></TestProvider>);
      expect(qa('.h-sec').map(txt)).toEqual(['Analysts you follow', 'Assets you follow']);
      expect(qa('.h-sec')[0].style.marginTop).toBe('4px');
      const an = q('button.crow[data-an="chart_witch"]');
      expect(txt(an.querySelector('.av.s'))).toBe('CW');
      expect(txt(an.querySelector('.m b'))).toBe('Chart Witch');
      expect(an.querySelector('.m b .vtick')).not.toBeNull();
      expect(txt(an.querySelector('.m small'))).toContain('max DD −');
      click(an);
      expect(openAnalyst).toHaveBeenCalledWith('chart_witch');
      const pr = qa('button.crow[data-pr]');
      expect(pr.map((b) => b.dataset.pr)).toEqual(['BTC', 'SOL']);
      expect(txt(pr[0].querySelector('.m'))).toBe('BTC/USDTBitcoin');
      expect(txt(pr[0].querySelector('.r .pnlp'))).toMatch(/^[+−]\d+\.\d\d%$/);
      click(pr[1]);
      expect(setTrade).toHaveBeenCalledWith(pairOf('SOL'), ST.tf);
      expect(UI.view).toBe('trade');
    });

    it('shows answers saved from Zuby, and removes one', () => {
      const m = kSay('I was right on BTC', 'I saw a rise of 0.40%.');
      ST.saved = [{ m, title: 'I was right on BTC', txt: 'I saw a rise of 0.40%.', t: Date.now() - 3 * 6e4, pair: 'BTC' }, { m: kSay('', 'x'), title: '', txt: 'A long answer with no title, so the first sixty characters stand in for it here.', t: Date.now(), pair: 'ETH' }];
      render(<TestProvider><LibraryList /></TestProvider>);
      expect(qa('.h-sec').map(txt)).toEqual(['Saved from Zuby', 'Analysts you follow', 'Assets you follow']);
      expect(qa('.h-sec')[0].style.marginTop).toBe('4px');
      expect(qa('.h-sec')[1].style.marginTop).toBe('');
      const rows = qa('.crow.zsv');
      expect(rows.length).toBe(2);
      expect(txt(rows[0].querySelector('.m b'))).toBe('I was right on BTC');
      expect(txt(rows[0].querySelector('.m small'))).toBe('BTC · 3m ago');
      expect(txt(rows[0].querySelector('.m q'))).toBe('I saw a rise of 0.40%.');
      expect(txt(rows[1].querySelector('.m b'))).toBe('A long answer with no title, so the first sixty characters s');
      expect(qa('[data-uns]').map((b) => b.dataset.uns)).toEqual(['0', '1']);
      click(q('[data-uns="0"]'));
      expect(ST.saved.length).toBe(1);
      expect(qa('.crow.zsv').length).toBe(1);
      click(q('[data-uns="0"]'));
      expect(qa('.h-sec').map(txt)).toEqual(['Analysts you follow', 'Assets you follow']);
    });

    it('says how to follow when you follow nothing', () => {
      const f = [...ST.follows], c = [...ST.coins];
      ST.follows.clear(); ST.coins.clear();
      render(<TestProvider><LibraryList /></TestProvider>);
      expect(qa('.empty').map(txt)).toEqual(['Follow an analyst from any call. Their new calls play first.', 'Star an asset in the picker on Trade.']);
      f.forEach((k) => ST.follows.add(k)); c.forEach((k) => ST.coins.add(k));
    });
  });

  describe('the pieces alone', () => {
    it('YouHeader says "Bout account · On air" while you are seated in a bout', () => {
      bouts.BOUT.on = true;
      render(<TestProvider><YouHeader /></TestProvider>);
      expect(txt(q('.y-top .lbl'))).toBe('Bout account On air');
      expect(q('.y-top .lbl .tag').className).toBe('tag live');
      bouts.BOUT.on = false;
    });

    it('YouStats and YouActions render their roots', () => {
      render(<TestProvider><YouStats /><YouActions /></TestProvider>);
      expect(q('.ystat')).not.toBeNull();
      expect(Array.from(q('.yact').children).map((c) => c.id)).toEqual(['yBouts', 'ySolo', 'yNew']);
      expect(q('#yBouts .sdot')).toBeNull();
    });
  });

  describe('wide layout', () => {
    it('renders .ygrid with every list side by side and no tabs', () => {
      applyMode(1440, 900);
      render(<TestProvider wide><YouView /></TestProvider>);
      expect(q('.seg')).toBeNull();
      const grid = q('#youPage > .ygrid');
      expect(grid).not.toBeNull();
      const cols = Array.from(grid.children);
      expect(cols.map((c) => c.className)).toEqual(['ycol', 'ycol']);
      expect(Array.from(cols[0].children).map((c) => c.tagName + '.' + c.className)).toEqual(['SECTION.ypanel wide2', 'DIV.yrow2']);
      expect(Array.from(cols[1].children).map((c) => c.tagName + '.' + c.className)).toEqual(['SECTION.ypanel', 'SECTION.ypanel']);
      expect(txt(q('.ypanel.wide2 > .h-sec'))).toBe('Positions · 3 live');
      expect(qa('.ypanel.wide2 > .pos.p8').length).toBe(3);
      const row2 = qa('.yrow2 > .ypanel');
      expect(txt(row2[0].querySelector('.h-sec'))).toBe('History');
      expect(row2[0].querySelectorAll(':scope > .crow').length).toBe(3);
      expect(qa('.yrow2 > .ypanel:last-child > .h-sec').map(txt)).toEqual(['Analysts you follow', 'Assets you follow']);
      expect(qa('.ycol:last-child > .ypanel > .h-sec:first-child').map(txt)).toEqual(['Bouts', 'Your calls']);
      expect(q('.ycol:last-child > .ypanel:last-child > .empty')).not.toBeNull();
      const fromFile = crawled('you.positions', 'desktop');
      if (fromFile) { click(q('.ypanel.wide2 .pos.p8 .ph')); expectControls(document.body, fromFile); }
    });

    it('the tab you were on does not matter on wide layouts', () => {
      applyMode(1440, 900);
      setYouTab('hist');
      render(<TestProvider wide><YouView /></TestProvider>);
      expect(qa('.ypanel.wide2 > .pos.p8').length).toBe(3);
    });
  });

  describe('NotesSheet', () => {
    it('is #shNotes, empty until opened, and says so when there is nothing', () => {
      render(<TestProvider><NotesSheet /></TestProvider>);
      const s = q('#shNotes');
      expect(s.classList.contains('sheet')).toBe(true);
      expect(s.classList.contains('on')).toBe(false);
      expect(s.children.length).toBe(0);
      const all = THREAD.splice(0); // with nothing in the thread and no invites
      act(() => openNotes());
      THREAD.push(...all);
      expect(txt(q('#shNotes .sh-h h2'))).toBe('NotificationsNothing new');
      expect(txt(q('#shNotes .sh-h h2 small'))).toBe('Nothing new');
      expect(Array.from(q('#shNotes .nt-l').children).map((c) => c.className)).toEqual(['empty']);
      expect(txt(q('#shNotes .nt-l .empty'))).toBe('Invites, fills, stops and results will show here.');
    });

    it('lists notes newest first with tone and time, and runs an action', () => {
      const open = vi.fn();
      note('Stopped · −$12.00', 'Your <b>Pepe</b> short closed at its stop.', 'dn');
      note('Ada is in your bout', '@ada.trades accepted your call-out.', 'live');
      note('BTC crossed 99,000', 'Your alert fired.', 'up', [{ label: 'Open chart', primary: true, fn: open }, { label: 'Dismiss' }]);
      render(<TestProvider><NotesSheet /></TestProvider>);
      act(() => openNotes());
      const s = q('#shNotes');
      expect(s.classList.contains('on')).toBe(true);
      expect(txt(s.querySelector('.sh-h h2'))).toBe('Notifications');
      expect(s.querySelector('.sh-h h2 small')).toBeNull();
      expect(s.querySelector('button.xb[data-x]')).not.toBeNull();
      expect(qa('#shNotes .nt-l > .h-sec').map(txt)).toEqual(['Recent']);
      const rows = qa('#shNotes .nt-l > .nt');
      expect(rows.slice(0, 3).map((r) => txt(r.querySelector('.m b')))).toEqual(['BTC crossed 99,000', 'Ada is in your bout', 'Stopped · −$12.00']);
      expect(rows.slice(0, 3).map((r) => r.querySelector('.g')?.className.trim())).toEqual(['g ok', 'g', 'g no']);
      expect(rows.slice(0, 3).map((r) => txt(r.querySelector('.m small')))).toEqual(['just now', 'just now', 'just now']);
      expect(rows[2].querySelector('.m p')?.innerHTML).toBe('Your <b>Pepe</b> short closed at its stop.');
      expect(rows[1].querySelector('.btns')).toBeNull();
      const btns = Array.from(rows[0].querySelectorAll<HTMLElement>('.m > .btns > button.btn.sm.ghost[data-na][data-ai]'));
      expect(btns.map((b) => [txt(b), b.dataset.ai])).toEqual([['Open chart', '0'], ['Dismiss', '1']]);
      const fromFile = crawled('notes.actions', 'phone');
      if (fromFile) expectControls(document.body, fromFile.filter((c) => !c.in.includes('.inv')));
      click(btns[0]);
      expect(open).toHaveBeenCalledTimes(1);
      expect(UI.sheet).toBeNull();
      expect(q('#shNotes').classList.contains('on')).toBe(false);
      expect(q('#shNotes').children.length).toBe(0);
    });

    it('lists bout invites first, with Accept and Decline', () => {
      const ada = { h: 'ada.trades', n: 'Ada' }, mike = { h: 'mike.eth', n: 'Mike' };
      ST.invites = [{ id: 31, f: ada, market: null, rounds: 1, msg: 'One round. You in?', t: Date.now() - 2 * 6e4 }, { id: 32, f: mike, market: 'ETH', rounds: 3, msg: '', t: Date.now() }];
      render(<TestProvider><NotesSheet /></TestProvider>);
      act(() => openNotes());
      expect(txt(q('#shNotes .nt-l > .h-sec'))).toBe('Bout invites');
      const inv = qa('#shNotes .nt.inv');
      expect(inv.length).toBe(2);
      expect(txt(inv[0].querySelector('.av.s'))).toBe('AD');
      expect(txt(inv[0].querySelector('.m b'))).toBe('@ada.trades called you out');
      expect(txt(inv[0].querySelector('.m small'))).toBe('Any market · 1 round · 2m ago');
      expect(txt(inv[0].querySelector('.m q'))).toBe('One round. You in?');
      expect(txt(inv[1].querySelector('.m small'))).toBe('ETH · 3 rounds · just now');
      expect(inv[1].querySelector('.m q')).toBeNull();
      const fromFile = crawled('you.notes', 'phone');
      if (fromFile) expectControls(document.body, fromFile);
      expect(Array.from(inv[0].querySelectorAll<HTMLElement>('.btns button')).map((b) => [b.className, b.dataset.n, b.dataset.i, txt(b)])).toEqual([
        ['btn sm quiet', 'no', '31', 'Decline'], ['btn sm ghost', 'yes', '31', 'Accept'],
      ]);
      click(inv[0].querySelector('[data-n="no"]'));
      expect(ST.invites.map((v) => v.id)).toEqual([32]);
      expect(qa('#shNotes .nt.inv').length).toBe(1);
      expect(UI.toast).toBe('Invite declined');
      click(q('#shNotes .nt.inv [data-n="yes"]'));
      expect(boutCreate).toHaveBeenCalledWith({ host: mike, friends: [mike], market: 'ETH', rounds: 3, delay: 15, msg: '' });
      expect(ST.invites).toEqual([]);
      expect(UI.sheet).toBeNull();
    });
  });

  describe('SettingsSheet', () => {
    it('is #shSettings with the four switches, the sound check and the reset', () => {
      render(<TestProvider><SettingsSheet /></TestProvider>);
      expect(q('#shSettings').children.length).toBe(0);
      act(() => openSettings());
      const s = q('#shSettings');
      expect(s.classList.contains('on')).toBe(true);
      expect(txt(s.querySelector('.sh-h h2'))).toBe('SettingsPaper account · simulated prices');
      const rows = qa('#shSettings > button.sw-row');
      expect(rows.map((b) => b.dataset.k || b.id)).toEqual(['voice', 'tick', 'kronos', 'vchart', 'setSnd', 'setReset']);
      expect(rows.map((b) => txt(b.querySelector('span')))).toEqual([
        'VoicesAnalysts and Zuby speak out loud', 'Scroll clickA click as each candle passes', 'Zuby on chartsShow the forecast when a chart opens',
        'Top-down chartTime runs down the screen instead of left to right', 'Sound checkPlays a short clip and reports what happened', 'Reset paper accountBack to $10,000 with no trades',
      ]);
      expect(rows.map((b) => !!b.querySelector('i.sw'))).toEqual([true, true, true, true, false, false]);
      const fromFile = crawled('you.settings', 'phone');
      if (fromFile) expectControls(document.body, fromFile.map((c) => ({ sig: c.sig, in: c.in || 'div#shSettings' })));
    });

    it('toggles SET.voice and shows it on the switch', () => {
      SET.voice = true;
      render(<TestProvider><SettingsSheet /></TestProvider>);
      act(() => openSettings());
      const sw = (): string => (q('[data-k="voice"] .sw').className.trim());
      expect(sw()).toBe('sw on');
      click(q('[data-k="voice"]'));
      expect(SET.voice).toBe(false);
      expect(sw()).toBe('sw');
      expect(JSON.parse(localStorage.getItem('v2_set') as string).voice).toBe(false);
      click(q('[data-k="voice"]'));
      expect(SET.voice).toBe(true);
      expect(sw()).toBe('sw on');
    });

    it('Reset puts the account back and closes the sheet; the You screen follows', () => {
      render(<TestProvider><YouView /><SettingsSheet /></TestProvider>);
      act(() => openSettings());
      click(q('#setReset'));
      expect(ST.cash).toBe(10000);
      expect(UI.sheet).toBeNull();
      expect(txt(q('#yEq'))).toBe('$10,000.00');
      expect(txt(q('#ySub'))).toBe('+$0.00 open · 0 live');
      expect(qa('#youPage .pos.p8').length).toBe(0);
    });

    it('Sound check reports what happened', async () => {
      render(<TestProvider><SettingsSheet /></TestProvider>);
      act(() => openSettings());
      await act(async () => { click(q('#setSnd')); await new Promise((r) => setTimeout(r, 0)); });
      expect(UI.toast).toBe("Playing through the audio element. If it's silent, check the ringer switch and volume.");
    });
  });
});
