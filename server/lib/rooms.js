// @ts-check
// The room service: every rule about a room lives here, once (R237). Handlers call it; stores only persist.
import { newId, newToken, tokenHash, chainHash } from './crypto.js';
import { validTz } from './passcard.js';

export class ApiError extends Error { constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; } }
const fail = (s, c, m) => { throw new ApiError(s, c, m); };
const ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'];
const SIZES = [1, 2, 4, 8, 16];
const NAME = /^[^<>\u0000-\u001f]{1,48}$/;
const cleanName = (s, what) => { s = String(s == null ? '' : s).trim().replace(/\s+/g, ' '); if (!NAME.test(s)) fail(400, 'bad_name', what + ' must be 1–48 characters with no markup'); return s; };
const int = (v, lo, hi, d) => { const n = v == null ? d : Number(v); if (!Number.isInteger(n) || n < lo || n > hi) fail(400, 'bad_number', `expected a whole number ${lo}–${hi}`); return n; };
const seatCode = n => 'C-' + String(n).padStart(2, '0');

export function createRoomService(store, clock = () => Date.now()) {
  async function append(room, type, data = {}) {
    const last = await store.lastEvent(room.id);
    const e = { seq: last ? last.seq + 1 : 1, at: clock(), type, room: room.id, sim: room.play === 'paper' || !!room.sim, paper: room.play === 'paper', data, prev: last ? last.hash : '0'.repeat(64) };
    e.hash = chainHash(e.prev, e);
    await store.appendEvent(e); return e;
  }
  async function load(id) { const r = await store.getRoom(id); if (!r) fail(404, 'no_room', 'no such room'); return r; }
  const fours = (size, roundMin) => {
    const name = size >= 16 ? null : size === 8 ? null : 'The final';
    if (size <= 4) return [{ id: 'ht_final', stage: 'final', name: name || 'The final', seats: [], state: 'waiting', rounds: [{ n: 1, name: 'Final', min: roundMin, state: 'waiting', keep: 1 }] }];
    const heats = []; const nh = size / 4;
    for (let i = 1; i <= nh; i++) heats.push({ id: 'ht_h' + i, stage: 'heat', name: 'Heat ' + i, seats: [], state: 'waiting', rounds: [{ n: 1, name: 'Heat ' + i, min: roundMin, state: 'waiting', keep: 2 }] });
    if (size === 16) for (let i = 1; i <= 2; i++) heats.push({ id: 'ht_s' + i, stage: 'semi', name: 'Semi-final ' + i, seats: [], state: 'waiting', rounds: [{ n: 1, name: 'Semi-final ' + i, min: roundMin, state: 'waiting', keep: 2 }] });
    heats.push({ id: 'ht_final', stage: 'final', name: 'The final', seats: [], state: 'waiting', rounds: [{ n: 1, name: 'Final', min: roundMin, state: 'waiting', keep: 1 }] });
    return heats;
  };

  return {
    // POST /v1/rooms · the host makes a room (D14). Reveal is shelved (R245); the field is fixed from here (R276).
    async create(host, body = {}) {
      const name = cleanName(body.name, 'The room name');
      const play = body.play == null ? 'floor' : body.play;
      if (play === 'reveal') fail(400, 'shelved', 'Reveal is shelved (R245)');
      if (!['floor', 'paper', 'canvas'].includes(play)) fail(400, 'bad_play', 'play is floor, paper or canvas');
      const size = int(body.size, 1, 16, 4); if (!SIZES.includes(size)) fail(400, 'bad_size', 'the field is 1, 2, 4, 8 or 16');
      const d = body.drum || {}, drum = { roundMin: int(d.roundMin, 1, 120, 30), breakMin: int(d.breakMin, 0, 60, 5), preshowMin: int(d.preshowMin, 0, 60, 5) };
      if (play === 'canvas') drum.venue = d.venue ? String(d.venue).slice(0, 32) : null;
      if (size === 16) drum.daySplit = !!d.daySplit;
      const t = body.timing || { mode: 'now' }, timing = t.mode === 'at' ? { mode: 'at', at: int(t.at, clock(), clock() + 400 * 86400e3) } : { mode: 'now' };
      const place = {}; if (body.place) { for (const k of ['venue', 'city']) if (body.place[k] && String(body.place[k]).trim()) place[k] = cleanName(body.place[k], k).slice(0, 40); }
      const id = newId('rm', 14), now = clock();
      const tz = validTz(body.tz) ? body.tz : null; /* R408: the host's time zone, so a pass prints the room's own times */
      const hostPlays = body.hostPlays === true; /* R407: absent means the host does not take a seat (the service's rule before R407) */
      const room = { id, name, play, size, hostPlays, ...(tz ? { tz } : {}), drum, timing, ...(Object.keys(place).length ? { place } : {}), host: host.edId, state: 'draft', createdAt: now, sim: play === 'paper',
        seats: [{ code: 'C-01', name: cleanName(host.name || 'Host', 'The host name'), role: 'host', person: host.edId, state: 'joined' }], passes: [], heats: fours(size, drum.roundMin), links: { watch: '/w/' + id } };
      await store.putRoom(room);
      await append(room, 'room.created', { name, play, size, host: host.edId });
      return room;
    },
    get: load,
    // a viewer's snapshot never carries pass tokens, contacts or people (R240)
    view(room, role) {
      if (role === 'host') return room;
      const r = structuredClone(room);
      r.passes = r.passes.map(({ token, contact, person, mail, ...p }) => p); // R406: the email's delivery is the host's business too
      r.seats = r.seats.map(({ person, ...s }) => s);
      if (r.stream) { const { whip, ...pub } = r.stream; r.stream = pub; } // viewers get playback, never the publish URL
      return r;
    },
    // POST /v1/rooms/:id/invites · one pass per invitee; invites close when the room is full (R276)
    async invite(roomId, body = {}) {
      const room = await load(roomId);
      if (['ended', 'closed'].includes(room.state)) fail(409, 'room_over', 'this room has ended');
      const live = room.passes.filter(p => p.status !== 'revoked');
      const places = room.size - (room.hostPlays ? 1 : 0); /* R407: the host's own seat is not a pass */
      if (live.length >= places) fail(409, 'room_full', `the room is full (${places} pass${places === 1 ? '' : 'es'})`);
      const token = newToken(), now = clock();
      /* R408 · the seat is reserved when the pass is made, so the pass (and its email) prints the seat it really opens */
      const used = new Set(room.seats.map(s => s.code).concat(live.map(p => p.seat).filter(Boolean))); let n = 2; while (used.has(seatCode(n))) n++;
      const pass = { id: newId('ps', 12), token, name: cleanName(body.name, 'The invitee name'), ...(body.contact ? { contact: String(body.contact).slice(0, 120) } : {}), seat: seatCode(n), status: 'sent', history: [{ status: 'sent', at: now }], createdAt: now };
      room.passes.push(pass); await store.putRoom(room, { tokenHash: tokenHash(token), passId: pass.id });
      await append(room, 'pass.sent', { pass: pass.id, name: pass.name });
      return pass;
    },
    // R406 · the pass email's delivery, recorded on the pass for the host (sent · outbox · not_configured · failed)
    async setPassMail(roomId, passId, mail) {
      const room = await load(roomId), pass = room.passes.find(p => p.id === passId); if (!pass) fail(404, 'no_pass', 'no such pass');
      pass.mail = { status: String(mail.status), at: clock(), ...(mail.id ? { id: String(mail.id).slice(0, 80) } : {}), ...(mail.why ? { why: String(mail.why).slice(0, 160) } : {}) };
      await store.putRoom(room); await append(room, 'pass.mailed', { pass: pass.id, status: pass.mail.status }); return pass;
    },
    async byToken(token) {
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{22,64}$/.test(token)) fail(404, 'no_pass', 'no such pass');
      const hit = await store.findPass(tokenHash(token)); if (!hit) fail(404, 'no_pass', 'no such pass');
      const room = await load(hit.roomId), pass = room.passes.find(p => p.id === hit.passId);
      if (!pass || pass.token !== token) fail(404, 'no_pass', 'no such pass');
      return { room, pass };
    },
    // moves a pass forward only (R275); never backwards, never past revoked
    async advance(token, to, extra = {}) {
      const { room, pass } = await this.byToken(token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      const i = ORDER.indexOf(pass.status), j = ORDER.indexOf(to);
      if (j < 0) fail(400, 'bad_status', 'unknown status');
      if (j <= i) return { room, pass }; // already there: idempotent
      for (let k = i + 1; k <= j; k++) { pass.history.push({ status: ORDER[k], at: clock() }); await append(room, 'pass.' + ORDER[k], { pass: pass.id }); }
      pass.status = to; Object.assign(pass, extra);
      if (to === 'joined' && !room.seats.some(s => s.pass === pass.id)) {
        const used = new Set(room.seats.map(s => s.code)); if (!pass.seat || used.has(pass.seat)) { let n = 2; while (used.has(seatCode(n))) n++; pass.seat = seatCode(n); } /* R408: the reserved seat, unless it was taken */
        room.seats.push({ code: pass.seat, name: pass.name, role: 'player', pass: pass.id, ...(pass.person ? { person: pass.person } : {}), state: 'joined' });
        await append(room, 'seat.joined', { seat: pass.seat });
      }
      if (to === 'ready') { const s = room.seats.find(x => x.code === pass.seat); if (s) { s.state = 'ready'; await append(room, 'seat.ready', { seat: s.code }); } if (!pass.admit) pass.admit = { state: 'waiting', at: clock() }; }
      await store.putRoom(room); return { room, pass };
    },
    /* R413 · an invitee leaves the room. Before the bell the seat frees (they may come back through the same link); after the bell it is final */
    async leave(token) {
      const { room, pass } = await this.byToken(token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (pass.left) return { room, pass };
      if (ORDER.indexOf(pass.status) < 3) return { room, pass }; // never took the seat: nothing to leave
      pass.left = clock(); pass.admit = null; const s = room.seats.find(x => x.pass === pass.id); if (s) s.state = 'left';
      await store.putRoom(room); await append(room, 'seat.left', { seat: pass.seat, pass: pass.id, live: ['live', 'break'].includes(room.state) }); return { room, pass };
    },
    /* R408 · the invitee says they are ready (again, after being sent back), with what their device brings */
    async ready(token, body = {}) {
      { const { room, pass } = await this.byToken(token);
        if (pass.left) { if (!['draft', 'doors'].includes(room.state)) fail(409, 'left', 'you left this show'); delete pass.left; const s = room.seats.find(x => x.pass === pass.id); if (s) s.state = 'joined'; await store.putRoom(room); } }
      const { room, pass } = await this.advance(token, 'ready');
      const dev = { camera: body.camera === true, mic: body.mic === true }; let ch = false;
      if (JSON.stringify(pass.devices || {}) !== JSON.stringify(dev)) { pass.devices = dev; ch = true; }
      if (!pass.admit || pass.admit.state === 'sentback') { pass.admit = { state: 'waiting', at: clock() }; ch = true; await append(room, 'seat.ready', { seat: pass.seat, again: true }); }
      if (ch) await store.putRoom(room);
      return { room, pass };
    },
    /* R408 · the host lets a waiting invitee in, or sends them back with a reason they will read */
    async admit(roomId, passId) {
      const room = await load(roomId), pass = room.passes.find(p => p.id === passId); if (!pass) fail(404, 'no_pass', 'no such pass');
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (pass.left) fail(409, 'left', pass.name + ' has left the room');
      if (!['draft', 'doors'].includes(room.state)) fail(409, 'started', 'the show has started: nobody new can be let in');
      if (pass.status !== 'ready') fail(409, 'not_ready', pass.name + ' has not said they are ready yet');
      if (pass.admit && pass.admit.state === 'admitted') return pass;
      pass.admit = { state: 'admitted', at: clock() }; await store.putRoom(room); await append(room, 'pass.admitted', { pass: pass.id, seat: pass.seat }); return pass;
    },
    async admitAll(roomId) {
      const room = await load(roomId), now = clock(); if (!['draft', 'doors'].includes(room.state)) fail(409, 'started', 'the show has started: nobody new can be let in');
      const let_in = room.passes.filter(p => p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting'));
      for (const p of let_in) p.admit = { state: 'admitted', at: now };
      if (let_in.length) { await store.putRoom(room); for (const p of let_in) await append(room, 'pass.admitted', { pass: p.id, seat: p.seat, all: true }); }
      return let_in.map(p => p.id);
    },
    async sendBack(roomId, passId, why) {
      const room = await load(roomId), pass = room.passes.find(p => p.id === passId); if (!pass) fail(404, 'no_pass', 'no such pass');
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (!['draft', 'doors'].includes(room.state)) fail(409, 'started', 'the show has started: seats are closed');
      const w = String(why == null ? '' : why).trim().replace(/\s+/g, ' ').slice(0, 140); if (!w || /[<>\u0000-\u001f]/.test(w)) fail(400, 'bad_why', 'say why, in 1–140 characters with no markup');
      pass.admit = { state: 'sentback', why: w, at: clock() }; await store.putRoom(room); await append(room, 'pass.sentback', { pass: pass.id, seat: pass.seat }); return pass;
    },
    async revoke(roomId, passId) {
      const room = await load(roomId), pass = room.passes.find(p => p.id === passId); if (!pass) fail(404, 'no_pass', 'no such pass');
      if (pass.status === 'revoked') return pass;
      pass.status = 'revoked'; pass.history.push({ status: 'revoked', at: clock() });
      room.seats = room.seats.filter(s => s.pass !== passId);
      await store.putRoom(room); await append(room, 'pass.revoked', { pass: passId }); return pass;
    },
    // Go live opens the doors; open seats never block it (R290)
    async doors(roomId) {
      const room = await load(roomId); if (room.state !== 'draft') return room;
      room.state = 'doors'; room.doorsAt = clock(); await store.putRoom(room); await append(room, 'room.doors', { play: room.play }); return room;
    },
    // the bell starts the show with whoever is in (R290, R292); the server's clock is the only clock (D17)
    async ring(roomId) {
      const room = await load(roomId);
      if (room.state === 'draft') fail(409, 'not_live', 'go live first: the doors open, then the bell');
      if (room.state !== 'doors') return room;
      /* R408 · the bell starts with whoever the host let in (Accept), never a seat still waiting at the door */
      const inn = new Set(room.passes.filter(p => p.status !== 'revoked' && p.admit && p.admit.state === 'admitted').map(p => p.id));
      const players = room.seats.filter(s => s.role === 'player' && ['joined', 'ready'].includes(s.state) && inn.has(s.pass));
      /* R409 · the host may ring with nobody let in (they play alone, or ring over guests still at the door): the show starts, and a guest not let in before the bell stays out */
      const now = clock(); room.state = 'live'; room.bellAt = now;
      const first = room.heats[0]; first.seats = players.slice(0, 4).map(s => s.code); first.state = 'live'; first.doorsAt = room.doorsAt; first.bellAt = now;
      Object.assign(first.rounds[0], { state: 'live', from: now, to: now + first.rounds[0].min * 60000 });
      players.forEach(s => { s.state = 'live'; });
      await store.putRoom(room); await append(room, 'room.bell', { seated: players.length, doorsAt: room.doorsAt }); return room;
    },
    // one close call for every end path (D12)
    async close(roomId, why = 'host') {
      const room = await load(roomId); if (['ended', 'closed'].includes(room.state)) return room;
      const wasLive = room.state === 'live' || room.state === 'break';
      room.state = wasLive ? 'ended' : 'closed'; if (wasLive) room.endedAt = clock();
      await store.putRoom(room); await append(room, wasLive ? 'room.ended' : 'room.closed', { why: String(why).slice(0, 40) }); return room;
    },
    /* R415 · a verified venue fill, written to the room's hash-chained ledger */
    async appendVenue(roomId, type, data) { const room = await load(roomId); return append(room, type, data); },
    async setStream(roomId, s) { const room = await load(roomId); if (room.stream) return room; room.stream = { uid: s.uid, whip: s.whip, whep: s.whep, hls: s.hls }; await store.putRoom(room); return room; },
    events: (roomId, after = 0, limit = 500) => store.events(roomId, after, limit),
    // load a fixture (tests and the offline demo) as it was written, chain and all
    async importFixture(fx) {
      await store.putRoom(structuredClone(fx.room), null, fx.room.passes.filter(p => p.token).map(p => ({ tokenHash: tokenHash(p.token), passId: p.id })));
      for (const e of fx.events) await store.appendEvent(e);
      return fx.room;
    }
  };
}
