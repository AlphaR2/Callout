/**
 * Your own bout room: the friends you called out, and the simulated journey of each invite
 * (sent, notified, seen, joined). The bout itself lives in core/bouts.
 * (Prototype: `FRIENDS`, `roomTimers`, `roomInvite`, `roomEnd` in core.js.)
 */
import type { Friend, Room, RoomFriend } from '../types/core';
import type { Pair } from '../types/market';
import { openBouts } from './bouts';
import { emit } from './bus';
import { esc } from './format';
import { ST } from './state';
import { note } from './thread';

/** The eight demo friends you can call out. */
export const FRIENDS: Friend[] = [
  { h: 'ada.trades', n: 'Ada', col: '#C9CBD1' }, { h: 'mike.eth', n: 'Mike', col: '#8E929C' }, { h: 'kemi', n: 'Kemi', col: '#E1E2DD' }, { h: 'tunde_fx', n: 'Tunde', col: '#D8D9D3' },
  { h: 'sarah.sol', n: 'Sarah', col: '#B9BCC4' }, { h: 'leo', n: 'Leo', col: '#A2A6B0' }, { h: 'zara.btc', n: 'Zara', col: '#C9CBD1' }, { h: 'dami', n: 'Dami', col: '#8E929C' },
];

/**
 * Every pending timeout that belongs to the room (invite steps here, strangers joining in core/bouts).
 * `roomEnd` cancels and empties it. Always the same array: push to it, never replace it.
 */
export const roomTimers: ReturnType<typeof setTimeout>[] = [];

/**
 * Invite friends to your bout on `pair`. Creates the room if there is none (otherwise the existing room and its
 * pair are kept), stores the message when one is given, and starts each new friend's invite journey:
 * `sent` → `notified` after 0.6 to 1.5 s → `seen` after another 1.8 to 5.3 s → with a 75% chance `joined` after
 * another 2.5 to 10.5 s. A friend who joins takes your side on that pair 70% of the time (long when you hold
 * nothing), records the price as their entry, and a note is posted. Each step emits `room`.
 * Friends already in the room are skipped. Everything stops if the room is ended or replaced.
 */
export function roomInvite(pair: Pair, friends: Friend[], msg?: string): void {
  if (!ST.room) ST.room = { pair, friends: [], msg: '', t0: Date.now() } as Room; // cast: core/bouts adds its own fields
  const R: Room = ST.room;
  if (msg) R.msg = msg;
  const mine = ST.positions.find((p) => p.pair === R.pair);
  friends.forEach((f) => {
    if (R.friends.some((x) => x.f === f)) return;
    const x: RoomFriend = { f, st: 'sent' };
    R.friends.push(x);
    const T = (ms: number): Promise<void> => new Promise((r) => { roomTimers.push(setTimeout(r, ms)); });
    void (async () => {
      await T(600 + Math.random() * 900);
      if (ST.room !== R) return;
      x.st = 'notified';
      emit('room');
      await T(1800 + Math.random() * 3500);
      if (ST.room !== R) return;
      x.st = 'seen';
      emit('room');
      if (Math.random() < 0.75) {
        await T(2500 + Math.random() * 8000);
        if (ST.room !== R) return;
        x.st = 'joined';
        x.side = Math.random() < 0.7 ? (mine ? mine.side : 'long') : mine && mine.side === 'long' ? 'short' : 'long';
        x.entry = R.pair.price;
        emit('room');
        note(`${f.n} is in your bout`, `@${esc(f.h)} accepted your call-out.`, 'live', [
          { label: 'Open your bouts', fn: () => openBouts() },
        ]);
      }
    })();
  });
  emit('room');
}

/** End your bout room: cancel every pending room timer, clear `ST.room` and emit `room`. */
export function roomEnd(): void {
  roomTimers.forEach(clearTimeout);
  roomTimers.length = 0;
  ST.room = null;
  emit('room');
}

/** Nothing to start: a room only exists once you invite someone. Present so core/start can treat every module alike. */
export function init(): void {}
