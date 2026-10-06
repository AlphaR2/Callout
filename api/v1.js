// @ts-check
// Vercel Function: every /v1/* request (rewritten here by vercel.json) goes to the one handler in server/http.js.
// Secrets arrive as Vercel environment variables; none of them is ever sent to a browser.
import pg from 'pg';
import { createApi } from '../server/http.js';
import { pgStore, migrate } from '../server/store/pg.js';
import { memoryStore } from '../server/store/memory.js';

let ready = null;
function boot() {
  if (ready) return ready;
  ready = (async () => {
    if (!process.env.DATABASE_URL) return createApi(memoryStore(), { publicOnly: process.env.ED_PUBLIC === '1' }); // a preview without a database: works, forgets on cold start
    // TLS is verified by the ssl option itself; sslmode is dropped from the URL so pg does not reinterpret it
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL.replace(/([?&])sslmode=[^&]*(&|$)/, '$1').replace(/[?&]$/, ''), max: 3, ssl: { rejectUnauthorized: true } });
    await migrate(pool);
    return createApi(pgStore(pool), { publicOnly: process.env.ED_PUBLIC === '1' });
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

/* R416 · the raw bytes reach the handler: a venue's signature is over the exact body it sent (a parsed-and-reprinted body would not match) */
export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const path = '/v1/' + String(url.searchParams.get('p') || '').replace(/^\/+/, '');
  url.searchParams.delete('p');
  let body = req.body;
  if (body === undefined && req.method !== 'GET') body = await new Promise(r => { let s = ''; req.on('data', c => { s += c; if (s.length > 20000) req.destroy(); }); req.on('end', () => r(s || null)); });
  const api = await boot();
  const out = await api({ method: req.method, path, query: Object.fromEntries(url.searchParams), headers: req.headers, body });
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.statusCode = out.status;
  res.end(JSON.stringify(out.body));
}
