import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoutInvite } from '@/callout/types/bouts';
import type { Position } from '@/callout/types/core';
import { boot } from '../helpers';

import * as bouts from '@/callout/core/bouts';
import { BOUT } from '@/callout/core/bouts';
import { on } from '@/callout/core/bus';
import { CALLS, mkCall } from '@/callout/core/calls';
import { pairOf } from '@/callout/core/market';
import { openPos, pnl } from '@/callout/core/positions';
import * as share from '@/callout/core/share';
import { SET, ST } from '@/callout/core/state';
import { THREAD, kSay, note } from '@/callout/core/thread';
import * as ticket from '@/callout/core/ticket';
import * as trade from '@/callout/core/trade';
import { UI, closeSheets, go, openSheet } from '@/callout/core/ui';
import * as you from '@/callout/core/you';
import {
  ISEEN, SET_ROWS, YOU, YOU_TABS, audienceTick, inviteAccept, inviteDecline, noteAct, notesAll, openNotes, openSettings,
  posChart, posClose, posEdit, posShare, posToggle, resetAccount, setToggle, setYouTab, soundCheck, unsave, unseen, youEquity, youListens,
} from '@/callout/core/you';
import type { Pair } from '@/callout/types/market';

const invite = (id: number, extra: Partial<BoutInvite> = {}): BoutInvite =>
  ({ id, f: { h: 'ada.trades', n: 'Ada' }, market: null, rounds: 1, msg: 'One round. You in?', t: Date.now() - 6e4, ...extra });

/* what the buttons hand over to other slices: watched here, not run (a real accept would open a lobby, a real edit a ticket) */
const boutCreate = vi.spyOn(bouts, 'boutCreate').mockImplementation(() => {});
const boutBusy = vi.spyOn(bouts, 'boutBusy').mockReturnValue(false);
const setTrade = vi.spyOn(trade, 'setTrade').mockImplementation(() => {});
const scanOnce = vi.spyOn(trade, 'scanOnce').mockImplementation(() => {});
const openTicket = vi.spyOn(ticket, 'openTicket').mockImplementation(() => {});
const openShare = vi.spyOn(share, 'openShare').mockImplementation(() => {});

describe('core/you', () => {
  beforeAll(() => boot());
  beforeEach(() => { closeSheets(); ST.invites = []; ISEEN.clear(); UI.toast = ''; boutBusy.mockReturnValue(false); boutCreate.mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  describe('the You screen', () => {
    it('starts on Positions with no row open, and has the four tabs in order', () => {
      expect(YOU.tab).toBe('pos');
      expect(YOU.open.size).toBe(0);
      expect(YOU_TABS).toEqual([['pos', 'Positions'], ['calls', 'Calls'], ['hist', 'History'], ['lib', 'Library']]);
    });

    it('setYouTab() switches the list and emits `you`', () => {
      const seen = vi.fn(), off = on('you', seen);
      setYouTab('hist');
      expect(YOU.tab).toBe('hist');
      setYouTab('bouts');
      expect(YOU.tab).toBe('bouts');
      setYouTab('pos');
      expect(YOU.tab).toBe('pos');
      expect(seen).toHaveBeenCalledTimes(3);
      off();
    });

    it('posToggle() opens and closes a row and emits `you`', () => {
      const p = ST.positions[0], seen = vi.fn(), off = on('you', seen);
      posToggle(p);
      expect(YOU.open.has(p.id)).toBe(true);
      posToggle(p);
      expect(YOU.open.has(p.id)).toBe(false);
      expect(seen).toHaveBeenCalledTimes(2);
      off();
    });

    it('youEquity() is cash plus margin plus live profit', () => {
      const { eq, up, n } = youEquity();
      const live = ST.positions.reduce((s, p) => s + pnl(p).v, 0), margin = ST.positions.reduce((s, p) => s + p.usd, 0);
      expect(n).toBe(ST.positions.length);
      expect(up).toBeCloseTo(live, 8);
      expect(eq).toBeCloseTo(ST.cash + margin + live, 8);
      expect(margin).toBe(2400 + 800 + 1200); // the seeded BTC, SOL and ETH positions
    });

    it('youListens() adds up the listens on your own calls only', () => {
      expect(youListens()).toBe(0);
      const btc = pairOf('BTC') as Pair;
      const a = mkCall({ a: 'you', pair: btc, side: 'long', tf: '1m', entry: btc.price, tp: btc.price * 1.02, sl: btc.price * .99, t0: Date.now(), text: 'Mine, one.', mine: true });
      const b = mkCall({ a: 'you', pair: btc, side: 'short', tf: '1m', entry: btc.price, tp: btc.price * .98, sl: btc.price * 1.01, t0: Date.now(), text: 'Mine, two.', mine: true });
      a.listens = 4; b.listens = 7;
      CALLS.unshift(a, b);
      expect(youListens()).toBe(11);
      CALLS.splice(0, 2);
    });

    it('audienceTick() only moves the numbers of your own open calls', () => {
      const btc = pairOf('BTC') as Pair, other = CALLS[0], before = { l: other.listens, c: other.copies };
      const mine = mkCall({ a: 'you', pair: btc, side: 'long', tf: '1m', entry: btc.price, tp: btc.price * 1.02, sl: btc.price * .99, t0: Date.now(), text: 'Mine.', mine: true });
      const done = mkCall({ a: 'you', pair: btc, side: 'long', tf: '1m', entry: btc.price, tp: btc.price * 1.02, sl: btc.price * .99, t0: Date.now(), text: 'Settled.', mine: true });
      done.status = 'target';
      CALLS.unshift(mine, done);
      const rnd = vi.spyOn(Math, 'random').mockReturnValue(.9); // floor(.9 * 3) = 2 listens, .9 >= .15 so no copy
      audienceTick();
      expect(mine.listens).toBe(2);
      expect(mine.copies).toBe(0);
      rnd.mockReturnValue(.1); // floor(.1 * 3) = 0 listens, .1 < .15 so one copy
      audienceTick();
      expect(mine.listens).toBe(2);
      expect(mine.copies).toBe(1);
      expect(done.listens).toBe(0);
      expect({ l: other.listens, c: other.copies }).toEqual(before);
      rnd.mockRestore();
      CALLS.splice(0, 2);
    });
  });

  describe('position row actions', () => {
    it('posChart() shows the market on Trade', () => {
      const p = ST.positions[0];
      go('you');
      posChart(p);
      expect(setTrade).toHaveBeenLastCalledWith(p.pair, ST.tf);
      expect(UI.view).toBe('trade');
    });

    it('posEdit() opens the ticket on its edit step and posShare() the share sheet', () => {
      const p = ST.positions[0];
      posEdit(p);
      expect(openTicket).toHaveBeenLastCalledWith({ pair: p.pair, edit: p });
      posShare(p);
      expect(openShare).toHaveBeenLastCalledWith(p);
    });

    it('posClose() closes at the market, returns the cash and says what it made', () => {
      const sol = pairOf('SOL') as Pair, p: Position = openPos({ pair: sol, side: 'long', usd: 300 });
      sol.price = p.entry * 1.01; // 1% up on $300
      const cash = ST.cash, n = ST.history.length;
      const h = posClose(p);
      expect(h).not.toBeNull();
      expect(h?.why).toBe('manual');
      expect(h?.pnl).toBeCloseTo(3, 6);
      expect(ST.positions).not.toContain(p);
      expect(ST.cash).toBeCloseTo(cash + 303, 6);
      expect(ST.history.length).toBe(n + 1);
      expect(UI.toast.startsWith('Closed SOL +$3.00')).toBe(true);
      expect(posClose(p)).toBeNull(); // already closed: nothing happens
      expect(ST.history.length).toBe(n + 1);
    });

    it('posClose() uses the real minus sign for a loss', () => {
      const ton = pairOf('TON') as Pair, p = openPos({ pair: ton, side: 'short', usd: 200 });
      ton.price = p.entry * 1.02; // a short loses 2% of $200
      posClose(p);
      expect(UI.toast.startsWith('Closed TON −$4.00')).toBe(true);
    });

    it('unsave() takes a saved answer out of the Library', () => {
      const m = kSay('Kept', 'Body');
      ST.saved = [{ m, title: 'Kept', txt: 'Body', t: Date.now(), pair: 'BTC' }, { m: kSay('Other', 'Two'), title: 'Other', txt: 'Two', t: Date.now(), pair: 'ETH' }];
      const seen = vi.fn(), off = on('you', seen);
      unsave(0);
      expect(ST.saved.map((x) => x.title)).toEqual(['Other']);
      expect(seen).toHaveBeenCalledTimes(1);
      off();
      ST.saved = [];
    });
  });

  describe('notifications', () => {
    it('notesAll() is the app notifications only, newest first', () => {
      const n0 = notesAll().length;
      const a = note('First', 'one'), k = kSay('Zuby speaks', 'not a notification'), b = note('Second', 'two', 'up');
      const all = notesAll();
      expect(all.length).toBe(n0 + 2);
      expect(all[0]).toBe(b);
      expect(all[1]).toBe(a);
      expect(all).not.toContain(k);
      expect(all.every((m) => m.who === 'note')).toBe(true);
      expect(THREAD.indexOf(a)).toBeLessThan(THREAD.indexOf(b)); // the thread itself stays oldest first
    });

    it('unseen() counts new notifications and unseen invites, and openNotes() clears it', () => {
      openNotes();
      closeSheets();
      expect(unseen()).toBe(0);
      note('Target hit · +$40.00', 'Your Toncoin long closed at its target.', 'up');
      note('Stopped · −$12.00', 'Your Pepe short closed at its stop.', 'dn');
      expect(unseen()).toBe(2);
      ST.invites = [invite(71)];
      expect(unseen()).toBe(3);
      const seen = vi.fn(), off = on('you', seen);
      openNotes();
      off();
      expect(UI.sheet).toBe('shNotes');
      expect(seen).toHaveBeenCalled();
      expect(unseen()).toBe(0);
      expect(you.NSEEN).toBe(notesAll().length);
      expect(ISEEN.has(71)).toBe(true);
      /* what the sheet lists: the invite, then the newest notifications first */
      expect(YOU.invites).toEqual(ST.invites);
      expect(YOU.notes[0].title).toBe('Stopped · −$12.00');
      expect(YOU.notes[1].title).toBe('Target hit · +$40.00');
      /* something new after that counts again */
      note('Ada is in your bout', '@ada.trades accepted your call-out.', 'live');
      ST.invites = [invite(71), invite(72)];
      expect(unseen()).toBe(2);
    });

    it('the sheet lists at most the newest 20 notifications', () => {
      for (let i = 0; i < 23; i++) note('N' + i, 'x');
      openNotes();
      expect(YOU.notes.length).toBe(20);
      expect(YOU.notes[0].title).toBe('N22');
      expect(YOU.notes[19].title).toBe('N3');
    });

    it('opening the sheet by id also marks everything seen', () => {
      note('Straight to the sheet', 'x');
      expect(unseen()).toBe(1);
      openSheet('shNotes');
      expect(unseen()).toBe(0);
      expect(YOU.notes[0].title).toBe('Straight to the sheet');
    });

    it('noteAct() closes the sheet and runs the button', () => {
      const fn = vi.fn(), m = note('BTC crossed 99,000', 'Your alert fired.', 'up', [{ label: 'Open chart', primary: true, fn }, { label: 'Dismiss' }]);
      openNotes();
      noteAct(m, 0);
      expect(UI.sheet).toBeNull();
      expect(fn).toHaveBeenCalledTimes(1);
      openNotes();
      noteAct(m, 1); // a button with no action just closes
      expect(UI.sheet).toBeNull();
      openNotes();
      noteAct(m, 5); // no such button: nothing happens
      expect(UI.sheet).toBe('shNotes');
    });

    it('inviteDecline() drops the invite and keeps the sheet open on what is left', () => {
      const a = invite(1), b = invite(2, { f: { h: 'mike.eth', n: 'Mike' } });
      ST.invites = [a, b];
      openNotes();
      const bout = vi.fn(), off = on('bout', bout);
      inviteDecline(a);
      off();
      expect(ST.invites).toEqual([b]);
      expect(YOU.invites).toEqual([b]);
      expect(UI.toast).toBe('Invite declined');
      expect(UI.sheet).toBe('shNotes');
      expect(bout).toHaveBeenCalledTimes(1);
      inviteDecline(a); // already gone
      expect(ST.invites).toEqual([b]);
    });

    it('inviteAccept() opens a lobby with the host and their guests, 15 seconds out', () => {
      const leo = { h: 'leo', n: 'Leo' }, v = invite(9, { market: 'ETH', rounds: 3, with: [leo] });
      ST.invites = [v];
      openNotes();
      inviteAccept(v);
      expect(ST.invites).toEqual([]);
      expect(UI.sheet).toBeNull();
      expect(boutCreate).toHaveBeenCalledWith({ host: v.f, friends: [v.f, leo], market: 'ETH', rounds: 3, delay: 15, msg: 'One round. You in?' });
    });

    it('inviteAccept() means "any" market when the invite names none, and is refused while you are in a bout', () => {
      const v = invite(10);
      ST.invites = [v];
      boutBusy.mockReturnValue(true);
      inviteAccept(v);
      expect(UI.toast).toBe('Finish the bout you are in first');
      expect(ST.invites).toEqual([v]);
      expect(boutCreate).not.toHaveBeenCalled();
      boutBusy.mockReturnValue(false);
      inviteAccept(v);
      expect(boutCreate).toHaveBeenCalledWith({ host: v.f, friends: [v.f], market: 'any', rounds: 1, delay: 15, msg: 'One round. You in?' });
    });
  });

  describe('settings', () => {
    it('lists the four switches with the prototype\'s words', () => {
      expect(SET_ROWS).toEqual([
        ['voice', 'Voices', 'Analysts and Zuby speak out loud'],
        ['tick', 'Scroll click', 'A click as each candle passes'],
        ['kronos', 'Zuby on charts', 'Show the forecast when a chart opens'],
        ['vchart', 'Top-down chart', 'Time runs down the screen instead of left to right'],
      ]);
    });

    it('openSettings() opens the sheet', () => {
      openSettings();
      expect(UI.sheet).toBe('shSettings');
    });

    it('setToggle() flips the switch, saves it and emits `set`', () => {
      const seen = vi.fn(), off = on('set', seen);
      const was = SET.voice;
      setToggle('voice');
      expect(SET.voice).toBe(!was);
      expect(JSON.parse(localStorage.getItem('v2_set') as string).voice).toBe(!was);
      setToggle('voice');
      expect(SET.voice).toBe(was);
      expect(JSON.parse(localStorage.getItem('v2_set') as string).voice).toBe(was);
      expect(seen).toHaveBeenCalledTimes(2);
      off();
    });

    it('switching the forecast on scans the chart once; switching it off does not', () => {
      SET.kronos = false;
      scanOnce.mockClear();
      setToggle('kronos');
      expect(SET.kronos).toBe(true);
      expect(scanOnce).toHaveBeenCalledTimes(1);
      setToggle('kronos');
      expect(SET.kronos).toBe(false);
      expect(scanOnce).toHaveBeenCalledTimes(1);
      setToggle('kronos');
    });

    it('the other two switches flip and save too', () => {
      for (const k of ['tick', 'vchart'] as const) {
        const was = SET[k];
        setToggle(k);
        expect(SET[k]).toBe(!was);
        expect(JSON.parse(localStorage.getItem('v2_set') as string)[k]).toBe(!was);
        setToggle(k);
        expect(SET[k]).toBe(was);
      }
    });

    it('soundCheck() plays the greeting and reports the engine it went through', async () => {
      await soundCheck();
      expect(UI.toast).toBe("Playing through the audio element. If it's silent, check the ringer switch and volume.");
    });

    it('soundCheck() reports a blocked player', async () => {
      const play = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(Object.assign(new Error('nope'), { name: 'NotAllowedError' }));
      await soundCheck();
      expect(UI.toast).toBe('This viewer blocked audio: NotAllowedError');
      play.mockRestore();
    });

    it('resetAccount() is refused while you are seated in a bout', () => {
      const cash = ST.cash, n = ST.positions.length;
      BOUT.on = true;
      resetAccount();
      BOUT.on = false;
      expect(UI.toast).toBe('Finish your bout first');
      expect(ST.cash).toBe(cash);
      expect(ST.positions.length).toBe(n);
    });

    it('resetAccount() puts the account back to $10,000 with no trades', () => {
      expect(ST.positions.length).toBeGreaterThan(0);
      expect(ST.history.length).toBeGreaterThan(0);
      expect(ST.cash).not.toBe(10000);
      const seen = vi.fn(), off = on('pos', seen);
      openSettings();
      resetAccount();
      off();
      expect(ST.cash).toBe(10000);
      expect(ST.positions).toEqual([]);
      expect(ST.history).toEqual([]);
      expect(seen).toHaveBeenCalledTimes(1);
      expect(UI.sheet).toBeNull();
      expect(UI.toast).toBe('Paper account reset');
      expect(youEquity()).toEqual({ eq: 10000, up: 0, n: 0 });
    });
  });
});
