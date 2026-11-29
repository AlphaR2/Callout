// Seam 5, part 1: his show engine on a real room (`makeShow({ remote })`). The seats, their order (on Edge), their
// numbers and trades are the server's; his directing (action lines, cuts, alerts) runs on them; nothing is simulated:
// no seat trades by itself, no ghost, no invented watchers or copies.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PAIRS } from '@/callout/core/market';
import { CAP, T_LIVE, makeShow, setShowClock } from '@/callout/core/show';
import type { RemoteSeat, RemoteShow } from '@/callout/types/show';

const top = (sym: string, side: 'long' | 'short', entry: number, at: number) => ({
  sym,
  side,
  lev: 5,
  entry,
  notional: 45_000,
  at,
});

function room(start: number) {
  const seats: RemoteSeat[] = [
    { id: 'C-01', name: 'Ada', ini: 'AD', net: 0, open: 0, out: false, edge: null, edgeOk: false, top: null },
    { id: 'C-02', name: 'Bo', ini: 'BO', net: 0, open: 0, out: false, edge: null, edgeOk: false, top: null },
  ];
  const src: RemoteShow = {
    liveAt: () => start,
    round: () => 1,
    rounds: () => 3,
    seats: () => seats,
    watching: () => 42,
    copies: () => 0,
  };
  return { seats, src };
}

let t = 1_000_000; // the show clock, seconds
beforeEach(() => {
  setShowClock(() => t);
});
afterEach(() => {
  setShowClock(null);
  vi.restoreAllMocks();
});

describe('his show on a real room', () => {
  test('the seats are the room’s, in its order; numbers, trades, cuts and the guardrail come from the server', () => {
    const gp = PAIRS[0]!.s;
    const { seats, src } = room(t + T_LIVE);
    const sh = makeShow({
      key: 'room:rm_1',
      title: 'Real room',
      host: { h: 'Real room', ini: 'RR' },
      gp,
      watch: 0,
      off: 0,
      pool: [],
      rounds: 3,
      roundLen: 120,
      remote: src,
    });

    expect(sh.S.lineup.map((x) => [x.id, x.seat, x.name])).toEqual([
      ['C-01', 'C-01', 'ADA'],
      ['C-02', 'C-02', 'BO'],
    ]);
    expect(sh.S.ghost.off).toBe(true); // no Zuby ghost until seam 7

    /* trading opens; nobody trades by themselves */
    t += T_LIVE + 2;
    sh.step();
    expect(sh.S.watch).toBe(42);
    expect(sh.S.lineup.every((x) => !x.pos)).toBe(true);

    /* the server says Bo opened a long and leads on Edge */
    seats[1] = { ...seats[1]!, open: 120, edge: 31, edgeOk: false, top: top(gp, 'long', 100, (t - 1) * 1000) };
    seats.reverse();
    t += 1;
    sh.step();
    const bo = sh.T('C-02')!;
    expect(bo.eq).toBe(CAP + 120);
    expect(bo.pos).toMatchObject({ pair: gp, side: 'long', lev: 5, notional: 45_000, entry: 100 });
    expect(bo.act).toContain('LONG');
    expect(sh.rankNow()).toEqual(['C-02', 'C-01']);
    expect(sh.seatEdge(bo, sh.RT())).toEqual({ e: 31, ok: false });

    /* he closes: what it made is the server's */
    seats[0] = { ...seats[0]!, net: 150, open: 0, top: null };
    t += 1;
    sh.step();
    expect(bo.pos!.closed).toBeTruthy();
    expect(bo.act).toContain('CLOSES');
    expect(bo.real).toBe(150);

    /* the server puts Ada out (the guardrail) */
    seats[1] = { ...seats[1]!, out: true, net: -2600 };
    t += 1;
    sh.step();
    const ada = sh.T('C-01')!;
    expect(ada.out).toBe(true);
    expect(ada.act).toContain('TAPPED OUT');
  });

  test('the bell scores on the server’s Edge; the next round waits for the server', () => {
    const gp = PAIRS[0]!.s;
    const { seats, src } = room(t + T_LIVE);
    const sh = makeShow({
      key: 'room:rm_2',
      title: 'Real room',
      host: { h: 'Real room', ini: 'RR' },
      gp,
      watch: 0,
      off: 0,
      pool: [],
      rounds: 3,
      roundLen: 120,
      remote: src,
    });
    seats[0] = { ...seats[0]!, net: 90, edge: 22, edgeOk: true };
    seats[1] = { ...seats[1]!, net: 300, edge: 8, edgeOk: false };
    t += T_LIVE + 121; // past the bell
    sh.step();
    expect(sh.S.cues.bellDone).toBe(true);
    expect(sh.T('C-01')!.final).toMatchObject({ sc: 22, ok: true });
    expect(sh.T('C-02')!.final).toMatchObject({ sc: null, ok: false }); // a win that does not count
    expect(sh.S.cues.winner).toBe('C-01');
    expect(sh.S.ghost.final).toBeUndefined();

    const r0 = sh.S.round;
    t += 60; // long after the break: still the same round until the server rings the next
    sh.step();
    expect(sh.S.round).toBe(r0);
  });
});
