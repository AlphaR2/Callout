// Run a simulated show with bot seats.
//
//   pnpm --filter @earnduel/server sim                       in-process: a 16-seat show on a virtual clock, in seconds
//   pnpm --filter @earnduel/server sim -- --url http://localhost:4000 [--cookie 'ed.session_token=…'] (a signed-in host's session; a local server with ED_ANON_HOSTS=1 needs none) [--seats 16] [--round 1]
//                                                            against a running server, in real time
//
// Against a running server the show takes real minutes: with 16 seats and 1-minute rounds, seven rounds plus the
// breaks, about ten minutes. Start the server with ED_PAPER_FEED=rehearsal to trade on rehearsal prices throughout, or
// leave it on Phoenix to trade on the live book.
/* eslint-disable no-console -- a command-line tool */
import { parseArgs } from 'node:util';
import WebSocket from 'ws';
import { liveUrl } from '@earnduel/contract';
import { localShow } from './local';
import { runShow } from './show';

const { values: a } = parseArgs({
  options: {
    url: { type: 'string' },
    cookie: { type: 'string' },
    seats: { type: 'string', default: '16' },
    round: { type: 'string', default: '1' },
    break: { type: 'string', default: '20' },
    seed: { type: 'string', default: '42' },
  },
});
const opts = {
  seats: Number(a.seats),
  roundMin: Number(a.round),
  breakMs: Number(a.break) * 1000,
  stepMs: 500,
  seed: Number(a.seed),
  log: (line: string) => console.log(line),
};

if (!a.url) {
  const summary = await localShow(opts);
  console.log(JSON.stringify(summary));
} else {
  const base = a.url.replace(/\/$/, '');
  const cookie = a.cookie ?? process.env.ED_SIM_COOKIE;
  const summary = await runShow(
    {
      async rest(method, path, body, token) {
        const headers: Record<string, string> = {};
        if (body !== undefined) headers['content-type'] = 'application/json';
        if (token) headers.authorization = 'Bearer ' + token;
        if (cookie) headers.cookie = cookie;
        else headers['x-ed-host'] = 'sim';
        const r = await fetch(base + path, {
          method,
          headers,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        const text = await r.text();
        return { status: r.status, body: text ? JSON.parse(text) : null };
      },
      connect: (roomId, token) =>
        new Promise((resolve, reject) => {
          const ws = new WebSocket(liveUrl(base, roomId, token));
          ws.once('open', () => resolve(ws));
          ws.once('error', reject);
        }),
      advance: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: () => Date.now(),
      log: opts.log,
    },
    opts,
  );
  console.log(JSON.stringify(summary));
}
