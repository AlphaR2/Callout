// @ts-check
// Local server shaped like the Vercel deploy: the apps at / and /watch, the room API at /v1.
//   node scripts/dev.mjs [port] [--test-build] [--pg]
//     --test-build  serve home/producer-v7.html (with the test seat) instead of public/index.html (the release)
//     --pg          keep rooms in an in-process Postgres (PGlite) instead of memory
// Rooms can be created here (ED_ALLOW_DEV_HOST=1), as on a protected preview. The signing secret is a dev value unless
// run under `scripts/secrets.sh run --`.
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from '../server/http.js';
import { memoryStore } from '../server/store/memory.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv.find(a => /^\d+$/.test(a)) || 4173);
process.env.ROOM_SIGNING_SECRET = process.env.ROOM_SIGNING_SECRET || 'dev-only-signing-secret-not-for-deploys-0001';
let store = memoryStore();
if (process.argv.includes('--pg')) { const { PGlite } = await import('@electric-sql/pglite'); const { pgStore, migrate } = await import('../server/store/pg.js'); const db = new PGlite(); await migrate(db); store = pgStore(db); }
const passPort = Number((process.argv.find(a => a.startsWith('--pass-port=')) || '').split('=')[1] || 0);
const api = createApi(store, { env: { ED_ALLOW_DEV_HOST: '1', ...(passPort ? { ED_INVITE_ORIGIN: 'http://127.0.0.1:' + passPort } : {}) } });
const passApi = createApi(store, { env: {}, publicOnly: true });
const page = p => {
  if (p === '/' || p === '/index.html') return process.argv.includes('--test-build') ? join(ROOT, 'home/producer-v7.html') : join(ROOT, 'public/index.html');
  if (p === '/watch' || p === '/watch.html') return join(ROOT, 'public/watch.html');
  return null;
};
// --protect: the console behaves like a protected Vercel preview — every request needs the sign-in cookie (set by /__login)
const PROTECT = process.argv.includes('--protect');
function serve(api, page, guard) { return async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (guard && u.pathname === '/__login') { res.writeHead(302, { 'set-cookie': 'ed_dev_auth=1; Path=/; HttpOnly; SameSite=Lax', location: '/' }); return res.end(); }
  if (guard && !/(^|;\s*)ed_dev_auth=1(;|$)/.test(req.headers.cookie || '')) { res.writeHead(401, { 'content-type': 'text/plain' }); return res.end('sign in first (like Vercel Authentication)'); }
  if (u.pathname.startsWith('/v1/') || u.pathname === '/v1') {
    let body = ''; for await (const c of req) { body += c; if (body.length > 20000) break; }
    const out = await api({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: req.headers, body: body || null });
    res.writeHead(out.status, out.headers); return res.end(JSON.stringify(out.body));
  }
  const f = page(u.pathname);
  if (!f || !existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(readFileSync(f));
}; }
http.createServer(serve(api, page, PROTECT)).listen(port, () => console.log(`EarnDuel dev · http://localhost:${port} · store ${store.kind}`));
// --pass-port=N: the public pass site (R301) on its own port, same store, invitee routes only
const passPage = p => (p === '/' || p === '/index.html') ? join(ROOT, 'public-pass/index.html') : null;
if (passPort) http.createServer(serve(passApi, passPage)).listen(passPort, () => console.log(`EarnDuel pass site · http://127.0.0.1:${passPort}`));
