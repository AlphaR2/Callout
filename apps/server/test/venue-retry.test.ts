// What a venue's blip must not cost: a control call asks again (same Idempotency-Key, fresh signature), and a seat-out the
// venue still will not take is kept and asked again until it lands.
import type { Room } from '@earnduel/contract';
import { afterEach, expect, test } from 'vitest';
import { connectPglite, type Database } from '../src/db/client';
import { createStore } from '../src/db/store';
import type { RoomService } from '../src/modules/rooms/service';
import { launchService } from '../src/modules/venues/launch';
import { venueService } from '../src/modules/venues/service';

const open: Database[] = [];
afterEach(async () => {
  while (open.length) await open.pop()!.close();
});

const ENV = {
  NODE_ENV: 'test',
  VENUE_NECTARFI_URL: 'https://arena-api.test',
  VENUE_NECTARFI_PUBLIC_URL: 'https://arena.test',
  VENUE_NECTARFI_CLIENT_ID: 'earnduel',
  VENUE_NECTARFI_JWKS_URL: 'https://arena-api.test/arena/v1/.well-known/arena-jwks.json',
  VENUE_NECTARFI_AUTHORIZE_URL: 'https://arena.test/link',
  VENUE_NECTARFI_REDIRECT_URI: 'https://earnduel.test/link/nectarfi',
  VENUE_NECTARFI_MARKETS: 'BTC,SOL',
  ED_PUBLIC_API_URL: 'https://earnduel-server.test',
};

async function rig(answers: (n: number) => number) {
  const database = await connectPglite();
  open.push(database);
  const store = createStore(database.db);
  const room = {
    id: 'rm_retry',
    name: 'Retry Night',
    play: 'canvas',
    state: 'live',
    createdAt: 1,
    drum: { venue: 'nectarfi', roundMin: 10 },
    passes: [],
    seats: [],
    heats: [],
  } as unknown as Room;
  await store.putRoom(room, null);
  const rooms = { get: async () => room, appendVenue: async () => undefined } as unknown as RoomService;
  const launch = await launchService({ ED_DEV_KEY_SEED: 'retry-test' });
  const clock = { t: 1_800_000_000_000 };
  const seen: Array<{ url: string; idem: string | null; sigInput: string | null }> = [];
  let outCalls = 0;
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const h = (init?.headers ?? {}) as Record<string, string>;
    const out = u.endsWith('/out');
    seen.push({ url: u, idem: h['idempotency-key'] ?? null, sigInput: h['signature-input'] ?? null });
    const status = out ? answers(++outCalls) : 200;
    return new Response(JSON.stringify(status >= 400 ? { error: 'unavailable' } : { ok: true }), { status });
  }) as unknown as typeof fetch;
  const v = venueService(ENV, fetchImpl, store, () => clock.t, {
    signer: launch.signer,
    launch,
    sleep: async () => undefined,
  });
  return { store, room, rooms, v, seen, clock, outs: () => seen.filter((s) => s.url.endsWith('/out')) };
}

test('a seat-out the venue answers 503 to is asked again with the same Idempotency-Key and a fresh signature', async () => {
  const r = await rig((n) => (n < 3 ? 503 : 200)); // the third attempt lands
  await r.v.seatOut(r.room, 'C-02', 'drawdown');
  const outs = r.outs();
  expect(outs).toHaveLength(3);
  expect(new Set(outs.map((o) => o.idem)).size).toBe(1);
  expect(outs[0]!.idem).toBeTruthy();
  expect(new Set(outs.map((o) => o.sigInput)).size).toBe(3); // a new time and nonce each attempt
  expect(await r.store.getDoc('rm_retry', 'venue-outs')).toBeNull(); // nothing left to do
});

test('a seat-out the venue keeps refusing is kept and asked again as the board is read, until it lands', async () => {
  let up = false;
  const r = await rig(() => (up ? 200 : 503));
  await expect(r.v.seatOut(r.room, 'C-03', 'left')).rejects.toThrow();
  expect(r.outs()).toHaveLength(3); // three tries, then given up for now
  const pending = await r.store.getDoc<Array<{ seat: string; reason: string; tries: number }>>(
    'rm_retry',
    'venue-outs',
  );
  expect(pending).toMatchObject([{ seat: 'C-03', reason: 'left', tries: 1 }]);

  /* the venue is still down: reading the board before 5 s have passed asks nothing; after 5 s it tries once more and keeps it */
  await r.v.board(r.room);
  expect(r.outs()).toHaveLength(3);
  r.clock.t += 6_000;
  await r.v.board(r.room);
  expect(r.outs()).toHaveLength(4);
  expect((await r.store.getDoc<Array<{ tries: number }>>('rm_retry', 'venue-outs'))![0]!.tries).toBe(2);

  /* the venue is back */
  up = true;
  r.clock.t += 6_000;
  await r.v.board(r.room);
  expect(r.outs()).toHaveLength(5);
  expect(await r.store.getDoc('rm_retry', 'venue-outs')).toEqual([]);
});
