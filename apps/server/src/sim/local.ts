// The simulation in-process: the real app on an in-memory PGlite, rehearsal prices and a virtual clock, so a whole
// 16-seat show (four heats, two semi-finals, the final) runs in seconds. The test suite runs it; so can the owner.
import { rehearsalFeed } from '@earnduel/paper';
import { buildApp } from '../app';
import { connectPglite } from '../db/client';
import { loadEnv } from '../core/env';
import { manualFeed } from '../modules/feeds/phoenix';
import { runShow, type SimOptions } from './show';

const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
};

export async function localShow(o: Partial<SimOptions> & { log?: (line: string) => void } = {}) {
  const clock = { t: Date.UTC(2026, 9, 7, 19, 0, 0) };
  const feed = manualFeed();
  const prices = rehearsalFeed(o.seed ?? 42, ['SOL', 'BTC', 'ETH']);
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ED_NO_LIMITS: '1',
    APP_ORIGIN: 'http://localhost:3000',
  });
  const database = await connectPglite();
  const app = await buildApp({ env, database, logger: false, clock: () => clock.t, feed, liveTimers: false });
  await app.ready();
  const pump = () => {
    for (const m of prices.step(clock.t)) feed.push(m, 'rehearsal');
  };
  pump();
  try {
    return await runShow(
      {
        async rest(method, path, body, token) {
          const headers: Record<string, string> = {};
          if (body !== undefined) headers['content-type'] = 'application/json';
          if (token) headers.authorization = 'Bearer ' + token;
          const r = await app.inject({
            method,
            url: path,
            headers,
            ...(body !== undefined ? { payload: JSON.stringify(body) } : {}),
          });
          return { status: r.statusCode, body: r.body ? r.json() : null };
        },
        connect: (roomId, token) => app.injectWS(`/v1/rooms/${roomId}/live?token=${encodeURIComponent(token)}`),
        async advance(ms) {
          const end = clock.t + ms;
          while (clock.t < end) {
            clock.t = Math.min(end, clock.t + 250);
            pump();
            app.hub.tick(clock.t);
            await flush();
          }
        },
        now: () => clock.t,
        log: o.log ?? (() => {}),
      },
      { seats: 16, roundMin: 1, breakMs: 20_000, stepMs: 500, seed: 42, ...o },
    );
  } finally {
    await app.close();
    await database.close();
  }
}
