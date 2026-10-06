// Check a venue the way EarnDuel will use it (R415): `node scripts/venue-check.mjs [venueId] [--api http://localhost:4173]`
// Needs the app running (scripts/start.sh) with ED_ALLOW_DEV_HOST on, and the venue configured on the server. It makes a throwaway
// room on that venue and walks the integration: the venue is ready, a guest's account is made and funded, the widget address
// answers and may be framed by us, trading opens and locks, the venue's own events arrive and fold, flatten and close work.
// For a partner (NectarFi) run it against their sandbox once their address and secret are in the environment.
const venue = process.argv.find((a, i) => i > 1 && !a.startsWith('--') && process.argv[i - 1] !== '--api') || 'reference';
const API = (process.argv.includes('--api') ? process.argv[process.argv.indexOf('--api') + 1] : 'http://localhost:4173').replace(/\/$/, '');
let ok = 0, bad = 0; const row = (n, pass, d = '') => { (pass ? ok++ : bad++); console.log((pass ? '  ok   ' : '  FAIL ') + n + (d ? ' · ' + d : '')); };
const call = async (m, p, b, tok, h) => { const r = await fetch(API + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...(h || {}) }, body: b ? JSON.stringify(b) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, body: j, headers: r.headers }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
console.log('Checking venue "' + venue + '" through ' + API);
const list = (await call('GET', '/v1/venues')).body.venues || [], v = list.find(x => x.id === venue);
row('the server knows this venue', !!v); if (!v) process.exit(1);
row('it is ready (address configured)', v.status === 'ready', v.status + (v.note ? ' · ' + v.note : '')); if (v.status !== 'ready') process.exit(1);
const mk = await call('POST', '/v1/rooms', { name: 'Venue check ' + Date.now().toString(36), play: 'canvas', size: 2, drum: { venue, roundMin: 5 } }); row('a room can be made on it', mk.status === 201, mk.body.error && mk.body.error.message);
const room = mk.body.room, H = mk.body.hostToken; if (!room) process.exit(1);
const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Check Player' }, H)).body.pass; await call('POST', `/v1/invites/${inv.token}/accept`); await call('POST', `/v1/invites/${inv.token}/join`);
const link = await call('POST', `/v1/invites/${inv.token}/venue/link`, {}, null, { origin: 'http://127.0.0.1:4174' });
row('the venue makes and funds a contest account for the seat', link.status === 200 && link.body.venue && link.body.venue.status === 'funded', link.status + ' ' + JSON.stringify(link.body.error || { start: link.body.venue && link.body.venue.start }));
const url = link.body.venue && link.body.venue.url; row('it gives a widget address', !!url, url && url.replace(/s=[\w-]+/, 's=…'));
if (url) { try { const w = await fetch(url.split('#')[0].replace(/&p=.*$/, '')); const xfo = w.headers.get('x-frame-options') || '', csp = w.headers.get('content-security-policy') || ''; row('the widget answers', w.status === 200, w.status);
  row('it may be framed by EarnDuel (no X-Frame-Options DENY; frame-ancestors names our origins)', !/deny|sameorigin/i.test(xfo) && /frame-ancestors/.test(csp) && /localhost|127\.0\.0\.1|earnduel|vercel/.test(csp), 'xfo=' + (xfo || '—') + ' csp=' + csp.slice(0, 90)); } catch (e) { row('the widget answers', false, String(e.message || e)); } }
if (v.launch) { const t = await call('POST', `/v1/invites/${inv.token}/venue/launch`, {}); row('a launch token is issued for the seat', t.status === 200 && !!t.body.token); const j = await call('GET', '/v1/launch/jwks.json'); row('our public key is published', j.status === 200 && j.body.keys && j.body.keys[0].alg === 'EdDSA'); }
const open = await call('POST', `/v1/rooms/${room.id}/venue/trading`, { state: 'open' }, H); row('the venue takes “trading open”', open.status === 200 && open.body.trading.state === 'open', open.status + ' ' + JSON.stringify(open.body.error || ''));
await wait(2600); let board = (await call('GET', `/v1/rooms/${room.id}/venue`, null, H)).body.board;
row('the venue’s own events arrive and fold (account funded, equity known)', !!board && board.rows.length === 1 && board.rows[0].start > 0 && board.rows[0].equity > 0, board ? JSON.stringify(board.rows.map(r => [r.seat, r.start, r.equity])) : 'no board');
const lock = await call('POST', `/v1/rooms/${room.id}/venue/trading`, { state: 'locked', reason: 'check' }, H); row('the venue takes “locked”', lock.status === 200);
const fl = await call('POST', `/v1/rooms/${room.id}/venue/flatten`, {}, H); row('flatten is accepted', fl.status === 200, fl.status + ' ' + JSON.stringify(fl.body.error || fl.body.result || ''));
await call('POST', `/v1/rooms/${room.id}/doors`, {}, H); const cl = await call('POST', `/v1/rooms/${room.id}/close`, {}, H); row('close is accepted', cl.status === 200);
await wait(1500); board = (await call('GET', `/v1/rooms/${room.id}/venue`, null, H)).body.board; row('the venue reports the contest closed', board && board.trading.state === 'closed', board && board.trading.state);
console.log(`\n${ok} ok, ${bad} FAIL`); process.exit(bad ? 1 : 0);
