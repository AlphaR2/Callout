import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as boutsMod from '@/callout/core/bouts';
import { on } from '@/callout/core/bus';
import { pairOf } from '@/callout/core/market';
import { FRIENDS, roomEnd, roomInvite, roomTimers } from '@/callout/core/room';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { stopTimers } from '@/callout/core/timers';
import type { Position } from '@/callout/types/core';

const BTC = pairOf('BTC'), ETH = pairOf('ETH');
/* with Math.random() fixed at r: notified after 600+900r ms, seen after another 1800+3500r, joined after another 2500+8000r */
const rnd = (r: number) => vi.spyOn(Math, 'random').mockReturnValue(r);

describe('core/room', () => {
  const spyFn = () => vi.fn<() => void>();
  let roomEvents: ReturnType<typeof spyFn>, off: () => void;
  let openBouts: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    openBouts = vi.spyOn(boutsMod, 'openBouts').mockImplementation(() => {});
    stopTimers();
    vi.useFakeTimers();
    ST.room = null; ST.positions = []; THREAD.length = 0;
    roomEvents = spyFn(); off = on('room', roomEvents);
  });
  afterEach(() => { off(); roomEnd(); vi.useRealTimers(); vi.restoreAllMocks(); });

  it('has eight friends, each with a handle, a name and a colour', () => {
    expect(FRIENDS).toHaveLength(8);
    expect(FRIENDS[0]).toEqual({ h: 'ada.trades', n: 'Ada', col: '#C9CBD1' });
    expect(FRIENDS.map((f) => f.n)).toEqual(['Ada', 'Mike', 'Kemi', 'Tunde', 'Sarah', 'Leo', 'Zara', 'Dami']);
  });

  it('roomInvite() creates the room and walks an invite through sent, notified, seen and joined', async () => {
    rnd(.5);
    roomInvite(BTC, [FRIENDS[0]], 'Loser buys lunch');
    const R = ST.room!;
    expect(R.pair).toBe(BTC);
    expect(R.msg).toBe('Loser buys lunch');
    expect(R.friends).toEqual([{ f: FRIENDS[0], st: 'sent' }]);
    expect(roomEvents).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1049);
    expect(R.friends[0].st).toBe('sent');
    await vi.advanceTimersByTimeAsync(1);
    expect(R.friends[0].st).toBe('notified');
    await vi.advanceTimersByTimeAsync(3550);
    expect(R.friends[0].st).toBe('seen');
    await vi.advanceTimersByTimeAsync(6500);
    expect(R.friends[0]).toEqual({ f: FRIENDS[0], st: 'joined', side: 'long', entry: BTC.price });
    expect(roomEvents).toHaveBeenCalledTimes(4);

    const m = THREAD[THREAD.length - 1];
    expect(m).toMatchObject({ who: 'note', title: 'Ada is in your bout', html: '@ada.trades accepted your call-out.', tone: 'live' });
    expect(m.actions?.[0].label).toBe('Open your bouts');
    m.actions?.[0].fn?.();
    expect(openBouts).toHaveBeenCalledTimes(1);
  });

  it('a friend who joins takes your side 70% of the time, the other side otherwise', async () => {
    ST.positions = [{ pair: BTC, side: 'short' } as Position];
    rnd(.5); // below .7: your side
    roomInvite(BTC, [FRIENDS[1]]);
    await vi.advanceTimersByTimeAsync(1050 + 3550 + 6500);
    expect(ST.room!.friends[0].side).toBe('short');
    rnd(.72); // joins (below .75) but takes the other side (not below .7)
    roomInvite(BTC, [FRIENDS[2]]);
    await vi.advanceTimersByTimeAsync(600 + 648 + 1800 + 2520 + 2500 + 5760);
    expect(ST.room!.friends[1]).toMatchObject({ st: 'joined', side: 'long' });
  });

  it('about one in four only reads the invite: no join, no note', async () => {
    rnd(.8);
    roomInvite(ETH, [FRIENDS[3]]);
    await vi.advanceTimersByTimeAsync(60000);
    expect(ST.room!.friends[0]).toEqual({ f: FRIENDS[3], st: 'seen' });
    expect(THREAD).toHaveLength(0);
  });

  it('keeps the existing room, skips friends already invited, and only replaces the message when one is given', () => {
    rnd(.5);
    roomInvite(BTC, [FRIENDS[0], FRIENDS[1]], 'first');
    const R = ST.room;
    roomInvite(ETH, [FRIENDS[1], FRIENDS[4]]);
    expect(ST.room).toBe(R);
    expect(R!.pair).toBe(BTC);
    expect(R!.msg).toBe('first');
    expect(R!.friends.map((x) => x.f.n)).toEqual(['Ada', 'Mike', 'Sarah']);
    roomInvite(BTC, [], 'second');
    expect(R!.msg).toBe('second');
  });

  it('roomEnd() cancels every pending step and clears the room', async () => {
    rnd(.5);
    roomInvite(BTC, [FRIENDS[5], FRIENDS[6]]);
    const R = ST.room!;
    expect(roomTimers).toHaveLength(2);
    roomEnd();
    expect(ST.room).toBeNull();
    expect(roomTimers).toHaveLength(0);
    expect(roomEvents).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60000);
    expect(R.friends.map((x) => x.st)).toEqual(['sent', 'sent']);
    expect(roomEvents).toHaveBeenCalledTimes(2);
  });

  it('an invite journey stops when the room has been replaced', async () => {
    rnd(.5);
    roomInvite(BTC, [FRIENDS[7]]);
    const R = ST.room!;
    await vi.advanceTimersByTimeAsync(1050);
    expect(R.friends[0].st).toBe('notified');
    ST.room = { pair: ETH, friends: [], msg: '', t0: Date.now() };
    await vi.advanceTimersByTimeAsync(60000);
    expect(R.friends[0].st).toBe('notified');
  });
});
