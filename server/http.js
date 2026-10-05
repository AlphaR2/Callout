// The /v1 API as one pure function: handle({ method, path, query, headers, body }) → { status, headers, body }.
// The Vercel adapter (api/v1.js) and the tests call the same thing.
import { createRoomService, ApiError } from './lib/rooms.js';
import { sign, verify, newId } from './lib/crypto.js';

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const ok = (body, status = 200, extra = {}) => ({ status, headers: { ...JSON_H, ...extra }, body });
const err = (status, code, message) => ({ status, headers: JSON_H, body: { error: { code, message } } });
// the seat link the apps already read (ed-rec7.js PASSHOLD, R296): #contest=<room>&role=seat&pass=<token>
const passLink = (roomId, token) => '/#contest=' + encodeURIComponent(roomId) + '&role=seat&pass=' + encodeURIComponent(token);

export function createApi(store, opts = {}) {
  const rooms = createRoomService(store, opts.clock);
  const env = opts.env || process.env;
  const bearer = h => { const a = h.authorization || h.Authorization || ''; return a.startsWith('Bearer ') ? verify(a.slice(7)) : null; };
  const host = (h, roomId) => { const c = bearer(h); if (!c || c.role !== 'host' || c.r !== roomId) throw new ApiError(403, 'not_host', 'only this room’s host can do that'); return c; };

  // Until Privy (P2) there is no sign-in: a room can be created only where ED_ALLOW_DEV_HOST=1 (tests, local, protected previews).
  function identity(h) {
    if (env.ED_ALLOW_DEV_HOST === '1') return { edId: 'ed_' + (String(h['x-ed-dev-host'] || 'devhost').toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 24).padEnd(6, '0')), name: 'Host' };
    throw new ApiError(501, 'signin_pending', 'sign-in arrives with Privy (P2); rooms cannot be created on this deployment yet');
  }

  const routes = [
    ['GET', /^\/v1\/health$/, async () => ok({ ok: true, store: store.kind, at: Date.now() })],
    ['POST', /^\/v1\/rooms$/, async (m, req) => {
      const who = identity(req.headers), room = await rooms.create(who, req.body || {});
      return ok({ room, hostToken: sign({ r: room.id, role: 'host', sub: who.edId }) }, 201);
    }],
    // the room as a viewer sees it, cached at the edge for 2 s (D4: viewers never hold a socket)
    ['GET', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})$/, async (m, req) => {
      const room = await rooms.get(m[1]), isHost = (() => { const c = bearer(req.headers); return c && c.role === 'host' && c.r === room.id; })();
      return isHost ? ok({ room }) : ok({ room: rooms.view(room, 'viewer') }, 200, { 'cache-control': 'public, max-age=0, s-maxage=2, stale-while-revalidate=4' });
    }],
    ['GET', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/events$/, async (m, req) => {
      await rooms.get(m[1]); const after = Math.max(0, parseInt(req.query.after || '0', 10) || 0);
      return ok({ events: await rooms.events(m[1], after, 500) }, 200, { 'cache-control': 'public, max-age=0, s-maxage=2' });
    }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/invites$/, async (m, req) => {
      host(req.headers, m[1]); const pass = await rooms.invite(m[1], req.body || {});
      return ok({ pass, link: passLink(m[1], pass.token) }, 201);
    }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/passes\/(ps_[0-9a-z]{8,32})\/revoke$/, async (m, req) => { host(req.headers, m[1]); return ok({ pass: await rooms.revoke(m[1], m[2]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/doors$/, async (m, req) => { host(req.headers, m[1]); return ok({ room: await rooms.doors(m[1]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/ring$/, async (m, req) => { host(req.headers, m[1]); return ok({ room: await rooms.ring(m[1]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/close$/, async (m, req) => { host(req.headers, m[1]); return ok({ room: await rooms.close(m[1], (req.body || {}).why || 'host') }); }],
    // the invitee's side: opening the link, accepting, joining, ready (R275). The token is the capability until Privy.
    ['GET', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})$/, async (m) => {
      const { room, pass } = await rooms.advance(m[1], 'opened');
      return ok({ room: { id: room.id, name: room.name, play: room.play, size: room.size, state: room.state, timing: room.timing, place: room.place || null, drum: room.drum },
        pass: { id: pass.id, name: pass.name, seat: pass.seat || null, status: pass.status } });
    }],
    ['POST', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/(accept|join|ready)$/, async (m) => {
      const to = { accept: 'accepted', join: 'joined', ready: 'ready' }[m[2]];
      const { room, pass } = await rooms.advance(m[1], to);
      return ok({ pass: { id: pass.id, name: pass.name, seat: pass.seat || null, status: pass.status }, seatToken: sign({ r: room.id, role: 'seat', sub: pass.id, seat: pass.seat || null }) });
    }]
  ];

  return async function handle(req) {
    const path = String(req.path || '/').replace(/\/+$/, '') || '/';
    req.headers = Object.fromEntries(Object.entries(req.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    req.query = req.query || {};
    if (req.body && typeof req.body === 'string') { try { req.body = JSON.parse(req.body); } catch { return err(400, 'bad_json', 'the body is not JSON'); } }
    if (req.body && JSON.stringify(req.body).length > 16384) return err(413, 'too_big', 'the body is too large');
    let allowed = false;
    for (const [method, re, fn] of routes) {
      const m = re.exec(path); if (!m) continue; allowed = true;
      if (method !== req.method) continue;
      try { return await fn(m, req); }
      catch (e) { if (e instanceof ApiError || e.status) return err(e.status || 500, e.code || 'error', e.message); console.error(e); return err(500, 'error', 'something went wrong'); }
    }
    return allowed ? err(405, 'method', 'method not allowed') : err(404, 'not_found', 'no such endpoint');
  };
}
export { newId };
