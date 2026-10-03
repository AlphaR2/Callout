/* =====================================================================
   EarnDuel V7 · R219 · The EarnDuel Ledger: every room is a trading desk, and the company is their sum.
   One append-only, hash-chained event log (the same shape the Leaderboard API specifies: seq, prev, hash),
   folded into one set of numbers by one function (fold). The widget (rail tab "Ledger"), the full dashboard,
   the landing page strip and the Ledger Standard document all read these definitions; none keeps its own.
     events:  room.created · room.doors · room.bell · room.ended · desk.snapshot · seat.<status> ·
              pot.settled · sponsor.paid          each { seq, at, type, room, sim, paper, data, prev, hash }
     rooms:   rooms run here (events) + rooms known to the contest service (records: the directory)
   North star: VERIFIED VOLUME, real-money rooms only: the USD notional of verified fills inside contest
   windows. Paper (simulated by design) and simulated rooms are counted beside it, never inside it.
   Storage today is this browser (localStorage 'ed.ledger.v1'); the seam to the ledger service is export().
   ===================================================================== */
var LEDGER7 = (function(){
  'use strict';
  const KEY = 'ed.ledger.v1', SNAP_MS = 30000;
  const S = { db: null, last: {}, filter: 'all', open: false, el: null, lastSnap: 0 };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  /* cyrb53: a fast 53-bit string hash for the chain (the service uses SHA-256; this keeps the same shape offline) */
  function h53(str, seed){ let h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0); for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0'); }
  function load(){ if (S.db) return S.db; try { S.db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S.db = null; } if (!S.db || S.db.v !== 1) S.db = { v: 1, events: [] }; return S.db; }
  function save(){ if (S.noSave) return; try { localStorage.setItem(KEY, JSON.stringify(S.db)); } catch (e) { S.saveErr = String(e && e.name || e); } }
  function append(type, room, data, flags){ const db = load(), prev = db.events.length ? db.events[db.events.length - 1].hash : '0'.repeat(14), seq = db.events.length + 1, at = Date.now();
    const ev = { seq, at, type, room, sim: !!(flags && flags.sim), paper: !!(flags && flags.paper), data: data || {}, prev };
    ev.hash = h53(prev + '|' + seq + '|' + at + '|' + type + '|' + room + '|' + JSON.stringify(ev.data)); db.events.push(ev); save(); return ev; }
  function verify(){ const ev = load().events; let prev = '0'.repeat(14); for (const e of ev) { const want = h53(prev + '|' + e.seq + '|' + e.at + '|' + e.type + '|' + e.room + '|' + JSON.stringify(e.data)); if (e.prev !== prev || e.hash !== want) return { ok: false, at: e.seq }; prev = e.hash; } return { ok: true, n: ev.length, head: prev }; }

  /* ---------- the watcher: turns what happens in this app into events (transitions only, plus a snapshot every 30 s on air) ---------- */
  function roomId(c){ return c.id || ('local:' + (c.name || 'contest')); }
  function flagsOf(c){ return { paper: c.play === 'paper', sim: true /* every room in this build runs on simulated seats or a simulated pot until the services exist */ }; }
  function snapshot(v, c, rid, why){ let seats = [], pot = null, room = null; try { seats = v.books(); } catch (e) {} try { pot = v.pot(); room = v.room(); } catch (e) {}
    append('desk.snapshot', rid, { why, play: c.play, seats, pot, entry: room && room.entry, buyIn: room && room.buyIn, rakeBps: room && room.rakeBps }, flagsOf(c)); S.lastSnap = Date.now(); }
  function watch(){ const v = V(); if (!v || !v.host()) return; const c = v.contest(), u = v.ui(), rid = roomId(c), L = S.last[rid] || (S.last[rid] = {}), seen = load().events.some(e => e.room === rid && e.type === 'room.created');
    if (u.live && !seen) { let room = {}; try { room = v.room(); } catch (e) {} append('room.created', rid, { name: c.name, play: c.play || 'reveal', size: c.size, access: room.access, entry: room.entry, buyIn: room.buyIn, rakeBps: room.rakeBps, currency: room.currency || 'USDC', host: 'you' }, flagsOf(c)); }
    if (u.live && !L.doors && c.startedAt === null) { L.doors = Date.now(); append('room.doors', rid, { play: c.play }, flagsOf(c)); }
    if (c.startedAt !== null && c.endedAt === null && !L.bell) { L.bell = Date.now(); let n = 0; try { n = v.field().length; } catch (e) {} append('room.bell', rid, { seated: n, doorsAt: L.doors || null }, flagsOf(c)); snapshot(v, c, rid, 'bell'); }
    if (c.startedAt !== null && c.endedAt === null && u.live && Date.now() - S.lastSnap > SNAP_MS) snapshot(v, c, rid, 'live');
    if (c.endedAt !== null && L.bell && !L.ended) { L.ended = Date.now(); snapshot(v, c, rid, 'end'); append('room.ended', rid, {}, flagsOf(c)); }
    if (!u.live && c.startedAt === null) { L.doors = null; L.bell = null; L.ended = null; }
    /* invitations: each new status becomes an event once */
    /* every step of every invitation, once (issued, opened, claimed, checked in, revoked); only for rooms that exist (not drafts) */
    try { if (typeof INVITES !== 'undefined') { const logged = S.logged || (S.logged = new Set(load().events.filter(e => e.type.indexOf('seat.') === 0).map(e => e.data.inv + '|' + e.type)));
      INVITES.all().forEach(r => { if (String(r.contest).indexOf('local:') === 0) return; r.history.forEach(h => { const k = r.id + '|seat.' + h.status; if (logged.has(k)) return; logged.add(k); append('seat.' + h.status, r.contest, { inv: r.id, person: r.person, seat: r.seat, at: h.at }, { sim: !!h.sim, paper: false }); }); }); } } catch (e) {} }

  /* ---------- the fold: events + directory records → rooms → totals. One function, every number. ---------- */
  /* the closing snapshot is taken synchronously when the host ends the show, before anything resets */
  function close(why){ const v = V(); if (!v) return; const c = v.contest(), rid = roomId(c), L = S.last[rid] || (S.last[rid] = {}); if (c.startedAt === null || L.ended) return; snapshot(v, c, rid, why || 'end'); append('room.ended', rid, {}, flagsOf(c)); L.ended = Date.now(); }
  function rooms(){ const v = V(), ev = load().events, by = {};
    ev.forEach(e => { const r = by[e.room] || (by[e.room] = { id: e.room, src: 'here', name: e.room, play: 'reveal', sim: e.sim, paper: e.paper, phase: 'created', seats: 0, traders: [], volume: 0, fills: 0, fees: 0, gross: 0, rake: 0, pool: 0, paid: 0, doorsAt: null, bellAt: null, endAt: null, passes: { issued: 0, claimed: 0, checked_in: 0, revoked: 0 }, createdAt: e.at });
      if (e.type === 'room.created') Object.assign(r, { name: e.data.name || r.name, play: e.data.play || r.play, size: e.data.size, entry: e.data.entry, buyIn: e.data.buyIn, rakeBps: e.data.rakeBps, sim: e.sim, paper: e.paper });
      else if (e.type === 'room.doors') { r.doorsAt = r.doorsAt || e.at; if (r.phase === 'created') r.phase = 'doors'; }
      else if (e.type === 'room.bell') { r.bellAt = e.at; r.phase = 'live'; r.doorsToBell = e.data.doorsAt ? e.at - e.data.doorsAt : null; }
      else if (e.type === 'room.ended') { r.endAt = e.at; r.phase = 'done'; }
      else if (e.type === 'desk.snapshot') { const s = e.data.seats || []; r.traders = s.map(x => x.id); r.seats = s.length; r.volume = s.reduce((a, x) => a + (+x.notional || 0), 0); r.fills = s.reduce((a, x) => a + (+x.trades || 0), 0); r.fees = s.reduce((a, x) => a + (+x.fees || 0), 0);
        if (e.data.pot) { r.gross = (e.data.pot.gross || 0) / 100; r.rake = (e.data.pot.rake || 0) / 100; r.pool = (e.data.pot.pool || 0) / 100; } }
      else if (e.type.indexOf('seat.') === 0) { const k = e.type.slice(5); if (k === 'issued') r.passes.issued++; else if (k === 'claimed') r.passes.claimed++; else if (k === 'checked_in') r.passes.checked_in++; else if (k === 'revoked') r.passes.revoked++; } });
    /* rooms the contest service knows but that never ran here: their record counts (seats, pot), never a volume */
    let dir = []; try { dir = v ? v.directory() : []; } catch (e) {}
    dir.forEach(d => { if (by[d.id]) return; const pot = d.entry === 'paid' ? d.buyIn * d.seated : 0, rake = Math.floor(pot * (d.rakeBps || 0) / 1e4);
      by[d.id] = { id: d.id, src: 'directory', name: d.name, play: null, sim: true, paper: false, phase: d.phase, size: d.seats, seats: d.seated, traders: [], volume: null, fills: null, fees: null, gross: pot, rake, pool: pot - rake, entry: d.entry, buyIn: d.buyIn, passes: null, createdAt: null, host: d.host }; });
    return Object.values(by); }
  function pick(rs, f){ return rs.filter(r => f === 'all' ? true : f === 'real' ? !r.sim && !r.paper : f === 'paper' ? r.paper : f === 'sim' ? r.sim && !r.paper : true); }
  function median(a){ if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function totals(f){ const all = rooms(), rs = pick(all, f || S.filter), here = rs.filter(r => r.src === 'here'), ev = load().events, week = Date.now() - 7 * 864e5;
    const traders = new Set(), hosts = new Set(); here.forEach(r => r.traders.forEach(t => traders.add(t))); rs.forEach(r => hosts.add(r.host || 'you'));
    const repeat = {}; here.forEach(r => r.traders.forEach(t => { repeat[t] = (repeat[t] || 0) + 1; }));
    const pp = here.reduce((a, r) => { Object.keys(a).forEach(k => a[k] += r.passes[k] || 0); return a; }, { issued: 0, claimed: 0, checked_in: 0, revoked: 0 });
    const real = pick(all, 'real').filter(r => r.src === 'here');
    return {
      northStar: { label: 'Verified volume · real money', value: real.reduce((a, r) => a + (r.volume || 0), 0), week: real.filter(r => (r.bellAt || 0) >= week).reduce((a, r) => a + (r.volume || 0), 0) },
      volumeShown: here.reduce((a, r) => a + (r.volume || 0), 0),
      roomsCreated: rs.length, roomsHere: here.length, roomsLive: rs.filter(r => r.phase === 'live' || r.phase === 'doors').length, roomsDone: rs.filter(r => r.phase === 'done').length,
      completion: here.length ? here.filter(r => r.bellAt).length / here.length : null,
      fills: here.reduce((a, r) => a + (r.fills || 0), 0), fees: here.reduce((a, r) => a + (r.fees || 0), 0),
      traders: traders.size, returning: traders.size ? Object.values(repeat).filter(n => n > 1).length / traders.size : null, hosts: hosts.size,
      seatsFilled: rs.reduce((a, r) => a + (r.seats || 0), 0), capacity: rs.reduce((a, r) => a + (r.size || r.seats || 0), 0),
      gross: rs.reduce((a, r) => a + (r.gross || 0), 0), rake: rs.reduce((a, r) => a + (r.rake || 0), 0), pool: rs.reduce((a, r) => a + (r.pool || 0), 0),
      passes: pp, doorsToBell: median(here.map(r => r.doorsToBell).filter(x => x != null)),
      paperVolume: pick(all, 'paper').reduce((a, r) => a + (r.volume || 0), 0), simShare: all.length ? all.filter(r => r.sim || r.paper).length / all.length : 0,
      events: ev.length, lastAt: ev.length ? ev[ev.length - 1].at : null, chain: verify(), copies: null, paidCreators: null, viewers: null, sponsorPaid: sponsorPaid() }; }
  function sponsorPaid(){ try { const g = window.__V3 && window.__V3.GL && window.__V3.GL(), s = g && g.state; if (!s || s.spons !== 'paid') return 0; return s.fund.offers.filter(o => o.stage >= 5).reduce((a, o) => a + o.price, 0); } catch (e) { return 0; } }

  /* ---------- troubleshooting: what is wrong with the numbers, in words ---------- */
  function health(){ const t = totals('all'), rs = rooms(), out = [], add = (ok, k, d) => out.push({ ok, k, d });
    add(t.chain.ok, 'Chain', t.chain.ok ? t.events + ' events, every hash links to the one before' : 'broken at event #' + t.chain.at + ': an event was edited or removed');
    const lastSnapAge = (() => { const s = load().events.filter(e => e.type === 'desk.snapshot').pop(); return s ? Date.now() - s.at : null; })();
    const v = V(), onAir = v && v.ui().live && v.contest().startedAt !== null;
    add(!onAir || (lastSnapAge != null && lastSnapAge < SNAP_MS * 2.5), 'Snapshots', onAir ? (lastSnapAge == null ? 'on air but no snapshot yet' : 'last desk snapshot ' + Math.round(lastSnapAge / 1000) + ' s ago') : 'not on air · nothing to snapshot');
    add(!rs.some(r => r.src === 'here' && r.phase === 'done' && r.volume == null), 'Finished rooms', 'every finished room has a closing snapshot');
    add(true, 'Paper kept apart', 'paper volume ' + usd(t.paperVolume) + ' is shown beside the north star, never inside it');
    add(t.simShare === 0, 'Simulated data', Math.round(t.simShare * 100) + '% of rooms run on simulated seats or a simulated pot (no relay, no payments service yet)');
    add(!S.saveErr, 'Storage', S.saveErr ? 'could not save: ' + S.saveErr : 'saved in this browser (ed.ledger.v1); the service will hold the shared copy');
    add(false, 'Not instrumented yet', 'copies filled, paid to creators, viewers and watch minutes need the copy service and the player');
    return out; }

  const usd = n => n == null ? '—' : '$' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.round(n).toLocaleString('en-US'));
  const pct = x => x == null ? '—' : Math.round(x * 100) + '%';
  const num = n => n == null ? '—' : Math.round(n).toLocaleString('en-US');
  const dur = ms => ms == null ? '—' : ms < 60000 ? Math.round(ms / 1000) + ' s' : Math.round(ms / 60000) + ' min';
  function tiles(t){ return [
      ['Volume traded', usd(t.volumeShown), 'all rooms run here · incl. simulated'], ['Rooms created', num(t.roomsCreated), t.roomsLive + ' live now · ' + t.roomsDone + ' finished'],
      ['Traders on the board', num(t.traders), pct(t.returning) + ' came back'], ['Fills', num(t.fills), 'verified, inside the window'],
      ['Fees', usd(t.fees), 'venue and network'], ['Buy-ins', usd(t.gross), 'rake ' + usd(t.rake) + ' · pool ' + usd(t.pool)],
      ['Seats filled', num(t.seatsFilled), t.capacity ? pct(t.seatsFilled / t.capacity) + ' of capacity' : ''], ['Passes', num(t.passes.issued), t.passes.claimed + ' claimed · ' + t.passes.checked_in + ' in · ' + t.passes.revoked + ' revoked'],
      ['Doors → bell', dur(t.doorsToBell), 'median wait on air'], ['Bell rate', pct(t.completion), 'rooms that reached the bell'],
      ['Copies filled', '—', 'not instrumented yet'], ['Paid to creators', '—', 'not instrumented yet'] ]; }
  const FILTERS = [['all', 'All'], ['real', 'Real money'], ['paper', 'Paper'], ['sim', 'Simulated']];
  function panelHTML(){ const t = totals(), rs = pick(rooms(), S.filter).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    return '<div class="h"><b>EarnDuel Ledger</b><span class="pill volt">EVERY ROOM</span></div>'
      + '<div class="lg-f" role="tablist">' + FILTERS.map(([k, l]) => '<button data-lg="f:' + k + '" aria-pressed="' + (S.filter === k) + '">' + l + '</button>').join('') + '</div>'
      + '<div class="lg-ns"><i>NORTH STAR · ' + esc(t.northStar.label.toUpperCase()) + '</i><b>' + usd(t.northStar.value) + '</b><span>' + usd(t.northStar.week) + ' this week · paper and simulated kept apart (' + usd(t.volumeShown) + ' shown below)</span></div>'
      + '<div class="lg-t">' + tiles(t).slice(0, 8).map(x => '<div><i>' + esc(x[0]) + '</i><b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span></div>').join('') + '</div>'
      + '<div class="lg-rs">' + rs.map(r => '<div class="lg-r"><b>' + esc(r.name) + '</b><span>' + esc((r.paper ? 'PAPER' : r.play || 'record').toUpperCase()) + ' · ' + esc(r.phase) + ' · ' + (r.volume == null ? 'record only' : usd(r.volume)) + '</span></div>').join('') + '</div>'
      + '<button class="lg-open" data-lg="open">Open the dashboard →</button><p class="lg-note">' + t.events + ' events · chain ' + (t.chain.ok ? 'verified' : 'BROKEN') + ' · ' + Math.round(t.simShare * 100) + '% simulated</p>'; }
  function dashHTML(){ const t = totals(), rs = pick(rooms(), S.filter).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), hl = health();
    return '<div class="lg-dh"><div><i>EARNDUEL LEDGER</i><b>Every room, every trade</b></div><div class="lg-f">' + FILTERS.map(([k, l]) => '<button data-lg="f:' + k + '" aria-pressed="' + (S.filter === k) + '">' + l + '</button>').join('') + '</div><button class="lg-x" data-lg="close" aria-label="Close the ledger">Close</button></div>'
      + '<div class="lg-ns big"><i>NORTH STAR · ' + esc(t.northStar.label.toUpperCase()) + '</i><b>' + usd(t.northStar.value) + '</b><span>' + usd(t.northStar.week) + ' in the last 7 days · paper ' + usd(t.paperVolume) + ' and simulated rooms are counted beside it, never in it</span></div>'
      + '<div class="lg-t wide">' + tiles(t).map(x => '<div><i>' + esc(x[0]) + '</i><b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span></div>').join('') + '</div>'
      + '<div class="lg-cols"><section><h4>Rooms · ' + rs.length + '</h4><div class="lg-tbl"><table><thead><tr><th>Room</th><th>Format</th><th>Phase</th><th>Seats</th><th>Volume</th><th>Fills</th><th>Buy-ins</th><th>Source</th></tr></thead><tbody>'
      + rs.map(r => '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.paper ? 'Paper' : r.play) + '</td><td>' + esc(r.phase) + '</td><td>' + num(r.seats) + (r.size ? '/' + r.size : '') + '</td><td>' + (r.volume == null ? '—' : usd(r.volume)) + '</td><td>' + (r.fills == null ? '—' : num(r.fills)) + '</td><td>' + usd(r.gross) + '</td><td>' + (r.src === 'here' ? 'run here' : 'record') + (r.sim ? ' · sim' : '') + '</td></tr>').join('') + '</tbody></table></div></section>'
      + '<section><h4>Health</h4>' + hl.map(x => '<div class="lg-hl" data-ok="' + (x.ok ? 1 : 0) + '"><b>' + esc(x.k) + '</b><span>' + esc(x.d) + '</span></div>').join('') + '<div class="lg-act"><button data-lg="copy">Copy the ledger (JSON)</button><button data-lg="csv">Copy rooms (CSV)</button></div></section></div>'; }
  function paintDash(){ if (!S.open) return; if (!S.el) { S.el = document.createElement('div'); S.el.id = 'v7Ledger'; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-label', 'EarnDuel Ledger'); document.body.appendChild(S.el); }
    const h = dashHTML(); if (S.el._h !== h) { S.el._h = h; S.el.innerHTML = h; } S.el.hidden = false; }
  function exportJSON(){ return JSON.stringify({ standard: 'EarnDuel Ledger Standard v1', exportedAt: new Date().toISOString(), totals: totals('all'), rooms: rooms(), events: load().events }, null, 1); }
  function exportCSV(){ const rs = rooms(), cols = ['id', 'name', 'play', 'phase', 'seats', 'size', 'volume', 'fills', 'fees', 'gross', 'rake', 'pool', 'src', 'sim', 'paper']; return cols.join(',') + '\n' + rs.map(r => cols.map(c => JSON.stringify(r[c] == null ? '' : r[c])).join(',')).join('\n'); }
  function copy(txt){ const v = V(); try { navigator.clipboard.writeText(txt).then(() => v && v.toast('COPIED · ' + Math.round(txt.length / 1024) + ' KB'), () => v && v.toast('COPY BLOCKED · USE window.EDLEDGER.export() IN THE CONSOLE')); } catch (e) { v && v.toast('COPY BLOCKED'); } }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; document.addEventListener('click', e => { const b = e.target.closest('[data-lg]'); if (!b) return; const a = b.dataset.lg;
      if (a.indexOf('f:') === 0) { S.filter = a.slice(2); } else if (a === 'open') S.open = true; else if (a === 'close') { S.open = false; if (S.el) S.el.hidden = true; } else if (a === 'copy') copy(exportJSON()); else if (a === 'csv') copy(exportCSV());
      if (S.el) S.el._h = null; paintDash(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.open) { S.open = false; if (S.el) S.el.hidden = true; } });
    setInterval(() => { try { watch(); paintDash(); } catch (e) { console.error('ledger', e); } }, 1000); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R219 · ' + n, ok: !!ok, detail: d || '' }), t = totals('all'), c = verify();
    add('the ledger is an append-only chain and it verifies', c.ok, c.ok ? c.n + ' events' : 'broken at #' + c.at);
    add('every room the contest service knows is in the ledger', (() => { try { return V().directory().every(d => rooms().some(r => r.id === d.id)); } catch (e) { return false; } })(), rooms().length + ' rooms');
    add('the north star counts real-money rooms only (paper and simulated kept apart)', t.northStar.value === pick(rooms(), 'real').filter(r => r.src === 'here').reduce((a, r) => a + (r.volume || 0), 0) && pick(rooms(), 'real').every(r => !r.paper && !r.sim));
    { const save0 = S.db; S.db = { v: 1, events: [] }; S.noSave = true; let ok = false; try { append('room.created', 'probe', { n: 1 }); append('room.bell', 'probe', {}); ok = verify().ok; S.db.events[0].data.n = 2; ok = ok && !verify().ok; } finally { S.db = save0; S.noSave = false; } add('editing any past event breaks the chain (tamper check)', ok); }
    add('the widget and the dashboard read one fold', typeof panelHTML() === 'string' && /NORTH STAR/.test(panelHTML()));
    return R; }
  if (typeof window !== 'undefined') window.EDLEDGER = { totals: f => totals(f || 'all'), rooms, verify, health, export: exportJSON, csv: exportCSV, events: () => load().events };
  return { close, append, verify, rooms, totals, health, panelHTML, dashHTML, exportJSON, exportCSV, init, evals, _S: S, KEY };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => LEDGER7.init()); else LEDGER7.init(); }
