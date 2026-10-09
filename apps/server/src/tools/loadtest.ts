// `pnpm --filter @earnduel/server loadtest -- --url "wss://HOST/v1/rooms/ROOM/live?token=TOKEN" --clients 500`
//
// Opens many live sockets on one room (use a viewer token, from the watch page's network tab or the host console),
// holds them, and reports what a real crowd does to the server: how long each connect and hello took, how big the hello
// was, how many frames arrive, who was closed and why, and, every 5 s, the server's heap and socket count from /v1/ready.
// Options: --clients N (default 200), --ramp SEC to connect them over (default 20), --hold SEC to keep them (default 60),
// --ready URL (default derived from --url). Point it at a staging server, never at a show.
import WebSocket from 'ws';

const arg = (k: string, d?: string) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 ? process.argv[i + 1] : d;
};
const url = arg('url');
if (!url) {
  console.error(
    'usage: loadtest --url "wss://HOST/v1/rooms/ROOM/live?token=TOKEN" [--clients 200] [--ramp 20] [--hold 60]',
  );
  process.exit(2);
}
const clients = Number(arg('clients', '200')),
  ramp = Number(arg('ramp', '20')) * 1000,
  hold = Number(arg('hold', '60')) * 1000;
const u = new URL(url);
const ready = arg('ready', `${u.protocol === 'wss:' ? 'https' : 'http'}://${u.host}/v1/ready`)!;

const connectMs: number[] = [],
  helloMs: number[] = [],
  helloBytes: number[] = [];
const closes = new Map<number, number>();
let frames = 0,
  opened = 0,
  errors = 0;
const sockets: WebSocket[] = [];

const pct = (a: number[], p: number) =>
  a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0;

for (let i = 0; i < clients; i++) {
  setTimeout(
    () => {
      const t0 = Date.now();
      const ws = new WebSocket(url);
      sockets.push(ws);
      ws.on('open', () => {
        opened++;
        connectMs.push(Date.now() - t0);
      });
      let first = true;
      ws.on('message', (d) => {
        const raw = d.toString();
        if (first) {
          first = false;
          helloMs.push(Date.now() - t0);
          helloBytes.push(raw.length);
        } else frames++;
      });
      ws.on('close', (code) => closes.set(code, (closes.get(code) ?? 0) + 1));
      ws.on('error', () => errors++);
    },
    (i / clients) * ramp,
  );
}

const poll = setInterval(async () => {
  const r = await fetch(ready, { signal: AbortSignal.timeout(4000) })
    .then((x) => x.json() as Promise<{ heapMb?: number; rssMb?: number; sockets?: number; engine?: string }>)
    .catch(() => null);
  console.log(
    `t+${Math.round(process.uptime())}s open ${sockets.filter((s) => s.readyState === 1).length}/${clients}  frames ${frames}  errors ${errors}` +
      (r
        ? `  | server heap ${r.heapMb} MB, rss ${r.rssMb} MB, sockets ${r.sockets}, engine ${r.engine}`
        : '  | /v1/ready did not answer'),
  );
}, 5000);

setTimeout(() => {
  clearInterval(poll);
  for (const s of sockets) s.close();
  console.log('\n--- result ---');
  console.log(`connected ${opened}/${clients}, errors ${errors}`);
  console.log(`connect ms  p50 ${pct(connectMs, 0.5)}  p95 ${pct(connectMs, 0.95)}  max ${pct(connectMs, 1)}`);
  console.log(`hello ms    p50 ${pct(helloMs, 0.5)}  p95 ${pct(helloMs, 0.95)}  max ${pct(helloMs, 1)}`);
  console.log(`hello bytes p50 ${pct(helloBytes, 0.5)}  max ${pct(helloBytes, 1)}`);
  console.log(`frames received ${frames} (${Math.round(frames / (hold / 1000))}/s across all clients)`);
  console.log('closed by code:', Object.fromEntries(closes));
  setTimeout(() => process.exit(0), 500);
}, ramp + hold);
