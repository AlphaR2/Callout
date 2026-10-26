import { expect, test, vi } from 'vitest';
import { playbackTelemetry } from '../src/modules/video/playback-telemetry';
import { makeApp } from './helpers';

test('summaries give p50, p95 and stalls per room and source, with the edge and glass delays beside the real one', () => {
  const t = playbackTelemetry();
  for (let i = 1; i <= 100; i++)
    t.add({
      room: 'rm_a',
      source: 'stream',
      latencySec: i / 10,
      basis: 'clock',
      edgeSec: i / 20,
      stalls: i % 10 ? 0 : 1,
      stallSec: i % 10 ? 0 : 1.5,
    });
  t.add({ room: 'rm_a', source: 'bucket', latencySec: 14, basis: 'edge', stalls: 2 });
  t.add({ room: 'rm_b', source: 'bucket', latencySec: 9, basis: 'clock', glassSec: 9.2, stalls: 0 });
  const [aBucket, aStream, bBucket] = t.summaries();
  expect(aStream).toMatchObject({
    room: 'rm_a',
    source: 'stream',
    samples: 100,
    p50: 5.1,
    p95: 9.6,
    stalls: 10,
    stallSec: 15,
  });
  expect(aStream).toMatchObject({ clockSamples: 100, edge: { p50: 2.6, p95: 4.8 }, glass: null });
  expect(aBucket).toMatchObject({ room: 'rm_a', source: 'bucket', samples: 1, p50: 14, clockSamples: 0 });
  expect(bBucket).toMatchObject({ room: 'rm_b', glass: { p50: 9.2, p95: 9.2 } });
});

test('it keeps only the recent samples and logs a summary each window', () => {
  vi.useFakeTimers();
  const log = vi.fn();
  const t = playbackTelemetry({ log, everyMs: 1000 });
  for (let i = 0; i < 2500; i++) t.add({ room: 'rm_a', source: 'stream', latencySec: 3, stalls: 0 });
  expect(t.summaries()[0]!.samples).toBe(2000);
  t.start();
  vi.advanceTimersByTime(1000);
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ room: 'rm_a', source: 'stream', p50: 3 }));
  expect(t.summaries()).toEqual([]);
  expect(t.windows()).toEqual([expect.objectContaining({ source: 'stream', p50: 3, at: expect.any(Number) })]);
  t.stop();
  vi.useRealTimers();
});

test('the route counts a sample for a real room (keyed by the room) and refuses bad ones', async () => {
  const r = await makeApp({});
  const made = (await r.call('POST', '/v1/rooms', { name: 'Latency Night', size: 4 })).body;
  const url = `/v1/watch/${made.room.id}/playback`;
  const good = await r.call('POST', url, {
    source: 'stream',
    latencySec: 8.9,
    basis: 'clock',
    edgeSec: 4.2,
    glassSec: 9.1,
    stalls: 1,
    stallSec: 2.4,
  });
  expect(good.status).toBe(200);
  expect(r.app.playback.summaries()).toEqual([
    expect.objectContaining({
      room: made.room.id,
      source: 'stream',
      samples: 1,
      p50: 8.9,
      clockSamples: 1,
      stallSec: 2.4,
    }),
  ]);
  expect((await r.call('POST', url, { source: 'cdn', latencySec: 3, stalls: 0 })).status).toBe(400);
  expect((await r.call('POST', url, { source: 'stream', latencySec: -1, stalls: 0 })).status).toBe(400);
  expect((await r.call('POST', url, { source: 'stream', latencySec: 99999, stalls: 0 })).status).toBe(400);
  expect((await r.call('POST', url, { source: 'stream', latencySec: 3, basis: 'guess', stalls: 0 })).status).toBe(400);
  expect((await r.call('POST', url, { source: 'stream', latencySec: 3, stalls: 0, stallSec: -1 })).status).toBe(400);
  expect(
    (await r.call('POST', '/v1/watch/not-a-room/playback', { source: 'stream', latencySec: 3, stalls: 0 })).status,
  ).toBeGreaterThanOrEqual(400);
  expect(r.app.playback.summaries()[0]!.samples).toBe(1);
});

test('/dev/playback gives the open window and the closed ones', async () => {
  const r = await makeApp({});
  const made = (await r.call('POST', '/v1/rooms', { name: 'Latency Night', size: 4 })).body;
  await r.call('POST', `/v1/watch/${made.room.id}/playback`, { source: 'bucket', latencySec: 11.5, stalls: 0 });
  const got = await r.app.inject({ method: 'GET', url: '/dev/playback' });
  expect(got.statusCode).toBe(200);
  expect(got.json()).toMatchObject({
    now: [{ room: made.room.id, source: 'bucket', samples: 1, p50: 11.5 }],
    windows: [],
  });
});
