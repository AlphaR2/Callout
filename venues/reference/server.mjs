// The reference venue: a paper-money trading venue that behaves like a real partner, run as its own service.
//   node venues/reference/server.mjs [port]        (scripts/venue-reference.mjs; `npm run venue`)
// It owns accounts, funds (paper credit), prices, orders and fills. EarnDuel tells it what the contest is doing
// (register a contest, create a seat's account, open or lock trading, flatten, close) and it tells EarnDuel what
// happened (account, order, fill, position and snapshot events). It never learns a player's identity beyond a handle.
// No sign-in and no signing for paper: the session in the widget's URL is the key (a real venue would use its own login
// and sign its events; docs/VENUES.md section 4). A signature header is added when VENUE_REFERENCE_SECRET is set.
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHmac, randomBytes } from 'node:crypto';
import { MARKETS, FEES, RULES, createMarkets, createAccount, placeOrder, cancelOrder, closePosition, flatten, sweep, snapshotOf, equity } from './engine.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..');
// the chart library the widget draws with, from this package's own dependencies
const LWC = (() => { try { return join(dirname(createRequire(import.meta.url).resolve('lightweight-charts/package.json')), 'dist', 'lightweight-charts.standalone.production.js'); } catch { return ''; } })();
export function createVenue(opts = {}) {
  const env = opts.env || process.env, now = opts.now || Date.now;
  const EARNDUEL = String(env.EARNDUEL_URL || 'http://localhost:4000').replace(/\/$/, ''), EVENTS_URL = opts.eventsUrl || EARNDUEL + '/v1/venues/reference/events';
  const SECRET = env.VENUE_REFERENCE_SECRET || '', FILE = opts.file === undefined ? join(ROOT, '.data', 'venue-reference.json') : opts.file;
  const ANCESTORS = env.ED_FRAME_ANCESTORS || 'http://localhost:* http://127.0.0.1:* https://*.vercel.app';
  const doFetch = opts.fetch || globalThis.fetch;
  let saved = null; try { if (FILE && existsSync(FILE)) saved = JSON.parse(readFileSync(FILE, 'utf8')); } catch { saved = null; }
  const markets = createMarkets({ seed: opts.seed || 11, now, saved: saved && saved.markets });
  const contests = new Map(Object.entries((saved && saved.contests) || {})), accounts = new Map(), sessions = new Map(Object.entries((saved && saved.sessions) || {}));
  for (const a of Object.values((saved && saved.accounts) || {})) accounts.set(a.id, a);
  const evs = new Map(Object.entries((saved && saved.events) || {})), seqs = new Map(Object.entries((saved && saved.seqs) || {})), outbox = (saved && saved.outbox) || [];
  const hist = new Map(); // account → [{t, snap}] for the spectator's delay
  const clients = new Set(); const log = [];
  const fail = { paused: false, dupe: false, reorder: false, dropNext: 0, down: false };
  const stat = { sent: 0, failed: 0, lastError: '', lastOk: 0 };
  const note = (m) => { log.unshift({ at: now(), m }); if (log.length > 80) log.length = 80; };
  const uid = p => p + '_' + randomBytes(5).toString('hex');

  /* ---------------- events out ---------------- */
  function emit(acct, type, data) {
    const seq = (seqs.get(acct.id) || 0) + 1; seqs.set(acct.id, seq);
    const e = { id: uid('evt'), type, account: acct.id, contest: acct.contest, seat: acct.seat, handle: acct.handle, seq, ts: now(), data };
    const l = evs.get(acct.id) || []; l.push(e); if (l.length > 4000) l.shift(); evs.set(acct.id, l);
    if (fail.dropNext > 0 && type !== 'balance.snapshot' && type !== 'position.snapshot') { fail.dropNext--; note('dropped ' + type + ' #' + seq + ' (break it)'); return e; }
    outbox.push(e); return e;
  }
  async function deliver() {
    if (fail.paused || fail.down || !outbox.length) return;
    let batch = outbox.slice(0, 25); if (fail.reorder && batch.length > 1) batch = batch.slice().reverse();
    const body = JSON.stringify({ events: batch }), headers = { 'content-type': 'application/json' };
    if (SECRET) { const ts = String(Math.floor(now() / 1000)); headers['x-ed-key-id'] = 'ref_k1'; headers['x-ed-timestamp'] = ts; headers['x-ed-signature'] = 'v1=' + createHmac('sha256', SECRET).update(ts + '.' + body).digest('hex'); }
    try {
      const r = await doFetch(EVENTS_URL, { method: 'POST', headers, body });
      if (r.ok) { outbox.splice(0, batch.length); stat.sent += batch.length; stat.lastOk = now(); stat.lastError = ''; if (fail.dupe) { try { await doFetch(EVENTS_URL, { method: 'POST', headers, body }); note('sent a batch twice (break it)'); } catch {} } }
      else { stat.failed++; stat.lastError = 'EarnDuel answered ' + r.status; }
    } catch (e) { stat.failed++; stat.lastError = 'EarnDuel unreachable'; }
  }

  /* ---------------- contests, accounts, trading state ---------------- */
  const open = (c, t = now()) => !!c && c.trading.state === 'open' && t >= (c.trading.effectiveAt || 0);
  function control(method, path, body) {
    let m;
    if ((m = /^\/contests\/([^/]+)$/.exec(path)) && method === 'PUT') {
      const c = contests.get(m[1]) || { id: m[1], createdAt: now(), trading: { state: 'locked', effectiveAt: 0 }, announce: [] };
      Object.assign(c, { name: String(body.name || c.name || 'Contest').slice(0, 60), startBalance: Number(body.startBalance) || c.startBalance || 10000, markets: Array.isArray(body.markets) && body.markets.length ? body.markets : (c.markets || MARKETS.map(x => x.id)), rules: body.rules || c.rules || RULES });
      contests.set(c.id, c); note('contest ' + c.id + ' registered'); return { status: 200, body: { ok: true, contest: c.id } };
    }
    if ((m = /^\/contests\/([^/]+)\/accounts$/.exec(path)) && method === 'POST') {
      const c = contests.get(m[1]); if (!c) return { status: 404, body: { error: 'no_contest' } };
      const seat = String(body.seat || ''), handle = String(body.handle || 'player').slice(0, 24); if (!seat) return { status: 400, body: { error: 'seat_required' } };
      let a = [...accounts.values()].find(x => x.contest === c.id && x.seat === seat);
      if (!a) { a = createAccount({ id: uid('acc'), contest: c.id, seat, handle, start: c.startBalance }); accounts.set(a.id, a); emit(a, 'account.funded', { start: a.start, currency: 'USD', kind: 'paper credit' }); /* VCP 1.0: no account.linked event (linking is per player, not per contest); the contest stream starts here */ note('account ' + a.id + ' for ' + seat); }
      else a.handle = handle;
      let s = [...sessions.entries()].find(([, v]) => v.account === a.id && v.mode === 'player'); if (!s) { const key = randomBytes(18).toString('base64url'); sessions.set(key, { account: a.id, mode: 'player' }); s = [key]; }
      return { status: 200, body: { account: a.id, status: 'funded', startBalance: a.start, session: s[0], widget: '/widget?s=' + s[0] + '&mode=player' } };
    }
    if ((m = /^\/contests\/([^/]+)\/spectate$/.exec(path)) && method === 'POST') {
      const c = contests.get(m[1]), a = c && [...accounts.values()].find(x => x.contest === c.id && x.seat === String(body.seat)); if (!a) return { status: 404, body: { error: 'no_account' } };
      const key = randomBytes(18).toString('base64url'); const delaySec = Math.max(0, Math.min(300, Number(body.delaySec) || 60)); sessions.set(key, { account: a.id, mode: 'spectator', delaySec });
      return { status: 200, body: { session: key, widget: '/widget?s=' + key + '&mode=spectator', delaySec } };
    }
    if ((m = /^\/contests\/([^/]+)\/trading$/.exec(path)) && method === 'PUT') {
      const c = contests.get(m[1]); if (!c) return { status: 404, body: { error: 'no_contest' } };
      const st = ['open', 'locked', 'closed', 'close_only'].includes(body.state) ? body.state : null; if (!st) return { status: 400, body: { error: 'bad_state' } };
      if (c.trading.state === 'closed') return { status: 200, body: { ok: true, trading: c.trading } }; // a closed contest stays closed
      c.trading = { state: st, effectiveAt: Number(body.effectiveAt) || now(), reason: String(body.reason || '').slice(0, 80) }; note('trading ' + st + ' for ' + c.id);
      for (const a of accounts.values()) if (a.contest === c.id) snapshot(a, true);
      push(); return { status: 200, body: { ok: true, trading: c.trading } };
    }
    if ((m = /^\/contests\/([^/]+)\/flatten$/.exec(path)) && method === 'POST') {
      const c = contests.get(m[1]); if (!c) return { status: 404, body: { error: 'no_contest' } }; let n = 0;
      for (const a of accounts.values()) if (a.contest === c.id && (!body.seat || a.seat === body.seat)) { const r = flatten(a, markets, { now: now() }); report(a, r); n += r.closed.length; snapshot(a, true); }
      note('flatten ' + (body.seat || 'all') + ': ' + n + ' closed'); return { status: 200, body: { ok: true, closed: n } };
    }
    if ((m = /^\/contests\/([^/]+)\/close$/.exec(path)) && method === 'POST') {
      const c = contests.get(m[1]); if (!c) return { status: 404, body: { error: 'no_contest' } };
      for (const a of accounts.values()) if (a.contest === c.id) { report(a, flatten(a, markets, { now: now() })); snapshot(a, true); }
      c.trading = { state: 'closed', effectiveAt: now(), reason: 'contest closed' }; c.closedAt = now(); note('contest ' + c.id + ' closed'); push(); return { status: 200, body: { ok: true } };
    }
    if ((m = /^\/contests\/([^/]+)\/announce$/.exec(path)) && method === 'POST') {
      const c = contests.get(m[1]); if (!c) return { status: 404, body: { error: 'no_contest' } }; c.announce.unshift({ at: now(), text: String(body.text || '').slice(0, 120), kind: String(body.kind || 'info') }); c.announce.length = Math.min(c.announce.length, 10); return { status: 200, body: { ok: true } };
    }
    if ((m = /^\/accounts\/([^/]+)\/events$/.exec(path)) && method === 'GET') {
      const a = accounts.get(m[1]); if (!a) return { status: 404, body: { error: 'no_account' } }; const after = Number(body.after) || 0;
      return { status: 200, body: { events: (evs.get(a.id) || []).filter(e => e.seq > after).slice(0, 500) } };
    }
    return { status: 404, body: { error: 'not_found' } };
  }

  /* ---------------- trading ---------------- */
  function report(a, r) {
    for (const f of r.fills || []) emit(a, 'order.filled', { order: f.order, fill: f.id, market: f.market, side: f.side, qty: f.qty, price: f.price, fee: f.fee, effect: f.effect, realized: f.realized, balance: snapshotOf(a, markets).balance });
    for (const c of r.closed || []) emit(a, 'position.closed', c);
  }
  function snapshot(a, force) {
    const c = contests.get(a.contest), s = snapshotOf(a, markets), has = Object.keys(a.positions).length > 0;
    const h = hist.get(a.id) || []; h.push({ t: now(), s }); while (h.length > 400) h.shift(); hist.set(a.id, h);
    if (!force && !(open(c) || has)) return;
    emit(a, 'balance.snapshot', { equity: s.equity, balance: s.balance, unrealized: s.unrealized, margin: s.margin, start: s.start, realized: s.realized, fees: s.fees });
    emit(a, 'position.snapshot', { positions: s.positions });
  }
  function order(sessionKey, body) {
    const ses = sessions.get(sessionKey); if (!ses || ses.mode !== 'player') return { status: 403, body: { error: 'not_a_player_session' } };
    const a = accounts.get(ses.account), c = contests.get(a.contest);
    const closeOnly = c.trading.state === 'close_only', win = open(c) || closeOnly;
    if (!win) { const why = c.trading.state === 'closed' ? 'trading_closed' : 'trading_locked'; emit(a, 'order.rejected', { reason: why, market: body.market, side: body.side, qty: body.qty }); return { status: 409, body: { error: why, message: why === 'trading_closed' ? 'The contest is over.' : 'Trading is locked until the next bell.' } }; }
    const r = placeOrder(a, markets, { ...body, reduceOnly: body.reduceOnly || closeOnly }, { now: now() });
    if (r.rejected) { emit(a, 'order.rejected', { reason: r.rejected.reason, market: body.market, side: body.side, qty: body.qty }); return { status: 422, body: { error: r.rejected.reason, message: REASONS[r.rejected.reason] || r.rejected.reason } }; }
    emit(a, 'order.placed', { order: r.order.id, market: r.order.market, side: r.order.side, type: r.order.type, qty: r.order.qty, price: r.order.price, lev: r.order.lev });
    report(a, r); snapshot(a, true); push(); return { status: 200, body: { order: r.order, fills: r.fills } };
  }
  const REASONS = { insufficient_margin: 'Not enough free margin for that size.', max_open_positions: 'The contest allows three open positions at most.', size_too_small: 'That size is below the minimum lot.', spot_cannot_short: 'Spot markets cannot be sold short.', reduce_only: 'That order would add to the position.', bad_price: 'Enter a limit price.', unknown_market: 'Unknown market.', bad_side: 'Choose buy or sell.' };

  /* ---------------- the tick ---------------- */
  let lastSnap = 0, lastSave = 0;
  function tick() {
    markets.step(); const t = now();
    for (const a of accounts.values()) { const r = sweep(a, markets, { now: t }); if (r.fills.length || r.closed.length) { report(a, r); snapshot(a, true); } }
    if (t - lastSnap >= 2000) { lastSnap = t; for (const a of accounts.values()) snapshot(a, false); }
    push();
    if (FILE && t - lastSave > 5000) { lastSave = t; save(); }
  }
  function save() { try { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify({ markets: markets.save(), contests: Object.fromEntries(contests), accounts: Object.fromEntries(accounts), sessions: Object.fromEntries(sessions), events: Object.fromEntries([...evs].map(([k, v]) => [k, v.slice(-1500)])), seqs: Object.fromEntries(seqs), outbox: outbox.slice(0, 2000) })); } catch {} }

  /* ---------------- what a widget sees ---------------- */
  const delayedMid = (id, until) => { const c = markets.candles(id, 1, until, 1)[0]; return c ? c.close : markets.M[id].mid; };
  function viewFor(ses, market) {
    const a = accounts.get(ses.account), c = contests.get(a.contest), spec = ses.mode === 'spectator', t = now(), until = spec ? t - ses.delaySec * 1000 : t;
    const ticks = {}; for (const m of MARKETS) { const mid = spec ? delayedMid(m.id, until) : markets.M[m.id].mid, bk = markets.book(m.id, t), h = markets.M[m.id].candles; ticks[m.id] = { mid, bid: spec ? mid : bk.bid, ask: spec ? mid : bk.ask, open: h.length ? h[Math.max(0, h.length - 3600)].open : mid }; }
    let snap = snapshotOf(a, markets); if (spec) { const h = (hist.get(a.id) || []).filter(x => x.t <= until); snap = h.length ? h[h.length - 1].s : snapshotOf(a, markets); }
    const bk = market && markets.M[market] ? markets.book(market, t) : null;
    return { t, mode: ses.mode, delaySec: spec ? ses.delaySec : 0, trading: { state: c.trading.state, effectiveAt: c.trading.effectiveAt, reason: c.trading.reason || '' }, contest: { id: c.id, name: c.name }, account: { id: a.id, handle: a.handle, seat: a.seat, ack: a.ack, ...snap, orders: spec ? [] : a.orders.slice(-30), fills: spec ? [] : a.fills.slice(-40).reverse(), closed: a.closed }, ticks, book: spec ? null : bk, announce: c.announce.slice(0, 3) };
  }
  function push() { for (const cl of clients) { try { cl.res.write('data: ' + JSON.stringify(viewFor(cl.ses, cl.market)) + '\n\n'); } catch { clients.delete(cl); } } }

  /* ---------------- http ---------------- */
  const read = req => new Promise(res => { let b = ''; req.on('data', c => { b += c; if (b.length > 40000) req.destroy(); }); req.on('end', () => { try { res(b ? JSON.parse(b) : {}); } catch { res({}); } }); });
  const js = (res, st, o, extra = {}) => { res.writeHead(st, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }); res.end(JSON.stringify(o)); };
  const file = (res, p, type, extra = {}) => { if (!existsSync(p)) { res.writeHead(404); return res.end('not found'); } res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...extra }); res.end(readFileSync(p)); };
  const FRAME = { 'content-security-policy': 'frame-ancestors ' + ANCESTORS, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, s = u.searchParams.get('s') || req.headers['x-session'] || '';
    try {
      if (p === '/' ) { res.writeHead(302, { location: '/admin' }); return res.end(); }
      if (p === '/widget') return file(res, join(HERE, 'widget.html'), 'text/html; charset=utf-8', FRAME);
      if (p === '/admin') return file(res, join(HERE, 'admin.html'), 'text/html; charset=utf-8', { 'x-frame-options': 'DENY' });
      if (p === '/vendor/lwc.js') return file(res, LWC, 'text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=86400' });
      if (p.startsWith('/api/earnduel/v1/')) { const body = req.method === 'GET' ? Object.fromEntries(u.searchParams) : await read(req); const out = control(req.method, p.slice('/api/earnduel/v1'.length), body); return js(res, out.status, out.body); }
      if (p === '/api/health') return js(res, 200, { ok: true, venue: 'reference', markets: MARKETS.map(m => m.id), contests: contests.size, accounts: accounts.size, outbox: outbox.length, delivering: !fail.paused && !fail.down });
      if (p === '/api/admin') return js(res, 200, { fail, stat, log, outbox: outbox.length, eventsUrl: EVENTS_URL, contests: [...contests.values()].map(c => ({ ...c, accounts: [...accounts.values()].filter(a => a.contest === c.id).map(a => ({ id: a.id, seat: a.seat, handle: a.handle, ...snapshotOf(a, markets), orders: a.orders.length, fills: a.fills.length, seq: seqs.get(a.id) || 0 })) })), recent: [...evs.values()].flat().sort((x, y) => y.ts - x.ts).slice(0, 40) });
      if (p === '/api/admin/fail' && req.method === 'POST') { const b = await read(req); for (const k of ['paused', 'dupe', 'reorder', 'down']) if (k in b) fail[k] = !!b[k]; if (b.dropNext != null) fail.dropNext = Math.max(0, Math.min(20, Number(b.dropNext) || 0)); note('break it: ' + JSON.stringify(fail)); return js(res, 200, { fail }); }
      const ses = sessions.get(s);
      if (p.startsWith('/api/') && !ses) return js(res, 401, { error: 'no_session', message: 'This contest account link is not valid. Open it again from your EarnDuel page.' });
      if (p === '/api/me') { const a = accounts.get(ses.account), c = contests.get(a.contest); return js(res, 200, { mode: ses.mode, delaySec: ses.delaySec || 0, account: a.id, handle: a.handle, seat: a.seat, ack: a.ack, start: a.start, contest: { id: c.id, name: c.name, rules: c.rules }, markets: MARKETS, fees: FEES, brand: 'Test venue' }); }
      if (p === '/api/ack' && req.method === 'POST') { const a = accounts.get(ses.account); a.ack = true; return js(res, 200, { ok: true }); }
      if (p === '/api/candles') { const id = u.searchParams.get('market') || 'SOL-PERP'; if (!markets.M[id]) return js(res, 404, { error: 'unknown_market' }); const tf = [5, 15, 60, 300].includes(+u.searchParams.get('tf')) ? +u.searchParams.get('tf') : 15; return js(res, 200, { market: id, tf, candles: markets.candles(id, tf, ses.mode === 'spectator' ? now() - ses.delaySec * 1000 : Infinity, 300) }); }
      if (p === '/api/orders' && req.method === 'POST') { const out = order(s, await read(req)); return js(res, out.status, out.body); }
      if (p.startsWith('/api/orders/') && req.method === 'DELETE') { if (ses.mode !== 'player') return js(res, 403, { error: 'read_only' }); const a = accounts.get(ses.account), o = cancelOrder(a, p.split('/')[3]); if (o) { emit(a, 'order.rejected', { reason: 'cancelled', order: o.id, market: o.market }); push(); } return js(res, o ? 200 : 404, { ok: !!o }); }
      if (p.startsWith('/api/positions/') && p.endsWith('/close') && req.method === 'POST') { if (ses.mode !== 'player') return js(res, 403, { error: 'read_only' }); const a = accounts.get(ses.account), c = contests.get(a.contest); if (!(open(c) || c.trading.state === 'close_only')) return js(res, 409, { error: 'trading_locked', message: 'Trading is locked until the next bell.' }); const r = closePosition(a, markets, decodeURIComponent(p.split('/')[3]), { now: now() }); report(a, r); snapshot(a, true); push(); return js(res, 200, { fills: r.fills, closed: r.closed }); }
      if (p === '/api/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); const cl = { res, ses, market: u.searchParams.get('market') || 'SOL-PERP' }; clients.add(cl);
        res.write('retry: 1500\n\ndata: ' + JSON.stringify(viewFor(ses, cl.market)) + '\n\n'); req.on('close', () => clients.delete(cl)); return;
      }
      js(res, 404, { error: 'not_found' });
    } catch (e) { console.error('venue', e); try { js(res, 500, { error: 'server_error' }); } catch {} }
  });
  let t1 = null, t2 = null;
  return {
    server, markets, accounts, contests, sessions, events: evs, outbox, fail, stat, control, order, tick, deliver, snapshot, save,
    listen(port) { return new Promise(r => { server.listen(port, () => { t1 = setInterval(tick, 500); t2 = setInterval(() => { deliver(); }, 400); r(server.address().port); }); }); },
    close() { clearInterval(t1); clearInterval(t2); for (const c of clients) { try { c.res.end(); } catch {} } clients.clear(); return new Promise(r => server.close(() => r())); }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const v = createVenue({ file: process.env.VENUE_STATE_FILE || undefined }), port = Number(process.argv.find(a => /^\d{4,5}$/.test(a)) || process.env.VENUE_PORT || 4175);
  v.listen(port).then(p => console.log(`Reference Venue · http://localhost:${p} (widget /widget, back office /admin) · events to ${process.env.EARNDUEL_URL || 'http://localhost:4000'}`));
  process.on('SIGINT', () => { v.save(); process.exit(0); });
}
