import { afterEach, expect, test, vi } from 'vitest';
import { LIVE_CLOSE } from '@earnduel/contract';
import { connectLive, type LiveHandle } from '../src/lib/live';

class Socket {
  static OPEN = 1;
  static instances: Socket[] = [];
  readyState = Socket.OPEN;
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onmessage = null;
  send = vi.fn();
  close = vi.fn();
  constructor() {
    Socket.instances.push(this);
  }
}

let live: LiveHandle | undefined;
afterEach(() => {
  live?.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Socket.instances = [];
});

function open() {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  live = connectLive('rm_reconnect123', 'test-capability');
  const socket = Socket.instances[0]!;
  socket.onopen!();
  return socket;
}

test.each([
  LIVE_CLOSE.replaced,
  LIVE_CLOSE.badToken,
  LIVE_CLOSE.forbidden,
  LIVE_CLOSE.noRoom,
  LIVE_CLOSE.badMessage,
  LIVE_CLOSE.over,
])('terminal close %s does not reconnect and displace the active seat', (code) => {
  const socket = open();
  socket.onclose!({ code });
  vi.advanceTimersByTime(60_000);
  expect(Socket.instances).toHaveLength(1);
  expect(live!.store.getState().status).toBe('closed');
  expect(live!.store.getState().closeReason).toBeTruthy();
});

test.each([LIVE_CLOSE.restart, LIVE_CLOSE.tooSlow, 1006])('transient close %s still reconnects', (code) => {
  const socket = open();
  socket.onclose!({ code });
  vi.advanceTimersByTime(2_000);
  expect(Socket.instances).toHaveLength(2);
  expect(live!.store.getState().status).toBe('reconnecting');
});

test('a command in flight when the line drops is sent again with the same id after the reconnect, and resolves', async () => {
  const first = open();
  const done = live!.send('order', { kind: 'market', sym: 'SOL', side: 'buy', usd: 1000, leverage: 2 });
  expect(first.send).toHaveBeenCalledTimes(1);
  const wire = first.send.mock.calls[0]![0] as string;
  const { id } = JSON.parse(wire) as { id: string };
  first.onclose!({ code: 1006 });
  vi.advanceTimersByTime(2_000);
  const second = Socket.instances[1]!;
  second.onopen!();
  expect(second.send).toHaveBeenCalledWith(wire); // the same command, the same id: the server answers it, never twice
  (second as unknown as { onmessage: (e: { data: string }) => void }).onmessage({
    data: JSON.stringify({ t: 'ack', id, ok: true }),
  });
  await expect(done).resolves.toBeUndefined();
});
