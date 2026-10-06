// @ts-check
// Local server shaped like the Vercel deploy: the apps at / and /watch, the room API at /v1.
//   node scripts/dev.mjs [port] [--test-build] [--pg]
//     --test-build  serve home/producer-v7.html (with the test seat) instead of public/index.html (the release)
//     --pg          keep rooms in an in-process Postgres (PGlite) instead of memory (forgotten when the server stops)
//     --db          keep rooms in a Postgres on disk (.tmp/pgdata, or ED_DEV_DB): rooms and passes survive a restart (R406)
// Pass emails (R406): with RESEND_API_KEY in the environment (scripts/secrets.sh run -- …) they are really sent; without
// it they land in the dev outbox at http://localhost:PORT/__outbox, so the invite flow can be tested with no account.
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
if (process.argv.includes('--pg') || process.argv.includes('--db')) { const { PGlite } = await import('@electric-sql/pglite'); const { pgStore, migrate } = await import('../server/store/pg.js'); const db = process.argv.includes('--db') ? new PGlite(process.env.ED_DEV_DB || join(ROOT, '.tmp', 'pgdata')) : new PGlite(); await migrate(db); store = pgStore(db); }
const { mailService } = await import('../server/lib/mail.js'); const OUTBOX = []; const mail = mailService(process.env, globalThis.fetch, OUTBOX);
const passPort = Number((process.argv.find(a => a.startsWith('--pass-port=')) || '').split('=')[1] || 0);
const api = createApi(store, { mail, env: { ED_ALLOW_DEV_HOST: '1', ...(passPort ? { ED_INVITE_ORIGIN: 'http://127.0.0.1:' + passPort } : {}) } });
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
  // R406 · the dev outbox: every pass email this server would have sent, newest first
  if (u.pathname === '/__outbox' || u.pathname.startsWith('/__outbox/')) {
    const id = u.pathname.split('/')[2], e = id && OUTBOX.find(x => x.id === id);
    if (e) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(e.html); }
    const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!doctype html><meta charset="utf-8"><title>Dev outbox</title><body style="background:#0B0C0E;color:#F3F3EE;font:15px/1.5 -apple-system,Helvetica,sans-serif;max-width:760px;margin:32px auto;padding:0 16px"><h1 style="font-size:22px">Dev outbox · ' + (mail.mode === 'resend' ? 'emails are really sent (RESEND_API_KEY is set)' : OUTBOX.length + ' email' + (OUTBOX.length === 1 ? '' : 's')) + '</h1><p style="color:#A2A6B0">Pass emails this local server would send. Nothing here left this machine.</p>' + OUTBOX.map(x => '<p style="border-top:1px solid #2A2D33;padding-top:12px"><b>' + esc(x.subject) + '</b><br><span style="color:#A2A6B0">to ' + esc(x.to) + ' · ' + new Date(x.at).toLocaleTimeString() + '</span><br><a style="color:#4FD6C8" href="/__outbox/' + x.id + '">Open the email</a></p>').join('') + '</body>');
  }
  if (u.pathname.startsWith('/v1/') || u.pathname === '/v1') {
    let body = ''; for await (const c of req) { body += c; if (body.length > 20000) break; }
    const out = await api({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers: req.headers, body: body || null });
    res.writeHead(out.status, out.headers); return res.end(JSON.stringify(out.body));
  }
  const f = page(u.pathname);
  if (!f || !existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(readFileSync(f));
}; }
http.createServer(serve(api, page, PROTECT)).listen(port, () => console.log(`EarnDuel dev · http://localhost:${port} · store ${store.kind} · email ${mail.mode}${mail.mode === 'outbox' ? ' (http://localhost:' + port + '/__outbox)' : ''}`));
// --pass-port=N: the public pass site (R301) on its own port, same store, invitee routes only
const passPage = p => (p === '/' || p === '/index.html') ? join(ROOT, 'public-pass/index.html') : null;
if (passPort) http.createServer(serve(passApi, passPage)).listen(passPort, () => console.log(`EarnDuel pass site · http://127.0.0.1:${passPort}`));
