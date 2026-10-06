// @ts-check
// The /v1 API as one pure function: handle({ method, path, query, headers, body }) → { status, headers, body }.
// The Vercel adapter (api/v1.js) and the tests call the same thing.
import { createRoomService, ApiError } from './lib/rooms.js';
import { mailService, passEmail, EMAIL_RE } from './lib/mail.js';
import { passPNG, passSVG } from './lib/passcard.js';
import { sign, verify, newId } from './lib/crypto.js';
import { streamService } from './lib/stream.js';
import { livekitService } from './lib/livekit.js';
import { venueService } from './lib/venues.js';
import { launchService } from './lib/launch.js';

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const ok = (body, status = 200, extra = {}) => ({ status, headers: { ...JSON_H, ...extra }, body });
const err = (status, code, message) => ({ status, headers: JSON_H, body: { error: { code, message } } });
// the seat link the apps already read (ed-rec7.js PASSHOLD, R296): #contest=<room>&role=seat&pass=<token>
const passLink = (roomId, token) => '/#contest=' + encodeURIComponent(roomId) + '&role=seat&pass=' + encodeURIComponent(token);

export function createApi(store, opts = {}) {
  const rooms = createRoomService(store, opts.clock);
  const env = opts.env || process.env;
  const stream = opts.stream || streamService(env);
  const lk = opts.livekit || livekitService(env);
  const mailer = opts.mail || mailService(env);
  const launch = opts.launch || launchService(env, opts.clock);
  const venues = opts.venues || venueService(env, opts.fetch || globalThis.fetch, store, opts.clock);
  /* R415 · the page a guest's venue frame is told to talk to: only an origin, never a path */
  const originOf = req => { const o = String((req.query && req.query.o) || (req.headers && req.headers.origin) || ''); return /^https?:\/\/[a-z0-9.-]+(:\d{2,5})?$/i.test(o) ? o : ''; };
  /* R406 · an email needs a whole link: the public pass site (R301) when there is one, else the address this request came to */
  const publicBase = req => { const o = env.ED_INVITE_ORIGIN; if (o && /^(https:\/\/[a-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1):\d{2,5})$/.test(o)) return o;
    const h = req.headers || {}, host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim(), proto = String(h['x-forwarded-proto'] || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https')).split(',')[0].trim();
    return /^[a-z0-9.-]+(:\d{2,5})?$/i.test(host) && /^https?$/.test(proto) ? proto + '://' + host : null; };
  /* R408 · what an invitee's page may know: the room's facts and clock, and their own pass (never other passes or contacts) */
  const inviteRoom = room => { const h = room.heats && room.heats[0], r1 = h && h.rounds && h.rounds[0];
    return { id: room.id, name: room.name, play: room.play, size: room.size, hostPlays: !!room.hostPlays, state: room.state, timing: room.timing, place: room.place || null, drum: room.drum, tz: room.tz || null,
      doorsAt: room.doorsAt || null, bellAt: room.bellAt || null, endedAt: room.endedAt || null, round: r1 && r1.from ? { name: r1.name, from: r1.from, to: r1.to } : null, realtime: lk.ready }; };
  const invitePass = p => ({ id: p.id, name: p.name, seat: p.seat || null, status: p.status, admit: p.admit || null, devices: p.devices || null, left: p.left || null });
  const bearer = h => { const a = h.authorization || h.Authorization || ''; return a.startsWith('Bearer ') ? verify(a.slice(7)) : null; };
  const host = (h, roomId) => { const c = bearer(h); if (!c || c.role !== 'host' || c.r !== roomId) throw new ApiError(403, 'not_host', 'only this room’s host can do that'); return c; };

  // Until Privy (P2) there is no sign-in: a room can be created only where ED_ALLOW_DEV_HOST=1 (tests, local, protected previews).
  /* R418 · Paper and the paper venue need no sign-in at all. ED_OPEN_ROOMS=1 lets anyone host: each browser is an anonymous host (a random id it keeps),
     and a room's own host token, not an account, is what protects it. What keeps this from being abused is a limit on rooms and on passes per
     address (below), a cap of one pass per seat, and signed venue events. ED_ALLOW_DEV_HOST=1 is the same door for local runs and tests. */
  function identity(h) {
    if (env.ED_OPEN_ROOMS === '1' || env.ED_ALLOW_DEV_HOST === '1') return { edId: 'ed_' + (String(h['x-ed-host'] || h['x-ed-dev-host'] || 'anon').toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 24).padEnd(6, '0')), name: 'Host' };
    throw new ApiError(501, 'signin_pending', 'sign-in arrives with Privy (P2); rooms cannot be created on this deployment yet');
  }
  /* a best-effort limit per address and window (each server instance counts its own; a firewall rule is the hard limit) */
  const hits = new Map(); const clockNow = opts.clock || (() => Date.now());
  const limited = (req, kind, max, windowMs) => { if (env.ED_NO_LIMITS === '1') return; const h = req.headers || {}, ip = String(h['x-forwarded-for'] || h['x-real-ip'] || 'local').split(',')[0].trim(), k = kind + '|' + ip, t = clockNow(), a = (hits.get(k) || []).filter(x => t - x < windowMs);
    if (a.length >= max) throw new ApiError(429, 'slow_down', 'too many ' + kind + ' from this address; try again in a little while'); a.push(t); hits.set(k, a); if (hits.size > 5000) for (const [kk, v] of hits) if (!v.length || t - v[v.length - 1] > windowMs) hits.delete(kk); };

  /** @type {Array<[string, RegExp, (m: RegExpExecArray, req: any) => Promise<any>]>} */
  const routes = [
    ['GET', /^\/v1\/health$/, async () => ok({ ok: true, store: store.kind, stream: stream.ready, realtime: lk.ready, mail: mailer.mode, public: !!opts.publicOnly, invite: env.ED_INVITE_ORIGIN && /^(https:\/\/[a-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1):\d{2,5})$/.test(env.ED_INVITE_ORIGIN) ? env.ED_INVITE_ORIGIN : null, at: Date.now() })],
    ['GET', /^\/v1\/venues$/, async () => ok({ venues: venues.list() })],
    // R415 · our launch-token public key, for a venue that verifies who a guest is (Ed25519, JWKS)
    ['GET', /^\/v1\/launch\/jwks\.json$/, async () => ok(launch.jwks, 200, { 'cache-control': 'public, max-age=300' })],
    // R415 · a venue's server reports what happened: signed (or, for a paper demo venue, plain) events, in order, once
    ['POST', /^\/v1\/venues\/([a-z0-9_-]{2,32})\/events$/, async (m, req) => ok(await venues.ingest(rooms, m[1], req.headers, req.raw || JSON.stringify(req.body || {}), req.body || {}), 202)],
    ['POST', /^\/v1\/rooms$/, async (m, req) => {
      { const b = req.body || {}; if (b.play === 'canvas') { const vid = b.drum && b.drum.venue, v = venues.get(vid); if (!v) throw new ApiError(400, 'unknown_venue', 'choose a venue for a Venues contest'); if (v.status !== 'ready') throw new ApiError(409, 'venue_not_ready', v.name + ' is not ready yet: ' + (v.note || 'waiting for the partner')); } }
      const who = identity(req.headers); limited(req, 'rooms', Number(env.ED_ROOMS_PER_HOUR) || 20, 3600e3); const room = await rooms.create(who, req.body || {});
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
      host(req.headers, m[1]); limited(req, 'passes', Number(env.ED_PASSES_PER_HOUR) || 150, 3600e3); let pass = await rooms.invite(m[1], req.body || {}); const link = passLink(m[1], pass.token);
      // R406 · a contact that is an email address gets the pass by email; the pass records what happened
      if (pass.contact && EMAIL_RE.test(pass.contact)) { const room = await rooms.get(m[1]), base = publicBase(req), full = base ? base + link : null; let res;
        if (!full) res = { status: 'failed', why: 'this server does not know its public address, so it cannot put a working link in an email' };
        else { try { let png = null; try { png = passPNG(room, pass, full); } catch (e) { console.error('pass image', e); } /* R408: the pass itself, under the details */
          res = await mailer.send({ to: pass.contact, ...passEmail({ room, pass, link: full, png }) }); } catch (e) { res = { status: 'failed', why: 'the email could not be sent' }; } }
        pass = await rooms.setPassMail(m[1], pass.id, res); }
      return ok({ pass, link }, 201);
    }],
    // R408 · the host's door: let a ready invitee in, all of them at once, or send one back with a reason
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/passes\/(ps_[0-9a-z]{8,32})\/admit$/, async (m, req) => { host(req.headers, m[1]); { const room = await rooms.get(m[1]), pass = room.passes.find(p => p.id === m[2]); if (pass && venues.of(room) && !(await venues.linked(room, pass))) throw new ApiError(409, 'venue_not_linked', pass.name + ' has not made their ' + venues.of(room).name + ' account yet'); } return ok({ pass: await rooms.admit(m[1], m[2]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/passes\/(ps_[0-9a-z]{8,32})\/sendback$/, async (m, req) => { host(req.headers, m[1]); return ok({ pass: await rooms.sendBack(m[1], m[2], (req.body || {}).why) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/admit-all$/, async (m, req) => { host(req.headers, m[1]); const room = await rooms.get(m[1]);
      if (venues.of(room)) { const out = []; for (const p of room.passes) { if (p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting') && await venues.linked(room, p)) { await rooms.admit(m[1], p.id); out.push(p.id); } } return ok({ admitted: out }); } // R415: a venue room lets in only guests whose account is made
      return ok({ admitted: await rooms.admitAll(m[1]) }); }],
    // R419 · the show's clock, relayed by the host's console, so a guest has it without the live video link
    /* R422 · the watch link without a streaming service: the host posts what the show is doing (live, the bell, the top of the standings, whether a picture is published);
       anyone with the watch link reads it and gets a receive-only token for the room's watch room (the program only, never a player's camera) */
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/watch$/, async (m, req) => { host(req.headers, m[1]); const b = req.body || {}, top = Array.isArray(b.top) ? b.top.slice(0, 8).map(r => ({ n: String(r.n || '').slice(0, 40), net: Math.round(+r.net || 0), out: !!r.out })) : [];
      await store.putDoc(m[1], 'watch', { live: !!b.live, started: !!b.started, ended: !!b.ended, bellAt: +b.bellAt || null, picture: !!b.picture, top, at: (opts.clock || (() => Date.now()))() }); return ok({ ok: true }); }],
    ['GET', /^\/v1\/watch\/(rm_[0-9a-z]{10,32})$/, async m => { const room = await rooms.get(m[1]), w = await store.getDoc(room.id, 'watch'), now = (opts.clock || (() => Date.now()))(), fresh = w && now - w.at < 15000;
      return ok({ room: { name: room.name, play: room.play, size: room.size, drum: room.drum, timing: room.timing || null, hostPlays: !!room.hostPlays, state: room.state, doorsAt: room.doorsAt || null, bellAt: room.bellAt || null, endedAt: room.endedAt || null }, show: fresh ? w : null, realtime: lk.ready }, 200, { 'cache-control': 'no-store' }); }],
    ['POST', /^\/v1\/watch\/(rm_[0-9a-z]{10,32})\/realtime$/, async (m, req) => { limited(req, 'watch', Number(env.ED_WATCH_PER_HOUR) || 600, 3600e3); const room = await rooms.get(m[1]); if (['ended', 'closed'].includes(room.state)) throw new ApiError(409, 'room_over', 'this show has ended');
      const id = 'viewer:' + Math.random().toString(36).slice(2, 12); return ok({ url: lk.url, token: lk.token({ roomId: room.id + '.watch', identity: id, name: 'Viewer', role: 'viewer', ttlSec: 4 * 3600 }), identity: id }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/clock$/, async (m, req) => { host(req.headers, m[1]); const b = req.body || {}; if (typeof b.leftMs !== 'number' || !b.seg) throw new ApiError(400, 'bad_clock', 'a clock needs a segment and the time left'); await store.putDoc(m[1], 'clock', { seg: String(b.seg).slice(0, 40), leftMs: Math.max(0, Math.min(86400e3, Math.round(b.leftMs))), playing: !!b.playing, onBreak: !!b.onBreak, air: b.air ? String(b.air).slice(0, 8) : null, at: (opts.clock || (() => Date.now()))() }); return ok({ ok: true }); }],
    // R415 · the venue: what the host's console reads, and the calls it makes (trading state at each bell, flatten, announce)
    ['GET', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/venue$/, async (m, req) => { host(req.headers, m[1]); const b = await venues.board(await rooms.get(m[1])); return ok({ board: b }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/venue\/trading$/, async (m, req) => { host(req.headers, m[1]); const room = await rooms.get(m[1]); if (!venues.of(room)) throw new ApiError(400, 'no_venue', 'this room has no venue'); return ok({ trading: await venues.setTrading(room, String((req.body || {}).state || ''), (req.body || {}).reason) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/venue\/flatten$/, async (m, req) => { host(req.headers, m[1]); const room = await rooms.get(m[1]); if (!venues.of(room)) throw new ApiError(400, 'no_venue', 'this room has no venue'); return ok({ result: await venues.flatten(room, (req.body || {}).seat) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/venue\/announce$/, async (m, req) => { host(req.headers, m[1]); const room = await rooms.get(m[1]); await venues.announce(room, String((req.body || {}).text || '').slice(0, 120), String((req.body || {}).kind || 'info')); return ok({ ok: true }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/passes\/(ps_[0-9a-z]{8,32})\/revoke$/, async (m, req) => { host(req.headers, m[1]); return ok({ pass: await rooms.revoke(m[1], m[2]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/doors$/, async (m, req) => { host(req.headers, m[1]); return ok({ room: await rooms.doors(m[1]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/ring$/, async (m, req) => { host(req.headers, m[1]); return ok({ room: await rooms.ring(m[1]) }); }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/close$/, async (m, req) => { host(req.headers, m[1]); const closed = await rooms.close(m[1], (req.body || {}).why || 'host'); try { if (venues.of(closed)) await venues.close(closed); } catch { /* the venue is down: the room is closed regardless */ } return ok({ room: closed }); }],
    // P3 · a realtime token for the room: the host (host token) or a seated pass (seat token), scoped to this room only
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/realtime$/, async (m, req) => {
      const c = bearer(req.headers); if (!c || c.r !== m[1] || !['host', 'seat'].includes(c.role)) throw new ApiError(403, 'not_in_room', 'only the host or a seated pass joins the room');
      const room = await rooms.get(m[1]); if (['ended', 'closed'].includes(room.state)) throw new ApiError(409, 'room_over', 'this room has ended');
      let identity, name;
      if (c.role === 'host' && (req.body || {}).watch) return ok({ url: lk.url, token: lk.token({ roomId: room.id + '.watch', identity: 'program', name: 'Program', role: 'program' }), identity: 'program' }); /* R422: the program, into the watch room */
      if (c.role === 'host') { identity = 'host:' + c.sub; name = (room.seats.find(s => s.role === 'host') || {}).name || 'Host'; }
      else { const p = room.passes.find(x => x.id === c.sub); if (!p || p.status === 'revoked' || !p.seat || !['joined', 'ready'].includes(p.status)) throw new ApiError(403, 'not_seated', 'take your seat first'); identity = 'seat:' + p.seat; name = p.name; }
      return ok({ url: lk.url, token: lk.token({ roomId: room.id, identity, name, role: c.role }), identity });
    }],
    // P6a · the room's stream: one Cloudflare live input, recorded; the WHIP publish URL goes to the host only
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/stream$/, async (m, req) => {
      host(req.headers, m[1]); let room = await rooms.get(m[1]);
      if (!room.stream) room = await rooms.setStream(m[1], await stream.createLiveInput(room));
      return ok({ stream: room.stream });
    }],
    ['GET', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/recordings$/, async (m) => {
      const room = await rooms.get(m[1]); if (!room.stream) return ok({ recordings: [] });
      return ok({ recordings: await stream.recordings(room.stream.uid) }, 200, { 'cache-control': 'public, max-age=0, s-maxage=10' });
    }],
    ['POST', /^\/v1\/rooms\/(rm_[0-9a-z]{10,32})\/recordings\/([0-9a-f]{32})\/download$/, async (m, req) => {
      host(req.headers, m[1]); const room = await rooms.get(m[1]);
      if (!room.stream || !(await stream.recordings(room.stream.uid)).some(v => v.uid === m[2])) throw new ApiError(404, 'no_recording', 'no such recording in this room');
      return ok({ download: await stream.download(m[2]) });
    }],
    // the invitee's side: opening the link, accepting, joining, ready (R275). The token is the capability until Privy.
    // R408 · the invitee's page polls this while it waits: the room's state, their door (admit) and whether realtime is set up
    ['GET', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})$/, async (m, req) => {
      const { room, pass } = await rooms.advance(m[1], 'opened'); const vn = venues.of(room) ? { venue: await venues.forPass(room, pass, originOf(req)) } : {};
      const ck = ['live', 'break'].includes(room.state) ? await store.getDoc(room.id, 'clock') : null, age = ck ? (opts.clock || (() => Date.now()))() - ck.at : 0, clockOut = ck && age < 30000 ? { clock: { seg: ck.seg, leftMs: ck.leftMs, playing: ck.playing, onBreak: ck.onBreak, onAir: !!(ck.air && ck.air === pass.seat), age } } : {};
      /* R419 · a venue seat's own verified numbers ride the same poll (only this pass's row, never another's) */
      let meOut = {}; if (vn.venue && ['funded'].includes(vn.venue.status)) { const bd = await venues.board(room), row = bd && bd.rows.find(x => x.pass === pass.id); if (row) meOut = { me: { net: row.net, trades: row.fills, rank: row.rank, of: bd.rows.length, ret: row.ret, venue: true } }; }
      return ok({ room: inviteRoom(room), pass: invitePass(pass), ...vn, ...clockOut, ...meOut, ...(['joined', 'ready'].includes(pass.status) ? { seatToken: sign({ r: room.id, role: 'seat', sub: pass.id, seat: pass.seat || null }) } : {}) });
    }],
    // R408 · the invitee's own boarding pass, drawn by the server from the room's facts (the console's artwork)
    ['GET', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/card$/, async (m, req) => {
      const { room, pass } = await rooms.byToken(m[1]); if (pass.status === 'revoked') throw new ApiError(410, 'revoked', 'this pass was revoked');
      const base = publicBase(req); return ok({ svg: passSVG(room, pass, (base || '') + passLink(room.id, m[1])) }, 200, { 'cache-control': 'private, max-age=60' });
    }],
    // R415 · the guest makes their contest account at the venue (paper credit or the venue's own funds), then the page shows the venue inside it
    ['POST', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/venue\/link$/, async (m, req) => {
      const { room, pass } = await rooms.byToken(m[1]); if (pass.status === 'revoked') throw new ApiError(410, 'revoked', 'this pass was revoked'); if (pass.left) throw new ApiError(409, 'left', 'you left this room');
      if (!venues.of(room)) throw new ApiError(400, 'no_venue', 'this room has no venue'); if (['ended', 'closed'].includes(room.state) || ['live', 'break'].includes(room.state)) throw new ApiError(409, 'started', 'seats close at the bell');
      if (!['joined', 'ready'].includes(pass.status)) throw new ApiError(409, 'take_your_seat', 'take your seat first');
      await venues.link(room, pass); return ok({ venue: await venues.forPass(room, pass, originOf(req)) });
    }],
    ['POST', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/venue\/launch$/, async (m) => {
      const { room, pass } = await rooms.byToken(m[1]); if (pass.status === 'revoked') throw new ApiError(410, 'revoked', 'this pass was revoked'); if (pass.left || ['ended', 'closed'].includes(room.state)) throw new ApiError(409, 'closed', 'this room is closed to you');
      const t = await venues.launchFor(room, pass, launch); return ok({ token: t.token, exp: t.exp });
    }],
    ['POST', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/leave$/, async (m) => { const { room, pass } = await rooms.leave(m[1]); return ok({ room: inviteRoom(room), pass: invitePass(pass) }); }],
    ['POST', /^\/v1\/invites\/([A-Za-z0-9_-]{22,64})\/(accept|join|ready)$/, async (m, req) => {
      const to = { accept: 'accepted', join: 'joined', ready: 'ready' }[m[2]];
      if (to === 'ready') { const bt = await rooms.byToken(m[1]); if (venues.of(bt.room) && !(await venues.linked(bt.room, bt.pass))) throw new ApiError(409, 'venue_not_linked', 'make your ' + venues.of(bt.room).name + ' account first'); }
      const { room, pass } = to === 'ready' ? await rooms.ready(m[1], req.body || {}) : await rooms.advance(m[1], to);
      return ok({ room: inviteRoom(room), pass: invitePass(pass), seatToken: sign({ r: room.id, role: 'seat', sub: pass.id, seat: pass.seat || null }) });
    }]
  ];

  // R301 · the public pass site (earnduel-pass) answers only what an invitee needs; everything else is the host's, behind sign-in
  const PUBLIC = [/^\/v1\/health$/, /^\/v1\/invites\//, /^\/v1\/watch\/rm_[0-9a-z]{10,32}(\/realtime)?$/ /* R422 */, /^\/v1\/rooms\/rm_[0-9a-z]{10,32}\/realtime$/, /^\/v1\/venues$/, /^\/v1\/venues\/[a-z0-9_-]{2,32}\/events$/, /^\/v1\/launch\/jwks\.json$/]; // R416: a venue's server and a guest's page reach these without a team sign-in; the events are signed on a deployment
  return async function handle(req) {
    const path = String(req.path || '/').replace(/\/+$/, '') || '/';
    req.headers = Object.fromEntries(Object.entries(req.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    req.query = req.query || {};
    if (req.body && typeof req.body === 'string') { req.raw = req.body; try { req.body = JSON.parse(req.body); } catch { return err(400, 'bad_json', 'the body is not JSON'); } }
    if (req.body && JSON.stringify(req.body).length > 16384) return err(413, 'too_big', 'the body is too large');
    if (opts.publicOnly && !PUBLIC.some(re => re.test(path))) return err(404, 'not_found', 'no such endpoint');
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
