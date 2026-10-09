// The Redux store's server data: what each read returns, how the ledger accumulates, and how a write that returns the new
// state goes straight into the cache. The server is a stub fetch; nothing here touches the network.
import { afterEach, expect, test, vi } from 'vitest';
import { makeStore } from '../src/store';
import { failureOf, rest } from '../src/store/api';
import { ApiFailure } from '../src/lib/api';

const ROOM = 'rm_abcdefghij12';
const ev = (seq: number) => ({
  seq,
  at: seq,
  type: 'pass.sent',
  room: ROOM,
  data: {},
  hash: 'h' + seq,
  prev: 'h' + (seq - 1),
});

function stubServer(answer: (url: URL) => { status?: number; body: unknown }) {
  const calls: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input), 'http://localhost:4000');
      calls.push(url);
      const a = answer(url);
      return new Response(JSON.stringify(a.body), {
        status: a.status ?? 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

test('the ledger is one growing list per room: each ask is "after the last event I have", new events are appended, the list is capped', async () => {
  const calls = stubServer((u) => {
    const after = Number(u.searchParams.get('after'));
    const all = Array.from({ length: 400 }, (_, i) => ev(i + 1));
    return { body: { events: all.filter((e) => e.seq > after).slice(0, 250) } };
  });
  const store = makeStore();
  const ask = (after: number) =>
    store.dispatch(rest.endpoints.roomEvents.initiate({ roomId: ROOM, token: null, after }, { forceRefetch: true }));
  await ask(0);
  expect(rest.endpoints.roomEvents.select({ roomId: ROOM, token: null, after: 0 })(store.getState()).data).toHaveLength(
    250,
  );
  await ask(250); // asks from the last it has: 150 more arrive
  const list = rest.endpoints.roomEvents.select({ roomId: ROOM, token: null, after: 0 })(store.getState()).data!;
  expect(list).toHaveLength(300); // capped at the latest 300
  expect(list.at(-1)!.seq).toBe(400);
  expect(list[0]!.seq).toBe(101);
  expect(calls.map((c) => c.searchParams.get('after'))).toEqual(['0', '250']);
  /* asking again from the same place adds nothing twice */
  await ask(400);
  expect(rest.endpoints.roomEvents.select({ roomId: ROOM, token: null, after: 0 })(store.getState()).data).toHaveLength(
    300,
  );
});

test('a write that returns the new state puts it straight into the cache, whichever token asked', async () => {
  stubServer(() => ({ body: {} }));
  const store = makeStore();
  const room = { id: ROOM, name: 'Night', state: 'doors' } as never;
  await store.dispatch(rest.util.upsertQueryData('hostRoom', { roomId: ROOM, token: 'host-token' }, room));
  /* the cache entry is the room's: a read with another token (or none) sees the same data */
  const seen = rest.endpoints.hostRoom.select({ roomId: ROOM, token: null })(store.getState());
  expect(seen.data).toMatchObject({ id: ROOM, state: 'doors' });
});

test('a refusal is kept as plain data (not a thrown error), and a 4xx is not asked again', async () => {
  const calls = stubServer(() => ({ status: 404, body: { error: { code: 'no_room', message: 'no such room' } } }));
  const store = makeStore();
  const r = await store.dispatch(
    rest.endpoints.hostRoom.initiate({ roomId: ROOM, token: 't' }, { forceRefetch: true }),
  );
  expect(r.isError).toBe(true);
  expect(r.error).toMatchObject({ status: 404, code: 'no_room', message: 'No such room.' });
  expect(calls).toHaveLength(1); // a refusal does not change by asking again
  expect(failureOf(new ApiFailure(0, 'offline', 'x'))).toEqual({ status: 0, code: 'offline', message: 'x' });
});

test('a 5xx is asked again, twice, before it is reported', async () => {
  let n = 0;
  const calls = stubServer(() =>
    ++n < 3
      ? { status: 503, body: { error: { code: 'busy', message: 'busy' } } }
      : { body: { ok: true, hostCode: false } },
  );
  const store = makeStore();
  const r = await store.dispatch(rest.endpoints.health.initiate(undefined, { forceRefetch: true }));
  expect(r.isSuccess).toBe(true);
  expect(calls).toHaveLength(3);
});
