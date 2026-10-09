// The venue's state under load: parallel pushes into one room on one server, the same on two servers sharing a database,
// a versioned write that refuses a stale version, and replay nonces that outlive the process that saw them.
import type { Pass, Room } from '@earnduel/contract';
import { afterEach, expect, test } from 'vitest';
import { connectPglite, type Database } from '../src/db/client';
import { createStore, StaleWriteError } from '../src/db/store';
import { venueService } from '../src/modules/venues/service';
import { launchService } from '../src/modules/venues/launch';
import type { RoomService } from '../src/modules/rooms/service';

const open: Database[] = [];
afterEach(async () => {
  while (open.length) await open.pop()!.close();
});

async function rig() {
  const database = await connectPglite();
  open.push(database);
  const store = createStore(database.db);
  const room = {
    id: 'rm_cas',
    name: 'CAS Night',
    play: 'canvas',
    state: 'live',
    createdAt: 1,
    drum: { venue: 'reference', roundMin: 10 },
    passes: [],
    seats: [],
    heats: [],
  } as unknown as Room;
  await store.putRoom(room, null);
  const rooms = { get: async () => room, appendVenue: async () => undefined } as unknown as RoomService;
  /* the venue answers every pull with nothing: a gap waits for the event that fills it */
  const fetchImpl = (async () => ({ status: 200, json: async () => ({ events: [] }) })) as unknown as typeof fetch;
  const make = () => venueService({ NODE_ENV: 'test' }, fetchImpl, store, Date.now);
  return { store, room, rooms, make };
}

const funded = (account: string, seq: number) => ({
  type: seq === 1 ? 'account.funded' : 'balance.snapshot',
  account,
  contest: 'rm_cas',
  seat: 'C-0' + account.slice(-1),
  seq,
  ts: Date.now(),
  data:
    seq === 1
      ? { start: 1000, currency: 'USD', kind: 'paper' }
      : { start: 1000, equity: 1000 + seq, balance: 1000, unrealized: seq, margin: 0, realized: 0, fees: 0 },
});

test('parallel pushes into one room lose nothing: every account ends at its last seq', async () => {
  const r = await rig();
  const v = r.make();
  const pushes = [];
  for (let seq = 1; seq <= 6; seq++)
    for (const acc of ['a1', 'a2', 'a3', 'a4'])
      pushes.push(v.ingest(r.rooms, 'reference', {}, '', { events: [funded(acc, seq)] }));
  await Promise.all(pushes);
  const st = (await r.store.getDoc<{ accounts: Record<string, { lastSeq: number }> }>('rm_cas', 'venue'))!;
  expect(Object.fromEntries(Object.entries(st.accounts).map(([k, a]) => [k, a.lastSeq]))).toEqual({
    a1: 6,
    a2: 6,
    a3: 6,
    a4: 6,
  });
});

test('two servers on one database: the versioned write re-runs a change instead of overwriting the other', async () => {
  const r = await rig();
  const one = r.make(),
    two = r.make();
  const pushes: Array<Promise<unknown>> = [];
  for (let seq = 1; seq <= 5; seq++)
    for (const acc of ['a1', 'a2', 'a3']) {
      const v = (seq + acc.charCodeAt(1)) % 2 ? one : two;
      pushes.push(v.ingest(r.rooms, 'reference', {}, '', { events: [funded(acc, seq)] }));
    }
  /* and the bell opens trading on one server while the pushes land on both */
  pushes.splice(4, 0, one.setTrading(r.room, 'open', 'bell'));
  await Promise.all(pushes);
  const st = (await r.store.getDoc<{
    accounts: Record<string, { lastSeq: number }>;
    trading: { state: string };
    windows: unknown[];
    registered: boolean;
  }>('rm_cas', 'venue'))!;
  expect(Object.values(st.accounts).map((a) => a.lastSeq)).toEqual([5, 5, 5]);
  expect([st.trading.state, st.windows.length, st.registered]).toEqual(['open', 1, true]);
});

test('a versioned write on a stale version is refused', async () => {
  const r = await rig();
  expect(await r.store.putDocVer('rm_cas', 'venue', { n: 1 }, null)).toBe(1);
  await expect(r.store.putDocVer('rm_cas', 'venue', { n: 2 }, null)).rejects.toBeInstanceOf(StaleWriteError);
  expect(await r.store.putDocVer('rm_cas', 'venue', { n: 2 }, 1)).toBe(2);
  await expect(r.store.putDocVer('rm_cas', 'venue', { n: 3 }, 1)).rejects.toBeInstanceOf(StaleWriteError);
  /* an unversioned write still moves the version on, so a versioned writer that read before it is refused */
  await r.store.putDoc('rm_cas', 'venue', { n: 9 });
  await expect(r.store.putDocVer('rm_cas', 'venue', { n: 4 }, 2)).rejects.toBeInstanceOf(StaleWriteError);
  expect((await r.store.getDocVer('rm_cas', 'venue'))!.ver).toBe(3);
});

test('a replay nonce is kept in the database until it expires, whoever asks', async () => {
  const r = await rig();
  const other = createStore(open[0]!.db); // a second server on the same database
  expect(await r.store.claimNonce('nectarfi:n1', 1_000, 0)).toBe(true);
  expect(await other.claimNonce('nectarfi:n1', 1_000, 10), 'the same nonce on another server').toBe(false);
  expect(await r.store.claimNonce('nectarfi:n2', 1_000, 10)).toBe(true);
  expect(await other.claimNonce('nectarfi:n1', 3_000, 2_000), 'taken again once it has expired').toBe(true);
  expect(await r.store.claimNonce('nectarfi:n1', 4_000, 2_500)).toBe(false);
});

test('settle: an incomplete flatten (503, Retry-After) is asked again with the same key, waits capped, before the lock', async () => {
  const r = await rig();
  const room = { ...r.room, id: 'rm_cas', drum: { venue: 'nectarfi', roundMin: 10 } } as unknown as Room;
  const keys: string[] = [];
  const waits: number[] = [];
  let tries = 0;
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const h = (init.headers ?? {}) as Record<string, string>;
    const headers = new Headers();
    if (url.endsWith('/flatten')) {
      keys.push(h['idempotency-key']!);
      tries++;
      if (tries < 3) {
        headers.set('retry-after', tries === 1 ? '30' : '2');
        return { status: 503, headers, json: async () => ({ error: 'flatten_incomplete', open: 1 }) };
      }
    }
    return { status: 200, headers, json: async () => (url.includes('/events') ? { events: [] } : { ok: true }) };
  }) as unknown as typeof fetch;
  const v = venueService(
    { NODE_ENV: 'test', VENUE_NECTARFI_URL: 'https://n.test', VENUE_NECTARFI_MARKETS: 'SOL' },
    fetchImpl,
    r.store,
    Date.now,
    { signer: (await launchService(undefined)).signer, sleep: async (ms) => void waits.push(ms) },
  );
  await v.setTrading(room, 'open', 'bell');
  await v.settle(r.rooms, room);
  expect(tries).toBe(3);
  expect(new Set(keys).size, 'one Idempotency-Key for every try').toBe(1);
  expect(waits, 'Retry-After honoured, capped at 10 s').toEqual([10_000, 2_000]);
  const st = (await r.store.getDoc<{ trading: { state: string }; audit: unknown[] }>('rm_cas', 'venue'))!;
  expect(st.trading.state).toBe('locked');
  expect(st.audit).toEqual([]);
});

/* ---------- on-air P&L: live P&L (equity − start) ranks the round, the final score takes over once settled ---------- */
test('live P&L ranks the board during the round, moved by fills and marks between snapshots; the settled board keeps the order; a gap is audited', async () => {
  const r = await rig();
  const room = r.room;
  const ev = (account: string, seq: number, type: string, data: Record<string, unknown>) => ({
    type,
    account,
    contest: 'rm_cas',
    seat: 'C-0' + account.slice(-1),
    seq,
    ts: Date.now(),
    data,
  });
  const snap = (equity: number, realized: number, fees: number, unrealized = 0) => ({
    start: 1000,
    equity,
    balance: equity - unrealized,
    unrealized,
    margin: 0,
    realized,
    fees,
  });
  /* what the venue still holds for a pull after the flatten */
  const later: Record<string, ReturnType<typeof ev>[]> = { a1: [], a2: [] };
  const fetchImpl = (async (url: string) => {
    const m = /\/accounts\/(a\d)\/events\?after=(\d+)/.exec(url);
    const events = m ? later[m[1]!]!.filter((e) => e.seq > Number(m[2])) : [];
    return { status: 200, headers: new Headers(), json: async () => (m ? { events } : { ok: true }) };
  }) as unknown as typeof fetch;
  const v = venueService({ NODE_ENV: 'test' }, fetchImpl, r.store, Date.now);
  const push = (...events: ReturnType<typeof ev>[]) => v.ingest(r.rooms, 'reference', {}, '', { events });
  const order = async () => (await v.board(room))!.rows.map((x) => [x.seat, x.pnl, x.rank]);

  await v.setTrading(room, 'open', 'bell');
  await push(ev('a1', 1, 'account.funded', { start: 1000 }), ev('a2', 1, 'account.funded', { start: 1000 }));
  /* a1 opens 10 SOL long at 100 (fee 1); a2 opens 1 and closes it at 103 (+3, fees 0.2): the close marks a1's SOL at 103 */
  await push(
    ev('a1', 2, 'order.filled', { market: 'SOL', side: 'buy', effect: 'open', qty: 10, price: 100, fee: 1 }),
    ev('a2', 2, 'order.filled', { market: 'SOL', side: 'buy', effect: 'open', qty: 1, price: 100, fee: 0.1 }),
  );
  await push(
    ev('a2', 3, 'order.filled', {
      market: 'SOL',
      side: 'sell',
      effect: 'close',
      qty: 1,
      price: 103,
      fee: 0.1,
      realized: 3,
    }),
  );
  let b = (await v.board(room))!;
  expect(b.scoring).toBe('live');
  const row = (seat: string) => b.rows.find((x) => x.seat === seat)!;
  expect([row('C-01').live, row('C-02').live], 'between snapshots: fills and marks move live P&L').toEqual([29, 2.8]);
  expect([row('C-01').net, row('C-02').net], 'realised after fees waits for the snapshot').toEqual([0, 0]);
  expect(await order(), 'ranked by live P&L: open positions count').toEqual([
    ['C-01', 29, 1],
    ['C-02', 2.8, 2],
  ]);

  /* the venue's snapshots agree with the fold; a1's realised after fees is −1, yet it leads on P&L */
  await push(
    ev('a1', 3, 'balance.snapshot', snap(1029, 0, 1, 30)),
    ev('a2', 4, 'balance.snapshot', snap(1002.8, 3, 0.2)),
  );
  b = (await v.board(room))!;
  expect([row('C-01').net, row('C-01').pnl, row('C-01').pnlPct]).toEqual([-1, 29, 2.9]);
  expect(await order()).toEqual([
    ['C-01', 29, 1],
    ['C-02', 2.8, 2],
  ]);

  /* a pause locks trading but is not the round's end: still live */
  await v.setTrading(room, 'locked', 'pause');
  expect((await v.board(room))!.scoring).toBe('live');
  await v.setTrading(room, 'open', 'resume');

  /* the round's end: the flatten closes a1 at 102.9 (+29, fee 1); a2's final snapshot is a dime off its own books */
  later.a1 = [
    ev('a1', 4, 'order.filled', {
      market: 'SOL',
      side: 'sell',
      effect: 'close',
      qty: 10,
      price: 102.9,
      fee: 1,
      realized: 29,
      trigger: 'flatten',
    }),
    ev('a1', 5, 'balance.snapshot', snap(1027, 29, 2)),
  ];
  later.a2 = [ev('a2', 5, 'balance.snapshot', snap(1003, 3, 0.2))];
  const before = await order();
  await v.settle(r.rooms, room);
  b = (await v.board(room))!;
  expect(b.scoring).toBe('final');
  expect(
    b.rows.map((x) => [x.seat, x.rank]),
    'no reshuffle at the round’s end',
  ).toEqual(before.map((x) => [x[0], x[2]]));
  expect([row('C-01').pnl, row('C-01').live, row('C-01').net], 'flat: P&L is the final score').toEqual([27, 27, 27]);
  expect([row('C-02').pnl, row('C-02').live], 'they differ: the final score counts').toEqual([2.8, 3]);
  expect(b.audit.map((x) => x.note).filter((n) => n.includes('differs'))).toEqual([
    'C-02: P&L after the flatten (equity − start) $3.00 differs from the final score $2.80; the final score counts',
  ]);

  /* the next bell: live again */
  await v.setTrading(room, 'open', 'bell');
  expect((await v.board(room))!.scoring).toBe('live');
});

test('a real-money NectarFi room (made before the setting changed) gets no frame and no launch token', async () => {
  const r = await rig();
  const room = { ...r.room, drum: { venue: 'nectarfi', roundMin: 10 } } as unknown as Room;
  const v = venueService(
    { NODE_ENV: 'test', VENUE_NECTARFI_URL: 'https://n.test', VENUE_NECTARFI_FUNDS: 'real' },
    (async () => ({ status: 200, json: async () => ({}) })) as unknown as typeof fetch,
    r.store,
  );
  const pass = { id: 'ps_1', seat: 'C-02', name: 'Tunde' } as unknown as Pass;
  const view = await v.forPass(room, pass, 'https://app.test');
  expect([view?.frame, view?.url]).toEqual([false, null]);
  await expect(v.launchFor(room, pass, await launchService())).rejects.toMatchObject({ code: 'paper_only' });
});
