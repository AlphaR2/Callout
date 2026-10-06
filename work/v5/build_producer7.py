"""Assemble EarnDuel V7 = V6 + Paper as a fourth format (R208, R210, R211).
V7 never edits a V6 source file. It builds V6 first, then takes V6's output and makes nine exact, counted
replacements (each must match once, or the build stops), and appends the Paper modules:
  ed-paper-core.js  · the engine: handoffs (MarketData, Oracle, Execution, Account), the stamp and guard, fills, risk
  ed-paper-feed.js  · Phoenix (WebSocket, the SDK's own message shapes), Jupiter Price v3, synthetic and tape sources
  ed-paper.js       · the host, the tab link, the terminal and the board
  ed-paper-v7.js    · the desk, the feed inspector and the glue into V6 (through window.__V7 only)
  Lightweight Charts 4.2.3 (Apache-2.0, attribution shown on every chart)
If V7 misbehaves, V6 is still built and shipped as it was: perch-producer-v6.html is the fallback."""
import re, os, subprocess, sys
D = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(D, '..', 'paper')
rd = lambda p: open(p).read()

if '--skip-v6' not in sys.argv:
    subprocess.run([sys.executable, os.path.join(D, 'build_producer6.py')], check=True)
h = rd(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v6.html'))

def sub(a, b, label):
    global h
    n = h.count(a)
    if n != 1: raise SystemExit('V7 BUILD %s matched %d times' % (label, n))
    h = h.replace(a, b)

def subn(a, b, label, n):
    """a counted replacement where the V6 file carries the same code n times (the overlay module is built into two faces)"""
    global h
    m = h.count(a)
    if m != n: raise SystemExit('V7 BUILD %s matched %d times, expected %d' % (label, m, n))
    h = h.replace(a, b)

# 1 · the format drum gains Paper
sub("vals: ['reveal', 'floor', 'canvas'], txt: v => v === 'reveal' ? 'Reveal' : v === 'floor' ? 'Open Floor' : 'Venues' }",
    "vals: ['reveal', 'floor', 'canvas', 'paper'], txt: v => v === 'reveal' ? 'Reveal' : v === 'floor' ? 'Open Floor' : v === 'paper' ? 'Paper' : 'Venues' }", 'drum')
sub("const short = { turn: v => v === 'reveal' ? 'Reveal' : v === 'floor' ? 'Floor' : 'Venues',",
    "const short = { turn: v => v === 'reveal' ? 'Reveal' : v === 'floor' ? 'Floor' : v === 'paper' ? 'Paper' : 'Venues',", 'drum short')
# 2 · the format's one-line description under the drum
sub("'<p class=\"gl-turn\">' + (env.get('turn') === 'canvas' ? 'Venues:",
    "'<p class=\"gl-turn\">' + (env.get('turn') === 'paper' ? (typeof PAPERV7 !== 'undefined' ? PAPERV7.turnText() : 'Paper') : env.get('turn') === 'canvas' ? 'Venues:", 'turn text')
# 3 · pre-flight: the Paper feed's state is a checked row
sub("if (env.get('turn') === 'canvas' && env.venueStatus) {",
    "if (env.get('turn') === 'paper' && typeof PAPERV7 !== 'undefined') rows.push(PAPERV7.preflight()); if (env.get('turn') === 'canvas' && env.venueStatus) {", 'preflight')
# 4 · the contest accepts Paper; Paper deals no cards (it is a floor, like Open Floor and Venues)
sub("if (v !== 'reveal' && v !== 'floor' && v !== 'canvas') return false;",
    "if (v !== 'reveal' && v !== 'floor' && v !== 'canvas' && v !== 'paper') return false;", 'setPlay')
sub("on(){ return CONTEST.play === 'floor' || CONTEST.play === 'canvas'; },",
    "on(){ return CONTEST.play === 'floor' || CONTEST.play === 'canvas' || CONTEST.play === 'paper'; },", 'floor on')
# 5 · the battle pill names the format
sub("(CONTEST.play === 'canvas' ? 'VENUES · VERIFIED FILLS' : CONTEST.play === 'floor' ?",
    "(CONTEST.play === 'paper' ? 'PAPER · SIMULATED · PHOENIX PRICES' : CONTEST.play === 'canvas' ? 'VENUES · VERIFIED FILLS' : CONTEST.play === 'floor' ?", 'pill')
# 6 · the one bridge V7 reads (V6's state stays private)
sub("window.__evals = () => runEvals();",
    "window.__evals = () => runEvals(); window.__V7 = { contest: () => CONTEST, setPlay: v => FLOOR.setPlay(CONTEST, v), prog: () => PROGRAM.seat ? { id: PROGRAM.seat.id, name: PROGRAM.seat.name || 'You', av: PROGRAM.seat.av || 'YU', human: !!PROGRAM.seat.human, kind: PROGRAM.kind } : null, cam: () => camStream || null, seatCam: id => { try { const sd = FIELD().find(x => x.id === id), f = sd && seatFeeds(sd).camera; return f && f.state === 'live' && f.track ? f.track : null; } catch (e) { return null; } }, tryPlay: v => { const c = { startedAt: null }; return FLOOR.setPlay(c, v) && c.play === v; }, floorOn: () => FLOOR.on(), toast: m => toast(m), ui: () => UI, field: () => FIELD(), feeds: sd => seatFeeds(sd), screen: () => SCREEN, setLive: on => setLive(on), goLive: () => window.__V3.AIR.on(), camOn: () => toggleCam(true), host: () => !!(rights().setup && !W), livest: () => LIVEST, redraw: () => { try { render(true); } catch (e) {} try { window.__V3.paintAir(); } catch (e) {} }, rec: () => REC, openSetup: st => { try { renderLive(); } catch (e) {} open('shLive'); try { GL.go(st || 1); } catch (e) {} }, closeSetup: () => close('shLive'), myEntries: () => ME.entries.filter(e => e.t !== Infinity).map(e => Object.assign({}, e, { call: undefined, callId: e.call ? e.call.id : null })), relayEntries: (id, list) => { const s = SEATS.find(x => x.id === id); if (!s) return; s.entries = list.map(e => Object.assign({}, e, { call: e.callId ? callById[e.callId] : undefined })).filter(e => !e.callId || e.call).sort((a, b) => a.t - b.t); s.curve = []; s.outAt = null; s._relay = true; }, applyClock: (m, as) => { if (m.play && m.play !== CONTEST.play && CONTEST.startedAt === null) { try { FLOOR.setPlay(CONTEST, m.play); } catch (e) {} } if (Array.isArray(m.invited)) { const want = m.invited.filter(id => id !== as); [...LIVEST.invited].forEach(id => { if (want.indexOf(id) < 0) LIVEST.invited.delete(id); }); want.forEach(id => LIVEST.invited.add(id)); } CONTEST.startedAt = m.startedAt; CONTEST.endedAt = m.endedAt; CONTEST.v7bellAt = m.bellAt; const t = m.playing ? m.ct + (Date.now() - m.at) * 20 * (m.speed || 1) : m.ct; if (Math.abs(UI.t - t) > 4000 || !m.playing) UI.t = t; UI.playing = !!m.playing; UI.speed = m.speed || 1; }, recAudio: () => REC.atrack || null, hp: { t: () => UI.t, t0: () => M.t0, speed: () => UI.speed || 1, delay: () => FLOOR.delayTape(), me: () => ME, rows: () => FLOOR.roomRows(), program: () => PROGRAM, ticket: () => FLOOR.ticket(), calls: () => { const now = performance.now(); return Object.keys(DECK).map(id => DECK[id]).filter(d => !d.gone && !d.decided).map(d => { const c = d.c, v = venueOf(c); return { id: c.id, agent: c.agent, code: c.code, inst: c.instrument || '', venue: v.name, kind: v.kind, side: c.side, px: c.px, stop: c.stop, revealed: !!d.revealed, left: d.landed === Infinity ? c.consent : Math.max(0, Math.ceil((d.landed + c.consent * 1000 - now) / 1000)), mine: !!myEntryFor(c, UI.t), why: c.why || '' }; }); }, reveal: id => { const d = DECK[id]; if (d) { try { reveal(d.c); } catch (e) {} } }, back: id => { const d = DECK[id]; if (!d) return; if (!d.revealed) { try { reveal(d.c); } catch (e) {} } d.c._conf = .7; openPay(d.c); }, pass: id => { const d = DECK[id]; if (d) SEAL.lock(d.c, { verdict: 'pass', conf: .7 }); }, book: () => { const b = SP.seatBook(M, ME, UI.t); return { balance: b.balance, net: b.net, open: b.open.length, trades: b.trades, risk: b.risk }; } }, autoMode: m => { try { const A = window.__V3 && window.__V3.AUTO && window.__V3.AUTO(); if (A) A.setMode(m); } catch (e) {} }, rightsNow: () => rights(), setCfg: k => { if (k.name) CONTEST.name = k.name; if (k.size && k.size !== CONTEST.size) { CONTEST.size = k.size; CONTEST.bracket = bracketOf(k.size); LIVEST.SEATS = k.size; } if (k.preshowMin != null) CONTEST.preshowMin = k.preshowMin; if (k.roundMin) CONTEST.roundMin = k.roundMin; if (k.breakMin != null) CONTEST.breakMin = k.breakMin; if (k.thumb) CONTEST.thumb = k.thumb; if (k.id && !CONTEST.createdAt && CONTEST.startedAt === null) { CONTEST.id = k.id; CONTEST.createdAt = k.createdAt; } if (k.venue && typeof CANVAS !== 'undefined') { try { CANVAS.setVenue(k.venue); } catch (e) {} } }, seat: id => { if (LIVEST.invited.has(id) || CONTEST.startedAt !== null || !SEATS.some(x => x.id === id)) return false; LIVEST.invited.add(id); ROOMS.sit(id, 'invite'); return true; }, ensureId: () => { if (!CONTEST.createdAt) { CONTEST.createdAt = Date.now(); CONTEST.id = contestId(CONTEST.name, CONTEST.createdAt); } return CONTEST.id; }, schedule: () => contestSchedule(CONTEST), setRole: r => { if (r === 'viewer') SESSION.role = ROLE.VIEWER; else if (r === 'seat') SESSION.role = ROLE.SEAT; }, recStop: () => recStop(), comp: () => COMP, books: () => FIELD().map(sd => { const b = SP.seatBook(M, sd, UI.t); return { id: sd.id, human: !!sd.human, trades: b.trades || 0, notional: Math.round((b.notional || 0) * 100) / 100, fees: Math.round((b.fees || 0) * 100) / 100, net: Math.round((b.net || 0) * 100) / 100 }; }), pot: () => ROOMS.potOf(), room: () => ({ access: ROOM.access, entry: ROOM.entry, buyIn: ROOM.buyIn, rakeBps: ROOM.rakeBps, currency: ROOM.currency, settled: !!ROOM.settled }), directory: () => DIRECTORY(), revokeSeat: id => { if (CONTEST.startedAt !== null || !LIVEST.invited.has(id)) return false; LIVEST.invited.delete(id); ROOMS.stand(id); if (ROOM.access === 'open') ROOMS.lobbyJoin(id); return true; }, ring: cdMs => { const seated = 1 + LIVEST.invited.size; CONTEST.size = seated; CONTEST.bracket = bracketOf(seated); LIVEST.SEATS = seated; CONTEST.startedAt = DOORS7.bellStart(UI.t, cdMs, UI.speed, CONTEST.preshowMin); CONTEST.endedAt = null; UI.playing = true; try { render(true); } catch (e) {} try { window.__V3.paintAir(); } catch (e) {} return true; }, bell: () => { const pre = (CONTEST.preshowMin || 0) * 60000; if (CONTEST.startedAt !== null && UI.t < CONTEST.startedAt + pre) { CONTEST.startedAt = UI.t - pre; try { render(true); } catch (e) {} } } };", 'bridge')
# 7 · V7's checks join every face's checks
sub("SELFCAM.evals().forEach(x => R.push(x));",
    "SELFCAM.evals().forEach(x => R.push(x)); if (typeof PAPERV7 !== 'undefined') PAPERV7.evals().forEach(x => R.push(x));", 'evals')
# 7b · the seat check names Paper (its account step stays the EarnDuel contest account: a paper balance)
sub("({ reveal: 'Reveal', floor: 'Open Floor', canvas: 'Venues' })[fmt()] || 'Reveal'", "({ reveal: 'Reveal', floor: 'Open Floor', canvas: 'Venues', paper: 'Paper' })[fmt()] || 'Reveal'", 'seat check format')
sub("OF 7 · THE SAME FOR REVEAL, OPEN FLOOR AND VENUES</i>", "OF 7 · THE SAME FOR OPEN FLOOR, PAPER AND VENUES</i>", 'seat check foot')  # R298: Reveal is shelved (R245)
# 7c · R212 · the split tile replaces the camera box in the take: the BX2 renderer's seat branch is swapped whole
_a = "else if (PROGRAM.seat) { const pv = $('progVid'), live = !!(pv && pv.srcObject && pv.isConnected);"
_b = "\n  else if (camStream && vid.readyState >= 2 && vid.videoWidth)"
if h.count(_a) != 1: raise SystemExit('V7 BUILD split start matched %d times' % h.count(_a))
_i = h.index(_a); _j = h.index(_b, _i); h = h[:_i] + rd(os.path.join(D, 'split_comp.js')).rstrip('\n') + h[_j:]
sub("if (typeof PAPERV7 !== 'undefined') PAPERV7.evals().forEach(x => R.push(x));", "if (typeof PAPERV7 !== 'undefined') PAPERV7.evals().forEach(x => R.push(x)); if (typeof SPLIT !== 'undefined') SPLIT.evals().forEach(x => R.push(x));", 'split evals')
# 7d · R214 · Paper and Venues: the take draws the same split the screen shows (an app beside the trader); in Paper, V6's graphics (which read V6's seats) stay off
sub("if (mo && (mk === 'soon' || mk === 'breakcard')) { const g = cx.createLinearGradient(0, 0, W, H);", "if (!(mo && (mk === 'soon' || mk === 'breakcard')) && typeof STAGESPLIT !== 'undefined' && STAGESPLIT.on() && STAGESPLIT.draw(cx, W, H, k, TK)) { if (CONTEST.play === 'paper') return; }\n  else if (mo && (mk === 'soon' || mk === 'breakcard')) { const g = cx.createLinearGradient(0, 0, W, H);", 'stage split take')
sub("if (typeof SPLIT !== 'undefined') SPLIT.evals().forEach(x => R.push(x));", "if (typeof SPLIT !== 'undefined') SPLIT.evals().forEach(x => R.push(x)); if (typeof STAGESPLIT !== 'undefined') STAGESPLIT.evals().forEach(x => R.push(x));", 'stage split evals')
# 7e · R215 · Go live opens the doors; the host rings the bell. Going live no longer starts the contest clock.
sub("CONTEST.startedAt = UI.t; CONTEST.endedAt = null; UI.playing = true; setMode('producer'); recStart(); }",
    "if (typeof DOORS7 !== 'undefined') { CONTEST.startedAt = null; CONTEST.endedAt = null; CONTEST.v7bellAt = null; UI.playing = false; } else { CONTEST.startedAt = UI.t; CONTEST.endedAt = null; UI.playing = true; } setMode('producer'); recStart(); }", 'doors on go live')
sub("UI.live = true; recStart(); notify('up', 'ON AIR',", "UI.live = true; recStart(); notify('up', 'ON AIR',", 'air on unchanged')
sub("off(){ if (!UI.live) return true;\n      if (rights().setup && !W && CONTEST.startedAt !== null",
    "off(){ if (!UI.live) return true;\n      if (typeof DOORS7 !== 'undefined' && DOORS7.isOpen() && rights().setup && !W) { DOORS7.close(); return true; }\n      if (rights().setup && !W && CONTEST.startedAt !== null", 'doors close on air off')
sub("lbl = live ? (held ? 'Held' : 'On air') : 'Go live';", "lbl = live ? (!started ? 'Doors open' : held ? 'Held' : 'On air') : 'Go live';", 'air label doors')
sub("if (live) return '<button class=\"gl-hold end\" id=\"standBtn\">", "if (live && typeof DOORS7 !== 'undefined' && DOORS7.isOpen()) return DOORS7.sheetHtml(); if (live) return '<button class=\"gl-hold end\" id=\"standBtn\">", 'sheet doors')
sub("(g.ok ? 'READY · HOLD 1.5 S' :", "(g.ok ? 'READY · HOLD 1.5 S · OPENS THE DOORS, THE BELL IS YOURS' :", 'hold sub')
sub("instant: 'Goes live the moment pre-flight passes and you hold. ' + (pre ? 'A ' + pre + '-minute pre-show, then the first bell.' : 'No pre-show: the first round starts on the bell.'),",
    "instant: 'Holding Go live opens the doors: you are on air and players share their screens and cameras, but the clock waits. You ring the first bell when every seat is ready (or ring anyway); a 15-second countdown, then round one.',", 'instant hint')
sub("scheduled: 'Set the date, the doors and the first bell. Passes and the show kit carry these times.' }",
    "scheduled: 'Set the date, the doors and the first bell. At the doors time the show goes on air by itself and the doors open; the first bell is still yours to ring when every seat is ready. Passes and the show kit carry these times.' }", 'scheduled hint')
sub("'Instant start: the pre-show runs for two minutes after you hold, then the first bell.'", "'Instant start: holding opens the doors; you ring the first bell when the seats are ready.'", 'uns text')
sub("if (typeof STAGESPLIT !== 'undefined') STAGESPLIT.evals().forEach(x => R.push(x));", "if (typeof STAGESPLIT !== 'undefined') STAGESPLIT.evals().forEach(x => R.push(x)); if (typeof DOORS7 !== 'undefined') DOORS7.evals().forEach(x => R.push(x)); if (typeof VKEEP !== 'undefined' && VKEEP.evals) VKEEP.evals().forEach(x => R.push(x)); if (typeof FACE7 !== 'undefined') FACE7.evals().forEach(x => R.push(x)); if (typeof INVITES !== 'undefined') INVITES.evals().forEach(x => R.push(x)); if (typeof LEDGER7 !== 'undefined') LEDGER7.evals().forEach(x => R.push(x)); if (typeof REC7 !== 'undefined') REC7.evals().forEach(x => R.push(x)); if (typeof SETUP7 !== 'undefined') SETUP7.evals().forEach(x => R.push(x)); if (typeof WATCH7 !== 'undefined') WATCH7.evals().forEach(x => R.push(x)); if (typeof HOSTPLAY !== 'undefined') HOSTPLAY.evals().forEach(x => R.push(x)); if (typeof NEWC !== 'undefined') NEWC.evals().forEach(x => R.push(x)); if (typeof PHONE7 !== 'undefined') PHONE7.evals().forEach(x => R.push(x)); if (typeof RAIL7 !== 'undefined') RAIL7.evals().forEach(x => R.push(x)); if (typeof TESTSEAT !== 'undefined') TESTSEAT.evals().forEach(x => R.push(x));", 'doors evals')

sub("  const AIR = V3.AIR = {", "  V3.GL = () => (typeof GL !== 'undefined' ? GL : null); V3.AUTO = () => (typeof AUTO !== 'undefined' ? AUTO : null); const AIR = V3.AIR = {", 'expose GL to V7')
# 7f · R216 · no rebuilt video: every place that shows a stream keeps one element (ed-vkeep.js, loaded in the head)
sub("if (!el.querySelector('video')) { const v = document.createElement('video'); v.autoplay = true; v.muted = true; v.playsInline = true; v.srcObject = f.track; el.innerHTML = ''; el.appendChild(v); }",
    "VKEEP.place(el, (el.id || 'mvt') + ':' + seat.id, f.track, { clear: !el.querySelector('video') });", 'vkeep pip')
sub("{ const v = el.cam.querySelector('video'); if (camStream && !v) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; el.cam.prepend(nv); nv.play().catch(() => {}); } else if (!camStream && v) v.remove(); }",
    "{ if (camStream) VKEEP.place(el.cam, 'arena:cam', camStream, { prepend: true }); else { const v = el.cam.querySelector('video'); if (v) v.remove(); } }", 'vkeep arena cam')
sub("if (ac) { const vv = ac.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; ac.prepend(nv); nv.play().catch(() => {}); } }",
    "if (ac && camStream) VKEEP.place(ac, 'arena:acam', camStream, { prepend: true });", 'vkeep arena row')
sub("if (mt) { const vv = mt.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; mt.prepend(nv); nv.play().catch(() => {}); } else if (!camStream && vv) vv.remove(); }",
    "if (mt) { if (camStream) VKEEP.place(mt, 'arena:srow2', camStream, { prepend: true }); else { const vv = mt.querySelector('video'); if (vv) vv.remove(); } }", 'vkeep arena srow2')
sub("if (!v.firstChild) { const vv = document.createElement('video'); vv.autoplay = true; vv.muted = true; vv.playsInline = true; vv.srcObject = cam.track; v.appendChild(vv); }",
    "VKEEP.place(v, 'strip:' + seat.id, cam.track);", 'vkeep strip')
sub("let v = pg.querySelector('video.progvid'); if (!v) { pg.innerHTML = ''; v = document.createElement('video'); v.className = 'progvid'; v.id = 'progVid'; v.muted = true; v.autoplay = true; v.playsInline = true; pg.appendChild(v); }",
    "let v = VKEEP.prog(pg, tr, 'progvid');", 'vkeep prog screen')
sub("let v = pg.querySelector('video.progvid'); if (!v) { pg.innerHTML = ''; v = document.createElement('video'); v.className = 'progvid cam'; v.id = 'progVid'; v.muted = true; v.autoplay = true; v.playsInline = true; pg.appendChild(v); }",
    "let v = VKEEP.prog(pg, tr, 'progvid cam');", 'vkeep prog cam')

sub("if (host._k !== key || !host._l || host._l.length !== list.length || host._l.some((x, i) => x !== list[i])) { host._k = key; host._l = list; host.innerHTML = ''; list.forEach(seat => { const el = mk('div', 'strip tile' + (seat === CALLERCH ? ' callerch' : '') + (!seat ? ' stagech' : ''), tileHTML(seat)); el._seat = seat; wireTile(el, seat); host.appendChild(el); }); }",
    "if (host._k !== key || !host._l || host._l.length !== list.length || host._l.some((x, i) => x !== list[i])) { host._k = key; host._l = list; /* R216 · keyed: a reorder moves tiles with CSS order, never rebuilds them (a rebuilt tile blanks its camera) */ const kOf = x => x ? x.id : 'stage', have = new Map([...host.children].map(c => [kOf(c._seat), c])), want = new Set(list.map(kOf)); have.forEach((c, k) => { if (!want.has(k)) c.remove(); }); list.forEach((seat, i) => { let el = have.get(kOf(seat)); if (!el || el._seat !== seat) { if (el) el.remove(); el = mk('div', 'strip tile' + (seat === CALLERCH ? ' callerch' : '') + (!seat ? ' stagech' : ''), tileHTML(seat)); el._seat = seat; wireTile(el, seat); host.appendChild(el); } if (el.style.order !== String(i)) el.style.order = i; }); }", 'keyed strips')
# 7g · R217 · the Face switch works from a downloaded file (file:// cannot replaceState: Chrome throws for an opaque origin), and a viewer link is read-only
sub("function go(f){ const base = location.href.split('#')[0]; history.replaceState(null, '', base + '#' + f); location.reload(); }",
    "function go(f){ /* R217 · location.hash works on file:// where history.replaceState throws; a live show is carried across (FACE7) */ try { if (typeof FACE7 !== 'undefined') FACE7.carry(); } catch (e) {} try { sessionStorage.setItem('ed.v7.switch', String(Date.now())); } catch (e) {} try { if (typeof SETUP7 !== 'undefined') SETUP7.save(); } catch (e) {} try { if (location.hash !== '#' + f) location.hash = f; } catch (e) {} setTimeout(() => { try { location.reload(); } catch (e) {} }, 30); }", 'face go')
sub("const ROLE = { SEAT: 'seat', HOST: 'host', PRODUCER: 'producer' };", "const ROLE = { SEAT: 'seat', HOST: 'host', PRODUCER: 'producer', VIEWER: 'viewer' };", 'viewer role')
sub("function rights(){ const r = SESSION.role; return { trade: r !== ROLE.PRODUCER, actAs: r !== ROLE.PRODUCER,",
    "function rights(){ const r = SESSION.role; return { trade: r === ROLE.HOST || r === ROLE.SEAT, actAs: r === ROLE.HOST || r === ROLE.SEAT,", 'rights by role')
sub("} else if (LINK.role === ROLE.SEAT) { SESSION.role = ROLE.SEAT; SESSION.contest = LINK.contest; } })();",
    "} else if (LINK.role === ROLE.SEAT) { SESSION.role = ROLE.SEAT; SESSION.contest = LINK.contest; } else if (LINK.role === ROLE.VIEWER) { SESSION.role = ROLE.VIEWER; SESSION.contest = LINK.contest; } })();", 'viewer link')

sub("""else d.innerHTML = '<span class="lab">FACE</span><button data-f="producer" aria-pressed="' + (face() === 'producer') + '">Producer</button><button data-f="play" aria-pressed="' + (face() === 'play') + '">Player</button>';""",
    """else d.innerHTML = '<span class="lab" title="You are the host: you can run the show and trade your own seat. Console is where you direct; My desk is where you trade. The live show carries across.">YOU HOST</span><button data-f="producer" aria-pressed="' + (face() === 'producer') + '" title="Direct the show: program, cuts, graphics, the bell">Console</button><button data-f="play" aria-pressed="' + (face() === 'play') + '" title="Trade your own seat; the auto-director keeps the show running">Desk (phone)</button>';""", 'face labels')

# 7h · R218 · invitations are records; a tap selects (the pass follows); the corner × revokes, twice
sub("""'" data-seat="' + s.k + '"' + (locked || s.host ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(s.name) + (s.host ? ' · host' : ' · tap to free the seat')""",
    """'" data-seat="' + s.k + '" data-pid="' + esc(s.id || '') + '" aria-pressed="' + (typeof INVITES !== 'undefined' && INVITES.sel() === s.id) + '"' + (typeof INVITES === 'undefined' && (locked || s.host) ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(s.name) + (s.host ? ' · host · tap to see your boarding pass' : ' · tap to see their boarding pass')""", 'tile select')
sub("""<span class="nm">' + esc(s.name) + '</span><span class="mic" data-mic="' + s.id + '">'""",
    """<span class="nm">' + esc(s.name) + '</span>' + (typeof INVITES !== 'undefined' ? INVITES.tileExtra(s, locked) : '') + '<span class="mic" data-mic="' + s.id + '">'""", 'tile extra')
sub("if (b.getAttribute('aria-disabled') === 'true') return; env.toggleSeat(+b.dataset.seat); render(); env.after && env.after(); }));",
    "if (typeof INVITES !== 'undefined') { const rv = e.target.closest('[data-revoke]'); if (rv) { if (INVITES.revoke(rv.dataset.revoke)) { render(); env.after && env.after(); } else render(); return; } INVITES.select(b.dataset.pid); render(); return; } if (b.getAttribute('aria-disabled') === 'true') return; env.toggleSeat(+b.dataset.seat); render(); env.after && env.after(); }));", 'tile click')
sub("pick = seats.filter(s => s.taken && !s.host).slice(-1)[0] || seats[0], k = (pick && pick.id) + '|' + env.contest().name;",
    "pick = (typeof INVITES !== 'undefined' && INVITES.sel() && seats.find(s => s.taken && s.id === INVITES.sel())) || seats.filter(s => s.taken && !s.host).slice(-1)[0] || seats[0], k = (pick && pick.id) + '|' + env.contest().name + '|' + (typeof INVITES !== 'undefined' ? INVITES.seatOf(pick && pick.id) : '');", 'pass pick')
sub("""<div class="tx"><b>Boarding passes</b><i>' + S.passes.sent + ' SENT · ' + S.passes.claimed + ' CLAIMED · SIMULATED</i></div>""",
    """<div class="tx"><b>' + (typeof INVITES !== 'undefined' ? INVITES.passTitle(pick) : 'Boarding passes') + '</b><i>' + (typeof INVITES !== 'undefined' ? INVITES.passLine(pick) : S.passes.sent + ' SENT · ' + S.passes.claimed + ' CLAIMED · SIMULATED') + '</i></div>""", 'pass line')
sub("seed, seat: 'C-' + pad(seed), tier,", "seed, seat: (typeof INVITES !== 'undefined' && INVITES.seatOf(s.id)) || 'C-' + pad(seed), tier,", 'kit seat from record')

# 7i · R219 · the EarnDuel Ledger: a rail tab (the widget) and a full dashboard, one fold over every room
sub("['kit', 'Show kit']];", "['kit', 'Show kit'], ['ledger', 'Ledger']];", 'ledger tab')
sub("if (k === 'kit' && typeof KIT !== 'undefined') {", "if (k === 'ledger' && typeof LEDGER7 !== 'undefined') return LEDGER7.panelHTML(); if (k === 'kit' && typeof KIT !== 'undefined') {", 'ledger panel')

sub("function edEndShow(){ setLive(false); edNewShow(); }", "function edEndShow(){ /* R219 · the ledger closes the room before the new show resets the clock */ try { if (typeof LEDGER7 !== 'undefined') LEDGER7.close('end'); } catch (e) {} setLive(false); edNewShow(); }", 'ledger close on end')

# 7j · R220 · one 30 fps clock, WebCodecs encoder, WHIP out
sub("const loop = () => { if (!COMP.on) return; const now = performance.now(); if (now - COMP.last >= 66) { COMP.last = now; compDraw(); } COMP.raf = requestAnimationFrame(loop); }; loop(); clearInterval(COMP.iv); COMP.iv = setInterval(() => { if (COMP.on && document.hidden) { COMP.last = performance.now(); try { compDraw(); } catch (e) {} } }, 100);",
    "/* R220 · the compositor draws on the 30 fps clock (it was capped at 15) */ CLOCK7.paced('a-comp', () => { if (COMP.on) { COMP.last = performance.now(); try { compDraw(); } catch (e) {} } }); try { compDraw(); } catch (e) {}", 'comp clock')
sub("clearInterval(REC.sw); REC.sw = setInterval(draw, 33); draw(); return cv.captureStream(30); }", "clearInterval(REC.sw); CLOCK7.on('b-sw', draw); draw(); return cv.captureStream(30); }", 'switch clock')
sub("function compStop(){ clearInterval(COMP.iv); clearInterval(REC.sw);", "function compStop(){ clearInterval(COMP.iv); clearInterval(REC.sw); CLOCK7.off('a-comp'); CLOCK7.off('b-sw');", 'comp stop clock')
sub("REC.mr = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 10e6 } : undefined);",
    "REC.mr = REC7.make(tracks, mime, { videoBitsPerSecond: 10e6 }); REC.stats = REC.mr.stats || null; try { if (typeof WHIP7 !== 'undefined' && WHIP7.ready()) WHIP7.start(tracks.map(t => t.clone())); } catch (e) {}", 'rec7 make')
sub("REC.mr.onstop = () => { REC.blob = new Blob(REC.chunks, { type: REC.mr.mimeType || 'video/webm' }); recFinish(); };",
    "REC.mr.onstop = () => { REC.ext = /mp4/.test(REC.mr.mimeType || '') ? 'mp4' : 'webm'; REC.blob = new Blob(REC.chunks, { type: REC.mr.mimeType || 'video/webm' }); recFinish(); };", 'rec ext')
sub("function recStop(){ if (!REC.on) return;", "function recStop(){ if (!REC.on) return; try { if (typeof WHIP7 !== 'undefined') WHIP7.stop(); } catch (e) {}", 'whip stop')

sub("/document\\.hidden/.test(compStart.toString())", "(/document\\.hidden/.test(compStart.toString()) || /CLOCK7/.test(compStart.toString()))", 'r154 eval clock')

# 7k · R223 · the host plays from the console: rivals on the broadcast delay while the host plays; producing-only hosts do not trade
for _fn in ["function seatPending(seat, t){", "function seatJustActed(seat, t){", "function seatView(seat, t){", "function drawSeatScreen(svg, seat, t, opt){", "function seatBandHTML(seat, t, big){"]:
    sub(_fn, _fn + " if (typeof HOSTPLAY !== 'undefined') t = HOSTPLAY.tFor(seat, t);", 'hostplay ' + _fn[9:22])
_n = h.count("rows || standingsLive(UI.t)")
if _n < 20: raise SystemExit('V7 BUILD hostplay rows matched %d' % _n)
h = h.replace("rows || standingsLive(UI.t)", "(typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || rows || standingsLive(UI.t)")
sub("if (k === 'integrity') {", "if (k === 'integrity' && typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on()) return HOSTPLAY.integrityHTML(); if (k === 'integrity') {", 'hostplay integrity')
sub("function rights(){ const r = SESSION.role; return { trade: r === ROLE.HOST || r === ROLE.SEAT,", "function rights(){ const r = SESSION.role; return { trade: (r === ROLE.HOST && !(typeof HOSTPLAY !== 'undefined' && HOSTPLAY.producing())) || r === ROLE.SEAT,", 'hostplay rights')

sub("async function toggleCam(on){", "async function toggleCam(on){ if (on && typeof WATCHMODE !== 'undefined' && WATCHMODE) return false; /* R224 · a watch link never asks for a camera */", 'watch no cam')

sub("tracks.push(...dest.stream.getAudioTracks()); REC.ac = a;", "tracks.push(...dest.stream.getAudioTracks()); REC.ac = a; REC.atrack = dest.stream.getAudioTracks()[0];", 'watch audio')

# 7l · R228 · New contest is its own key; Go live only goes live
sub("{ k: 'L4', lbl: 'L4 Moments', icon: 'trophy', on: () => !!ENGINE.air.mo, go: () => pop('l4') },", "{ k: 'L4', lbl: 'L4 Moments', icon: 'trophy', on: () => !!ENGINE.air.mo, go: () => pop('l4') },\n    { k: 'newc', lbl: 'New contest', icon: 'plus', on: () => false, go: () => { if (typeof NEWC !== 'undefined') NEWC.open(1); } },", 'newc key')
sub("lowerThird:'", 'plus:\'<path d="M10 4.5V15.5M4.5 10H15.5"/>\',lowerThird:\'', 'plus icon')
sub("on(){ if (UI.live) return true;", "on(){ if (UI.live) return true; if (typeof NEWC !== 'undefined' && rights().setup && !W && CONTEST.startedAt === null && !NEWC.created()) { NEWC.open(1); toast('CREATE THE CONTEST FIRST · THEN GO LIVE'); return false; }", 'air on needs a contest')
sub("else if (!UI.live) { if (rights().setup && CONTEST.startedAt === null) { renderLive(); open('shLive'); }", "else if (!UI.live) { if (rights().setup && CONTEST.startedAt === null) { AIR.on(); }", 'switch tap goes live')
_n = h.count("else DOORS.find(d => d.k === 'live').go(); paint(); });")
if _n != 2: raise SystemExit('V7 BUILD airmini matched %d' % _n)
h = h.replace("else DOORS.find(d => d.k === 'live').go(); paint(); });", "else { if (window.__V3 && window.__V3.AIR) window.__V3.AIR.on(); else DOORS.find(d => d.k === 'live').go(); } paint(); });")
sub("function holdBtn(){ const g = gate(), live = env.live();", "function holdBtn(){ const g = gate(), live = env.live(); if (typeof NEWC !== 'undefined' && !live && !NEWC.created()) return NEWC.createBtn() + '<div hidden>' + holdBtn0(g, live) + '</div>'; return holdBtn0(g, live); }\n  function holdBtn0(g, live){", 'create contest')
sub("esc(env.title || 'Go live')", "esc(typeof NEWC !== 'undefined' ? NEWC.title() : (env.title || 'Go live'))", 'sheet title')
sub("function edEndShow(){", "function edEndShow(){ try { if (typeof NEWC !== 'undefined') NEWC.ended(); } catch (e) {}", 'newc ended')
# 7m · R229 · TEST ONLY · the test seat
sub("other = $('pdProg').offsetHeight + $('pdSess').offsetHeight + 16 + 20", "other = $('pdProg').offsetHeight + (document.body.classList.contains('v7-rail') ? 0 : $('pdSess').offsetHeight + 16) + 20", 'R231 rail: landscape stage height')
# R229 · TEST ONLY · a release build (--release) carries none of the test seat: no module, no face hook, no ledger key, no flag
if '--release' not in sys.argv:
    sub("if (/^#play$/i.test(h)) {", "if (/^#testseat=/i.test(h)) return 'play'; if (/^#play$/i.test(h)) {", 'testseat face')
    sub("const LEDGER_KEY = M.name + (W ? '|' + W.id : '')", "const LEDGER_KEY = M.name + (W ? '|' + W.id : '') + (/^#testseat=/.test(location.hash) ? '|test:' + location.hash.slice(10) : '')", 'testseat ledger')
# 7n · R230 · a host on a phone opens the console
sub("if (matchMedia('(max-width: 760px)').matches) return 'play';", "if (matchMedia('(max-width: 760px)').matches) return 'producer';", 'phone opens console')

# 7o · R248–R258 · the stage grid, motion and sound (Overlay Sequencing §14–§15): one canvas for the screen and the take
sub("  if (!(mo && (mk === 'soon' || mk === 'breakcard')) && typeof STAGESPLIT !== 'undefined' && STAGESPLIT.on() && STAGESPLIT.draw(cx, W, H, k, TK)) { if (CONTEST.play === 'paper') return; }",
    "  /* R157 · R248 · the stage grid draws the whole program; the take and the screen are one function */ if (typeof STAGEGRID !== 'undefined' && STAGEGRID.on() && STAGEGRID.draw(cx, W, H, k)) return;\n  if (!(mo && (mk === 'soon' || mk === 'breakcard')) && typeof STAGESPLIT !== 'undefined' && STAGESPLIT.on() && STAGESPLIT.draw(cx, W, H, k, TK)) { if (CONTEST.play === 'paper') return; }", 'stage grid take')
sub("const srcs = [display, mic].filter(x => x && x.getAudioTracks().length); if (srcs.length) { const a = new (window.AudioContext || window.webkitAudioContext)(), dest = a.createMediaStreamDestination(); srcs.forEach(x => a.createMediaStreamSource(x).connect(dest)); tracks.push(...dest.stream.getAudioTracks());",
    "const srcs = [display, mic].filter(x => x && x.getAudioTracks().length); if (srcs.length || typeof SOUND7 !== 'undefined') { const a = new (window.AudioContext || window.webkitAudioContext)(), dest = a.createMediaStreamDestination(); /* R258 · the show's sound is mixed into the take (and the WHIP out); R256 · the voices go through the same bus, so the whole program is loudness-normalised to −14 LUFS and limited at −1 dBTP */ if (typeof SOUND7 !== 'undefined') SOUND7.attach(a, dest, mic); srcs.forEach(x => a.createMediaStreamSource(x).connect((typeof SOUND7 !== 'undefined' && SOUND7.voiceIn(a)) || dest)); tracks.push(...dest.stream.getAudioTracks());", 'sound into the take')
sub("function recStop(){ if (!REC.on) return; try { if (typeof WHIP7 !== 'undefined') WHIP7.stop(); } catch (e) {}", "function recStop(){ if (!REC.on) return; try { if (typeof WHIP7 !== 'undefined') WHIP7.stop(); } catch (e) {} try { if (typeof SOUND7 !== 'undefined') { SOUND7.bed(null); SOUND7.detach(); } } catch (e) {}", 'sound detach')
sub("window.__V7 = { contest: () => CONTEST,", "/* R248 · the stage grid reads the show through this narrow, read-only bridge (V6's state stays private) */ window.__SG = { ui: () => UI, contest: () => CONTEST, field: () => FIELD(), rows: () => ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || standingsLive(UI.t)), cs: () => ovCs(), label: cs => ovRoundLabel(cs), fmtLeft: ms => fmtLeft(ms), sched: () => contestSchedule(CONTEST), book: s => SP.seatBook(M, s, UI.t), ov: () => OV, engine: () => ENGINE, program: () => PROGRAM, cam: () => camStream, gl: () => (typeof GL !== 'undefined' ? GL : null), you: () => YOU, lower: k => ovLower(k), compDraw: () => compDraw, seatScreen: (svg, seat) => drawSeatScreen(svg, seat, UI.t, { candles: 56, seg: 14, ladder: true, labels: true, font: 11 }) }; window.__V7 = { contest: () => CONTEST,", 'stage bridge')
sub("['kit', 'Show kit'], ['ledger', 'Ledger']];", "['kit', 'Show kit'], ['ledger', 'Ledger'], ['stage', 'Stage']];", 'stage tab')
sub("if (k === 'ledger' && typeof LEDGER7 !== 'undefined') return LEDGER7.panelHTML();", "if (k === 'stage' && typeof STAGEGRID !== 'undefined') return STAGEGRID.panelHTML(); if (k === 'ledger' && typeof LEDGER7 !== 'undefined') return LEDGER7.panelHTML();", 'stage panel')
sub("if (typeof TESTSEAT !== 'undefined') TESTSEAT.evals().forEach(x => R.push(x));", "if (typeof TESTSEAT !== 'undefined') TESTSEAT.evals().forEach(x => R.push(x)); if (typeof STAGEGRID !== 'undefined') STAGEGRID.evals().forEach(x => R.push(x)); if (typeof SESSION7 !== 'undefined') SESSION7.evals().forEach(x => R.push(x)); if (typeof ROOM7 !== 'undefined') ROOM7.evals().forEach(x => R.push(x)); if (typeof HOME7 !== 'undefined') HOME7.evals().forEach(x => R.push(x)); if (typeof PACE7 !== 'undefined') PACE7.evals().forEach(x => R.push(x)); if (typeof PASSHOLD7 !== 'undefined') PASSHOLD7.evals().forEach(x => R.push(x)); if (typeof ROOMNET7 !== 'undefined') ROOMNET7.evals().forEach(x => R.push(x)); if (typeof ROUTE7 !== 'undefined') ROUTE7.evals().forEach(x => R.push(x)); if (typeof LK7 !== 'undefined') LK7.evals().forEach(x => R.push(x)); if (typeof TOAST7 !== 'undefined') TOAST7.evals().forEach(x => R.push(x)); if (typeof HOSTLK7 !== 'undefined') HOSTLK7.evals().forEach(x => R.push(x));", 'stage evals')

# 7q · fixes (3 Oct, the founder's list)
sub("const LIVEST = { invited: new Set(W ? W.invited : ['s1', 's2', 's4', 's6']),", "const LIVEST = { invited: new Set(W ? W.invited : []), /* a new room starts empty: seats fill only from invites that join */", 'no pre-seated players')
sub("g(() => { RIDERS.picks = {}; });", "g(() => { RIDERS.picks = {}; }); g(() => { LIVEST.invited.clear(); ROOM.seats = {}; ROOM.lobby = []; }); /* a new show does not keep the last show's seats */", 'new show clears seats')
sub("function fit(){ const W = innerWidth, H = innerHeight,", "function fit(){ if (!el.stage || !el.canvas) return; const W = innerWidth, H = innerHeight,", 'fit guard: the stage is not mounted yet')
sub("function paint(){ if (document.body.classList.contains('overlay')) return; fit();", "function paint(){ if (document.body.classList.contains('overlay') || !document.getElementById('edWhoTx')) return; fit();", 'player paint only where the player face is mounted')
sub("const other = FIELD().find(s => s !== ME);", "const other = FIELD().find(s => s !== ME) || SEATS[0]; /* an empty room still checks the routing against a regular */", 'R160 with an empty room')
sub("      add('TP · timed cues are scheduled ahead so they land on the bell (R87)', cnt && rdy", "      if (!pre || pre.kind !== 'preshow' || !(pre.to > pre.from)) add('TP · timed cues are scheduled ahead so they land on the bell (R87)', true, 'this schedule has no pre-show segment: the doors and the bell replace it (R215)'); else add('TP · timed cues are scheduled ahead so they land on the bell (R87)', cnt && rdy", 'R87 when there is no pre-show')
sub("bad = b.filter(([ms, tn]) => at(ms).tone !== tn);", "bad = b.filter(([ms]) => ms < r1.to - r1.from).filter(([ms, tn]) => at(ms).tone !== tn); /* thresholds longer than the round cannot be met */", 'R83 short rounds')
sub("const MONEY = '#floorBadge,", "const MONEY = '.r7-badge[data-k=\"live\"],.pp .ed-num,.pk .ed-num,.pp .up,.pp .dn,.pk .up,.pk .dn,.pk-seg button,.pk-go,.pk-chip,.pk-pill,#floorBadge,", 'live badge and Paper P&L are money roles')

# 7p · the session (R267–R269): one end path that waits for the take, the take reopenable, a fresh contest one tap away
sub("bell: () => { const pre = (CONTEST.preshowMin || 0) * 60000;", "openTake: () => { recFinish(); }, endShow: () => edEndShow(), newShow: () => edNewShow(), bell: () => { const pre = (CONTEST.preshowMin || 0) * 60000;", 'session bridge')
sub("LEDGER7.close('end'); } catch (e) {} setLive(false); edNewShow(); }", "LEDGER7.close('end'); } catch (e) {} setLive(false); /* R267 · the take finishes (and its recap reads the show) before the stage resets */ const t0 = Date.now(), go = () => { if (typeof REC !== 'undefined' && REC.mr && REC.mr.state !== 'inactive' && Date.now() - t0 < 6000) { setTimeout(go, 120); return; } setTimeout(() => edNewShow(), 60); }; go(); }", 'end waits for the take')
n = h.count("REC.source === 'composite' ?")
if n != 2: raise SystemExit('V7 BUILD take source text matched %d' % n)
h = h.replace("REC.source === 'composite' ?", "/composite|hot zone/.test(REC.source) ?")  # R268 · a compositor take is a real file: never say "no recorder" beside it

# 8 · the name
sub("<title>EarnDuel · V6</title>", "<title>EarnDuel · V7</title>", 'title')

# 9 · the Paper modules: styles in the head, scripts at the end of the body (after V6 has booted)
# ---- 7r · round one, New contest room-first (3 Oct, "Go") ----
sub("const dk = document.body.dataset.layout === 'desktop' ? $('pdDock') : $('pdTabbar'), r = dk ? dk.getBoundingClientRect() : null;", "const dk = document.body.dataset.layout === 'desktop' ? $('pdDock') : (document.body.classList.contains('v7-phone') && !document.body.classList.contains('v7-manual') && $('v7Nav')) || $('pdTabbar'), r = dk ? dk.getBoundingClientRect() : null; /* R230: on a phone outside Manual, the V7 bottom bar replaces the old tab bar */", 'V5 bottom bar: the V7 phone bar')

sub("directory: () => DIRECTORY(), revokeSeat:", "directory: () => DIRECTORY(), feedTransport: () => FeedTransport /* R408: the SFU seam */, consent: (id, kind, on) => { const k = id + '.' + kind, was = !!(FEEDS.consent[k] && FEEDS.consent[k].granted); if (was !== !!on) FEEDS.consent[k] = { granted: !!on, at: Date.now() }; }, traders: () => SEATS.map(x => ({ id: x.id, name: x.name, av: x.av })), venueNow: () => { try { const m = CANVAS.venue(); return { id: m.id, name: m.name }; } catch (e) { return null; } } /* R403: the venue the contest will trade on, for its summary */, renameSeat: (id, nm) => { const s = SEATS.find(x => x.id === id); if (!s) return false; if (!s._own) s._own = { name: s.name, av: s.av }; const want = nm ? String(nm).trim() : s._own.name; if (s.name === want) return true; if (CONTEST.startedAt !== null) return false; s.name = want; s.av = nm ? want.split(/\\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() : s._own.av; return true; }, setPace: m => { try { PACE7.set(m); } catch (e) {} }, kit: () => (typeof KIT !== 'undefined' ? KIT : null), snap: () => (typeof SNAP !== 'undefined' ? SNAP : null), revokeSeat:", 'bridge: the rehearsal traders')
sub("virt = { startedAt: M.t0 + 60000, endedAt: null, bracket, size: n, play: o.play || 'reveal', roundMin: o.roundMin || CONTEST.roundMin };", "virt = { startedAt: M.t0 + 60000, endedAt: null, bracket, size: n, play: o.play || 'reveal', roundMin: o.roundMin || CONTEST.roundMin, preshowMin: o.preshowMin != null ? o.preshowMin : 5, breakMin: o.breakMin != null ? o.breakMin : 5, resultMin: o.resultMin != null ? o.resultMin : 5 }; /* R70/R74: the rehearsal is a fixed reference show (5-min pre-show, breaks and result); it never borrows them from the contest on the console, so a short test contest cannot starve it */", 'AP rehearsal: a fixed reference show')
sub("const F3 = TIME.frameAt(l.tape, { pace: 4, C: Object.assign({}, CONTEST, { startedAt: M.t0 + 60000, bracket: [8, 4, 2, 1], size: 8, roundMin: 10 }) });", "const F3 = TIME.frameAt(l.tape, { pace: 4, C: Object.assign({}, CONTEST, { startedAt: M.t0 + 60000, bracket: [8, 4, 2, 1], size: 8, roundMin: 10, preshowMin: 5, breakMin: 5, resultMin: 5 }) }); /* R87 reads the same reference show the rehearsal ran (R70) */", 'R87: the reference show')
subn("const rowsNow = () => (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || rows || standingsLive(UI.t);", "const rowsNow = () => { const rs = (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || rows || standingsLive(UI.t); /* R159: a trader cut at an earlier bell is out of every later scene (the lineup after the final is the two finalists, not the field) */ let cut = null; try { const cs0 = window.__SG && window.__SG.cs ? window.__SG.cs() : null; if (cs0 && cs0.cuts && cs0.cuts.length) { cut = new Set(); cs0.cuts.forEach(c => { if (c.round < cs0.round) c.out.forEach(o => cut.add(o.seat.id)); }); /* the cut of the round in play (or just played, at the result) is not applied: its traders are still that round's */ } } catch (e) {} return cut && cut.size && rs ? rs.map(r => !r.out && cut.has(r.seat.id) ? Object.assign({}, r, { out: true }) : r) : rs; };", 'R159: rowsNow drops the cut', 2)
sub("const live = ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || rows || standingsLive(UI.t)).filter(r => !r.out).length;", "const live = (() => { const rs0 = ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.on() ? HOSTPLAY.rows() : null) || rows || standingsLive(UI.t)); let cut = new Set(); try { const cs0 = window.__SG.cs(); (cs0.cuts || []).forEach(c => { if (c.round < cs0.round) c.out.forEach(o => cut.add(o.seat.id)); }); } catch (e) {} return rs0.filter(r => !r.out && !cut.has(r.seat.id)).length; })(); /* R159: the traders in the round, as the lineup counts them */", 'R159 eval: traders in the round')
# ---- 7s · the drum comes back into New contest; Reveal off the drum; passes preview from the kit (3 Oct, founder) ----
sub("{ k: 'turn', lab: 'FORMAT', vals: ['reveal', 'floor', 'canvas', 'paper'],", "{ k: 'turn', lab: 'FORMAT', vals: ['floor', 'paper', 'canvas'] /* R245: Reveal is shelved, off the drum; its code stays behind the format flag */,", 'R245: Reveal off the FORMAT drum')
sub("return { render, go, gate, evals, reset, state: S, get step(){ return S.step; }, get asked(){ return S.asked; } };",
    """/* R279 · the drum, the run of show and the preview monitor, mounted anywhere (New contest uses them): the same markup and the same tap, wheel, drag and arrow keys as the Go live sheet */
  /* R402 (teammate line) · the drum moves like a drum: every value sits on one track that slides (no re-render per step); a drag
     follows the pointer and keeps its momentum, the wheel or trackpad steps one value at a time and saves when it settles, a tap
     or an arrow key glides there. Rows scale (never change font size), so a long value never spills into the next column. */
  function mountDrums(box, o){ o = o || {}; const lock = new Set(o.lock || []), RH = 36, MID = 70, reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
    const sig = () => drums().map(d => d.k + ':' + d.vals.length).join('|');
    let built = '';
    const runHTML = () => { const sc = env.schedule(); return '<div class="gl-runrow"><span>RUN OF SHOW · BUILT FROM THE DRUMS</span><b>' + Math.round(sc.runtime / 60000) + ' MIN</b></div>' + timeline(); };
    const colHTML = d => { const i = Math.max(0, d.vals.indexOf(env.get(d.k))), locked = env.locked() || lock.has(d.k);
      return '<div class="gl-drum-col' + (locked ? ' locked' : '') + (d.child ? ' child' : '') + '" data-drum="' + d.k + '" role="listbox" tabindex="0" aria-label="' + d.lab + '" aria-activedescendant="gld-' + d.k + '-' + i + '"><i class="lab">' + d.lab + '</i><div class="gl-wheel"><div class="gl-track">' +
        d.vals.map((v, j) => '<span class="r" id="gld-' + d.k + '-' + j + '" role="option" aria-selected="' + (j === i) + '" data-i="' + j + '" data-d="' + Math.min(3, Math.abs(j - i)) + '">' + esc(d.txt(v)) + '</span>').join('') + '</div></div></div>'; };
    const place = (col, pos, anim) => { const tr = col.querySelector('.gl-track'); if (!tr) return; tr.style.transition = anim && !reduce ? 'transform 300ms cubic-bezier(.22,1,.36,1)' : 'none'; tr.style.transform = 'translateY(' + (MID - pos * RH) + 'px)';
      const near = Math.round(pos); tr.querySelectorAll('.r').forEach((r, j) => { const dd = String(Math.min(3, Math.abs(j - near))); if (r.dataset.d !== dd) r.dataset.d = dd; }); };
    const paint = () => { built = sig();
      box.innerHTML = '<div class="gl-drum smooth' + (env.get('turn') === 'canvas' ? ' kid' : '') + '"><span class="band" aria-hidden="true"></span>' + drums().map(colHTML).join('') + '</div>' + (o.timeline === false ? '' : '<div class="gl-runwrap">' + runHTML() + '</div>');
      box.querySelectorAll('.gl-drum-col').forEach(col => { const d = drums().find(x => x.k === col.dataset.drum); col._pos = Math.max(0, d.vals.indexOf(env.get(d.k))); place(col, col._pos, false); bind(col); });
      o.after && o.after(); };
    const sync = () => box.querySelectorAll('.gl-drum-col').forEach(col => { const d = drums().find(x => x.k === col.dataset.drum); if (!d) return; const i = Math.max(0, d.vals.indexOf(env.get(d.k)));
      col.setAttribute('aria-activedescendant', 'gld-' + d.k + '-' + i); col.querySelectorAll('.r').forEach((r, j) => r.setAttribute('aria-selected', String(j === i)));
      if (col._pos !== i && !col._drag) { col._pos = i; place(col, i, true); } });
    const commit = (col, j) => { const d = drums().find(x => x.k === col.dataset.drum); if (!d) return; const cur = Math.max(0, d.vals.indexOf(env.get(d.k)));
      j = Math.max(0, Math.min(d.vals.length - 1, j));
      const back = why => { if (why) env.toast(why); col._pos = cur; place(col, cur, true); };
      if (lock.has(d.k)) return back(o.lockWhy && o.lockWhy[d.k] || 'FIXED ONCE THE ROOM EXISTS');
      if (env.locked()) return back('THE FORMAT IS FIXED ONCE THE CONTEST STARTS');
      if (j === cur) return back('');
      const v = d.vals[j]; if (env.set(d.k, v) === false) return back('');
      if (sig() !== built || (d.k === 'turn' && box.querySelector('.gl-drum').classList.contains('kid') !== (v === 'canvas'))) { const f = box.querySelector('.gl-drum-col[data-drum="' + d.k + '"]') === document.activeElement; paint(); if (f) { const c2 = box.querySelector('[data-drum="' + d.k + '"]'); if (c2) c2.focus(); } }
      else { sync(); const rw = box.querySelector('.gl-runwrap'); if (rw) rw.innerHTML = runHTML(); }
      env.after && env.after(); o.changed && o.changed(d.k, v); };
    const go = (col, j) => { const d = drums().find(x => x.k === col.dataset.drum); if (!d) return; j = Math.max(0, Math.min(d.vals.length - 1, j)); col._pos = j; place(col, j, true); commit(col, j); };
    function bind(col){ const d = () => drums().find(x => x.k === col.dataset.drum), n = () => (d() || { vals: [] }).vals.length;
      let wAcc = 0, wT = 0;
      col.addEventListener('wheel', e => { e.preventDefault(); if (col._drag) return; const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        /* a mouse notch (a big delta) is one value; a trackpad's small deltas add up, one value per 38 px */
        let steps; if (Math.abs(dy) >= 50) { steps = Math.sign(dy); wAcc = 0; } else { wAcc += dy; steps = Math.trunc(wAcc / 38); wAcc -= steps * 38; } if (steps) { const to = Math.max(0, Math.min(n() - 1, Math.round(col._pos) + steps)); if (to !== col._pos) { col._pos = to; place(col, to, true); } }
        clearTimeout(wT); wT = setTimeout(() => { wAcc = 0; commit(col, Math.round(col._pos)); }, 180); }, { passive: false });
      col.addEventListener('keydown', e => { const k = e.key, i = Math.round(col._pos); let to = null; if (k === 'ArrowDown' || k === 'ArrowRight') to = i + 1; else if (k === 'ArrowUp' || k === 'ArrowLeft') to = i - 1; else if (k === 'Home') to = 0; else if (k === 'End') to = n() - 1; else if (k === 'PageDown') to = i + 3; else if (k === 'PageUp') to = i - 3; if (to === null) return; e.preventDefault(); go(col, to); });
      col.addEventListener('pointerdown', e => { if (e.button > 0) return; const p0 = col._pos; col._drag = { y0: e.clientY, p0, moved: false, pts: [[performance.now(), e.clientY]], id: e.pointerId }; try { col.setPointerCapture(e.pointerId); } catch (_) {} col.classList.add('dragging'); });
      col.addEventListener('pointermove', e => { const g = col._drag; if (!g) return; const dy = e.clientY - g.y0; if (Math.abs(dy) > 4) g.moved = true; if (!g.moved) return;
        let pos = g.p0 - dy / RH; const max = n() - 1; if (pos < 0) pos = pos * .35; else if (pos > max) pos = max + (pos - max) * .35; col._pos = pos; place(col, pos, false);
        g.pts.push([performance.now(), e.clientY]); if (g.pts.length > 6) g.pts.shift(); });
      const end = e => { const g = col._drag; if (!g) return; col._drag = null; col.classList.remove('dragging');
        if (!g.moved) { const hit = document.elementFromPoint(e.clientX, e.clientY), r = hit && hit.closest('[data-i]'); if (r && col.contains(r)) go(col, +r.dataset.i); else place(col, Math.round(col._pos), true); return; }
        const a = g.pts[0], b = g.pts[g.pts.length - 1], v = (b[1] - a[1]) / Math.max(16, b[0] - a[0]); /* px per ms */
        go(col, Math.round(col._pos - (v * 140) / RH)); };
      col.addEventListener('pointerup', end); col.addEventListener('pointercancel', end); }
    paint(); return { paint, sync }; }
  return { render, go, gate, evals, reset, state: S, get step(){ return S.step; }, get asked(){ return S.asked; }, mountDrums, previewHTML: () => preview().split('<div class="gl-ctl">')[0], timelineHTML: () => timeline() };""", 'GL: mountDrums, previewHTML, timelineHTML')
sub("  return { qr, open, close, paint, render, seats, show, thumb, bundle, zip, evals, ART, OPT };",
    """  /* R280 · a pass for someone not seated yet: the invitee's own boarding pass (and wallet pass, email) as it will be sent, from the same artwork */
  function renderInvite(k, inv){ inv = inv || {}; const a = ART.find(x => x.k === k), sh = SH0 = show(), seed = inv.seed || 2, nm = String(inv.name || '').trim() || 'Your guest', serial = 'ED-' + sh.code + '-QF-' + pad(seed, 4);
    const p = { s: null, id: 'inv-' + (inv.token || seed), name: nm, first: nm.split(/\\s+/)[0], ini: nm.split(/\\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'IN', seed, seat: inv.seat || 'C-' + pad(seed), tier: 'qualifier', rank: seed, rec: '0–0', win: 0, avgR: 0, best: 0, net: 0, out: false, serial, claim: inv.link || (sh.link + '&serial=' + serial), handle: '@' + nm.toLowerCase().replace(/[^a-z]/g, '') };
    let out = ''; try { out = a.f(p, sh); } finally { SH0 = null; } return out; }
  return { qr, open, close, paint, render, renderInvite, seats, show, thumb, bundle, zip, evals, ART, OPT };""", 'KIT: renderInvite')

sub("  return { image, markup, usable, stats, evals, get fonts(){ return !!FONTS; }, _Z: Z };", """  /* R281 · any element rasterized at its own size (the on-air Paper terminal) */
  function markupBox(el, w, h){ loadFonts(); const uses = new Set(), c = cloneTree(el, uses); if (!c) return null; /* form controls carry the browser's own border and fill unless told otherwise: reset them first, the element's own computed style follows and wins */ c.querySelectorAll('button, input, select, textarea').forEach(b => b.setAttribute('style', '-webkit-appearance:none;appearance:none;border-style:none;background-color:transparent;' + (b.getAttribute('style') || ''))); const defs = [...uses].map(id => { const n = document.getElementById(id); return n ? new XMLSerializer().serializeToString(n) : ''; }).join(''), cs = getComputedStyle(el);
    const wrap = document.createElement('div'); wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml'); wrap.setAttribute('style', 'position:relative;width:' + w + 'px;height:' + h + 'px;overflow:hidden;margin:0;font-family:' + cs.fontFamily + ';color:' + cs.color + ';'); wrap.appendChild(c);
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + (defs ? '<defs>' + defs + '</defs>' : '') + '<foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' + (FONTS ? '<style xmlns="http://www.w3.org/1999/xhtml">' + FONTS.replace(/</g, '\\\\3c ') + '</style>' : '') + new XMLSerializer().serializeToString(wrap) + '</foreignObject></svg>'; }
  return { image, markup, markupBox, usable, stats, evals, get fonts(){ return !!FONTS; }, _Z: Z };""", 'SNAP: markupBox')
# ---- 7t · R209 in every format: the score's drawdown floor is 2%, and fewer than 3 fills ranks below every seat with 3 ----
sub("calmar = retPct / Math.max(ddPct, 1)", "calmar = retPct / Math.max(ddPct, 2) /* R209: floor 2% */", 'R209 floor')
sub("return { retPct, ddPct, calmar, ed, realized,", "return { elig: trades >= 3 /* R209: three fills to rank on the score */, retPct, ddPct, calmar, ed, realized,", 'R209 elig')
sub("return { seat: s, book: b, score: b.net, ror: b.ror, ed: b.ed, cal: b.cal, out: b.out }; }); rows.sort((a, b) => (a.out - b.out) || (b.ed - a.ed)", "return { seat: s, book: b, score: b.net, ror: b.ror, ed: b.ed, elig: !!b.elig, cal: b.cal, out: b.out }; }); rows.sort((a, b) => (a.out - b.out) || (b.elig - a.elig) || (b.ed - a.ed)", 'R209 standings')
sub("rs.sort((a, b) => (a.out - b.out) || (a.out ? (b.cutRound || 0) - (a.cutRound || 0) : 0) || ((b.ed || 0) - (a.ed || 0))", "rs.sort((a, b) => (a.out - b.out) || (a.out ? (b.cutRound || 0) - (a.cutRound || 0) : 0) || ((b.book && b.book.elig ? 1 : 0) - (a.book && a.book.elig ? 1 : 0)) || ((b.ed || 0) - (a.ed || 0))", 'R209 live board')
sub("rs.sort((a, b) => (a.out - b.out) || ((b.ed || 0) - (a.ed || 0)) || (b.score - a.score)); rs.forEach((r, i) => { r.rank = i + 1; }); return rs; }", "rs.sort((a, b) => (a.out - b.out) || ((b.book && b.book.elig ? 1 : 0) - (a.book && a.book.elig ? 1 : 0)) || ((b.ed || 0) - (a.ed || 0)) || (b.score - a.score)); rs.forEach((r, i) => { r.rank = i + 1; }); return rs; }", 'R209 AP rows')
sub("return { seat, d: b1.equity - bookAt(seat, r.from).equity, dd: b1.maxDD, ed: b1.ed || 0, bust: !!b1.out }; }).sort((a, b) => (a.bust - b.bust) || (b.ed - a.ed)", "return { seat, d: b1.equity - bookAt(seat, r.from).equity, dd: b1.maxDD, ed: b1.ed || 0, elig: !!b1.elig, bust: !!b1.out }; }).sort((a, b) => (a.bust - b.bust) || (b.elig - a.elig) || (b.ed - a.ed)", 'R209 the cut')
subn("live[i - 1].ed >= r.ed - 1e-9", "(live[i - 1].book && live[i - 1].book.elig && !(r.book && r.book.elig) || live[i - 1].ed >= r.ed - 1e-9)", 'R209 rank evals', 2)
sub("Math.max(r.book.ddPct, 1)", "Math.max(r.book.ddPct, 2)", 'R209 eval floor')
sub("over max drawdown % (floor 1%)", "over max drawdown % (floor 2%; fewer than 3 fills ranks below every seat with 3, R209)", 'R209 eval text')
sub("Calmar = return % ÷ max drawdown % (floor 1%)", "Calmar = return % ÷ max drawdown % (floor 2%)", 'R209 comment')
sub("{ const pre = sc.segs[0], rp = replay(C, 20, 250, pre.from, r1.from + 5000),", "{ const C5 = C.preshowMin ? Object.assign({}, C, { preshowMin: Math.max(5, C.preshowMin) }) : C, sc5 = contestSchedule(C5), r15 = sc5.segs.find(s => s.kind === 'round') || r1, pre = sc5.segs[0], rp = replay(C5, 20, 250, pre.from, r15.from + 5000), /* R87 is checked on a pre-show long enough to hold the ready cue at rehearsal pace (5 min at 20× is 15 s): the mechanics, not the open contest */", 'R87: a reference pre-show')
# ---- 7u · R289 · a pass tells the truth about this room: its round and its times (the founder's first-time check, 3 Oct evening) ----
sub("round: 'QUARTER-FINAL SEAT', code: 'QF' }, finalist:", "get round(){ return firstRound().n + ' SEAT'; }, get code(){ return firstRound().c; } }, finalist:", 'R289 tier round')
sub("  function show(){ const d = OPT.date", """  /* R289 · the first round of this field (8 → quarter-final, 4 → semi-final, 2 → the final), not always the quarter-final */
  function firstRound(){ let n = 'QUARTER-FINAL'; try { const sc = contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: M.t0 + 35 * 60000 }) : CONTEST), r = sc.segs.filter(s => s.kind === 'round')[0]; if (r && r.name) n = String(r.name).toUpperCase(); } catch (e) {}
    const c = ({ 'QUARTER-FINAL': 'QF', 'SEMI-FINAL': 'SF', 'FINAL': 'FN', 'ROUND OF 16': 'R16', 'ROUND OF 32': 'R32' })[n] || 'QF'; return { n: n === 'FINAL' ? 'THE FINAL' : n, c }; }
  /* R289 · before the bell a pass reads the room's own timing: Now (the doors open when the host goes live) or the time picked, in the host's clock */
  function roomTimes(){ if (CONTEST.startedAt !== null) return null; let r = null; try { r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; } catch (e) {} const pre = (CONTEST.preshowMin || 0) * 60000, hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
    if (r && r.timing && r.timing.mode === 'at' && r.timing.at) return { doors: hm(r.timing.at), bell: hm(r.timing.at + pre), day: r.timing.at };
    return { doors: 'NOW', bell: '+' + Math.round(pre / 60000) + ' MIN', day: null }; }
  function show(){ const d = OPT.date""", 'R289 firstRound, roomTimes')
sub("const d = OPT.date ? new Date(OPT.date + 'T12:00:00') : new Date((W && W.createdAt) || Date.now()), sc = contestSchedule(", "const d = OPT.date ? new Date(OPT.date + 'T12:00:00') : new Date((roomTimes() || {}).day || (W && W.createdAt) || Date.now()), sc = contestSchedule(", 'R289 pass date')
sub("      bell: clockOf(bell), doors: clockOf(bell - 35 * 60000), venue: OPT.venue,", "      bell: (roomTimes() || {}).bell || clockOf(bell), doors: (roomTimes() || {}).doors || clockOf(bell - 35 * 60000), venue: OPT.venue,", 'R289 pass times')
sub("seed = inv.seed || 2, nm = String(inv.name || '').trim() || 'Your guest', serial = 'ED-' + sh.code + '-QF-' + pad(seed, 4);", "seed = inv.seed || 2, nm = String(inv.name || '').trim() || 'Your guest', serial = 'ED-' + sh.code + '-' + firstRound().c + '-' + pad(seed, 4);", 'R289 invite serial')
# ---- 7v · R290 · open seats do not block Go live: the doors are where people join (found on the founder's first-time walk, 3 Oct evening) ----
sub("  gate: () => CONTEST.startedAt !== null ? { ok: true } : ROOMS.gate(),", "  gate: () => { if (CONTEST.startedAt !== null) return { ok: true }; const g = ROOMS.gate(); if (!g.ok && ROOM.entry !== 'paid' && / still to fill$/.test(g.why) && typeof DOORS7 !== 'undefined') return { ok: true, open: true, why: g.why + ' · they join while the doors are open; the bell starts with whoever is in' }; return g; },", 'R290 seats gate')
sub("rows.push({ ok: !eg || eg.ok, block: !!(eg && !eg.ok), tx: 'Seats · ' + seated + ' of ' + n + ' seated' + (eg ? (eg.ok ? '' : ' · ' + eg.why.toLowerCase()) : seated < n ? ' · the show can start with ' + seated : ''), step: 1, check: !eg && seated < n,", "rows.push({ ok: !eg || eg.ok, block: !!(eg && !eg.ok), tx: 'Seats · ' + seated + ' of ' + n + ' seated' + (eg ? (eg.ok ? (eg.open ? ' · ' + eg.why.toLowerCase() : '') : ' · ' + eg.why.toLowerCase()) : seated < n ? ' · the show can start with ' + seated : ''), step: 1, check: (!eg || eg.open) && seated < n,", 'R290 seats row')
# ---- 7w · R288 · the monitor grows back when a row above the bottom bar gets shorter (the bell bar after the bell) ----
sub("return [innerWidth, innerHeight, lay, lc ? lc.clientHeight : 0, lc ? lc.scrollHeight : 0, row ? row.clientWidth : 0, ss ? ss.offsetHeight : 0].join('|'); };", "return [innerWidth, innerHeight, lay, lc ? lc.clientHeight : 0, lc ? lc.scrollHeight : 0, row ? row.clientWidth : 0, ss ? ss.offsetHeight : 0, lc ? [...lc.children].filter(x => x !== row).map(x => x.offsetHeight).join(',') : ''].join('|'); };", 'R288 fit re-measures on any row height')
# ---- 7x · R294 · the last round counts down to the result, not to a break ----
sub("(cs.onBreak ? '' : ' · BREAK IN ' + fmtLeft(cs.left))).toUpperCase().replace(/^ · /, '');", "(cs.onBreak ? '' : (cs.round && cs.rounds && cs.round >= cs.rounds ? ' · RESULT IN ' : ' · BREAK IN ') + fmtLeft(cs.left))).toUpperCase().replace(/^ · /, '');", 'R294 timeline status (stage)')
sub("(cs.onBreak ? ' · NEXT IN ' + fmtLeft(cs.toNext) : ' · BREAK IN ' + fmtLeft(cs.left))", "(cs.onBreak ? ' · NEXT IN ' + fmtLeft(cs.toNext) : (cs.round && cs.rounds && cs.round >= cs.rounds ? ' · RESULT IN ' : ' · BREAK IN ') + fmtLeft(cs.left))", 'R294 timeline status (console)')
sub("ps.every(p => /^ED-[A-Z]{1,3}\\d{2}-(QF|FN|CH)-\\d{4}$/.test(p.serial)), ps.slice(0, 3)", "ps.every(p => /^ED-[A-Z]{1,3}\\d{2}-(R32|R16|QF|SF|FN|CH)-\\d{4}$/.test(p.serial)), ps.slice(0, 3)", 'R289 serial eval: first-round codes')
# ---- 7z · R298 · the seat check's account step says what the format really is: Paper is a paper balance; Reveal is shelved (R245) ----
sub('      : \'<h2>Your contest account</h2><p class="ob-lede">EarnDuel runs Reveal and Open Floor. Your seat trades a contest account funded for this show; prizes and leader payouts go to your EarnDuel wallet in USDC.</p>\' + row(s.id, \'EarnDuel ID\', s.id ? esc(me.id.edId) : \'sign in first\') + row(s.acct, \'Contest account\', s.acct ? \'$10,000 contest balance\' : \'not opened\') + \'<div class="ob-col"><button class="gl-btn next" data-ob="acct">\' + (s.acct ? \'READY · CONTINUE\' : \'OPEN MY CONTEST ACCOUNT\') + \'</button></div><p class="ob-note">\' + sim + \' The balance is simulated until the pooled-order engine ships.</p>\';', '      : fmt() === \'paper\' ? \'<h2>Your paper account</h2><p class="ob-lede">Paper is played with a paper balance. Your seat trades $10,000 of simulated money in this room, so nothing you do moves real funds. Prices come from the feed the host chose for the room.</p>\' + row(s.id, \'EarnDuel ID\', s.id ? esc(me.id.edId) : \'sign in first\') + row(s.acct, \'Paper account\', s.acct ? \'$10,000 paper balance\' : \'not opened\') + \'<div class="ob-col"><button class="gl-btn next" data-ob="acct">\' + (s.acct ? \'READY · CONTINUE\' : \'OPEN MY PAPER ACCOUNT\') + \'</button></div><p class="ob-note">\' + sim + \' Paper balances are simulated by design (R210): they never count as real money, on the ledger or in a track record.</p>\'\n      : \'<h2>Your contest account</h2><p class="ob-lede">EarnDuel runs Open Floor. Your seat trades a contest account funded for this show; prizes and leader payouts go to your EarnDuel wallet in USDC.</p>\' + row(s.id, \'EarnDuel ID\', s.id ? esc(me.id.edId) : \'sign in first\') + row(s.acct, \'Contest account\', s.acct ? \'$10,000 contest balance\' : \'not opened\') + \'<div class="ob-col"><button class="gl-btn next" data-ob="acct">\' + (s.acct ? \'READY · CONTINUE\' : \'OPEN MY CONTEST ACCOUNT\') + \'</button></div><p class="ob-note">\' + sim + \' The balance is simulated until the pooled-order engine ships.</p>\';', 'R298 account step')
sub("row(s.acct, vn ? esc(vn.name) + ' account' : 'Contest account', '')", "row(s.acct, vn ? esc(vn.name) + ' account' : fmt() === 'paper' ? 'Paper account' : 'Contest account', '')", 'R298 ready summary')
# ---- 7aa · R299 · the boarding pass tells the truth about an invite-only room: INV → the first round, the room's name and where it is (founder approved 5 Oct, Figma 269:9101) ----
sub("const OPT = { venue: 'The Arena', city: 'Lagos', date: null };", "const OPT = { venue: '', city: '', date: null }; /* R299: no sample venue; empty is an online room */", 'R299 no sample city')
sub("  function show(){ const d = OPT.date", """  /* R299 · where the room is: the venue and city the host typed, or Online. Never a sample city */
  function kWhere(){ const v = String(OPT.venue || '').trim(), c = String(OPT.city || '').trim(); return c ? (v ? v + ' · ' + c : c) : v || 'Online'; }
  const kClip = (s, n) => (s = String(s)).length > n ? s.slice(0, n - 1) + '…' : s;
  function show(){ const d = OPT.date""", 'R299 where')
sub("city: OPT.city, rounds,", "city: OPT.city, where: kWhere(), online: !String(OPT.venue || '').trim() && !String(OPT.city || '').trim(), rounds,", 'R299 show where')
sub("pill: 'QUALIFIER INVITE', admit: 'QUALIFIER',", "pill: 'SEAT RESERVED', admit: 'INVITED',", 'R299 invited tier copy')
sub("tx(114, 188, 'QLF', 'DISPLAY', 150, T.paper) + tx(122, 358, 'Qualifiers · online', 'LABEL', 16, T.i300)", "tx(114, 188, 'INV', 'DISPLAY', 150, T.paper) + tx(122, 358, kClip('Invited · ' + sh.where, 34), 'LABEL', 16, T.i300)", 'R299 pass from')
sub("tx(674, 188, 'ARN', 'DISPLAY', 150, c) + tx(682, 358, sh.venue + ' · ' + sh.city, 'LABEL', 16, T.i300)", "tx(674, 188, t.code, 'DISPLAY', 150, c) + tx(682, 358, kClip(sh.name + ' · ' + sh.where, 44), 'LABEL', 16, T.i300)", 'R299 pass to')
sub("tx(20, 112, 'QLF', 'DISPLAY', 56, T.paper)", "tx(20, 112, 'INV', 'DISPLAY', 56, T.paper)", 'R299 wallet from')
sub("tx(244, 112, 'ARN', 'DISPLAY', 56, c)", "tx(244, 112, TIER[p.tier].code, 'DISPLAY', 56, c)", 'R299 wallet to')
sub("['Floor', 208, 332, 'PLAYER FLOOR', T.paper]", "['Floor', 208, 332, sh.online ? 'ONLINE' : 'PLAYER FLOOR', T.paper]", 'R299 wallet floor')
sub("const body = 'You cleared the qualifiers as the #' + p.seed + ' seed. Your seat at the ' + sh.name + ' in ' + sh.city + ' is reserved — confirm it within 72 hours or it goes to the next trader in line.';",
    "const body = p.tier === 'qualifier' ? 'You’re invited to the ' + sh.name + (sh.online ? ', online' : ' at ' + sh.where) + '. Seat ' + p.seat + ' is reserved for you; your link is yours alone, so keep it to yourself.' : 'Your seat at the ' + sh.name + (sh.online ? '' : ' at ' + sh.where) + ' is confirmed: ' + TIER[p.tier].round.toLowerCase() + '.'; /* R299: no qualifier story, no invented deadline */", 'R299 email body')
sub("['WHERE', sh.venue + ', ' + sh.city + ' — full address in your wallet pass']", "['WHERE', sh.online ? 'Online · your seat opens from the link in this email' : sh.where + ' — full address in your wallet pass']", 'R299 email where')
sub("['BRING', 'Photo ID · this pass (phone or print) · your own headphones']", "['BRING', sh.online ? 'A computer with a camera and mic · your own headphones' : 'Photo ID · this pass (phone or print) · your own headphones']", 'R299 email bring')
sub("'You’re getting this because you entered the EarnDuel qualifiers.'", "'You’re getting this because the host of ' + kClip(sh.name, 40) + ' invited you.'", 'R299 email footer')
sub("'Claim your seat — takes 30 seconds.', 'Get your wallet pass and check-in QR.', 'Show up, scan in, take your corner. The bell rings at ' + sh.bell + '.'",
    "...(sh.online ? ['Open your link and take the seat check: camera, mic, rules.', 'Keep the tab open; the doors open when the host goes live.', 'Trade from your seat. The bell rings ' + (/^\\+/.test(sh.bell) ? sh.bell.slice(1).toLowerCase() + ' after the doors open' : 'at ' + sh.bell) + '.'] : ['Claim your seat — takes 30 seconds.', 'Get your wallet pass and check-in QR.', 'Show up, scan in, take your corner. The bell rings ' + (/^\\+/.test(sh.bell) ? sh.bell.slice(1).toLowerCase() + ' after the doors open' : 'at ' + sh.bell) + '.'])", 'R299 email steps')
sub("wrap('Qualified as the #' + p.seed + ' seed. Seat ' + p.seat + ' at the ' + sh.name + ', ' + sh.city + '.', 46)", "wrap('Invited to the ' + sh.name + '. Seat ' + p.seat + ' · ' + sh.where + '.', 46)", 'R299 post')
sub("p.handle + ' · ' + sh0().city", "p.handle + ' · ' + sh0().where", 'R299 battle card')
sub("'Seat ' + p.seat + ' · ' + sh.name + ' · ' + sh.city", "'Seat ' + p.seat + ' · ' + sh.name + ' · ' + sh.where", 'R299 story')
sub("sh.dateLong + ' · ' + sh.venue + ', ' + sh.city", "sh.dateLong + ' · ' + sh.where", 'R299 credential')
sub("p.serial + ' · show at the door'", "p.serial + (sh.online ? '' : ' · show at the door')", 'R299 wallet footer')
sub("OPT.venue = e.target.value || 'The Arena'; else if (k === 'city') OPT.city = e.target.value || 'Lagos';", "OPT.venue = e.target.value; else if (k === 'city') OPT.city = e.target.value; /* R299: empty stays empty (online) */", 'R299 kit inputs')
sub('<input data-k="venue" value="', '<input data-k="venue" placeholder="Online" value="', 'R299 venue placeholder')
sub('<input data-k="city" value="', '<input data-k="city" placeholder="Online" value="', 'R299 city placeholder')
sub("Spot UV on the mark and the QLF -> ARN codes.", "Spot UV on the mark and the route codes.", 'R299 print notes')
sub("<span><u>FROM</u><b>QLF</b></span><s></s><span><u>TO</u><b class=\"to\">ARN</b></span>", "<span><u>FROM</u><b>INV</b></span><s></s><span><u>TO</u><b class=\"to\">SEAT</b></span>", 'R299 fallback pass art')
sub("add('The mark in the kit is the approved master',", """{ const o0 = { venue: OPT.venue, city: OPT.city }; OPT.venue = ''; OPT.city = ''; const iv = renderInvite('pass', { name: 'Eval Guest' }) + renderInvite('email', { name: 'Eval Guest' }) + renderInvite('wallet', { name: 'Eval Guest' }), fr = firstRound().c;
        add('R299 · an invite-only room’s pass reads INV → its first round and Online: no qualifiers, no sample city', />INV</.test(iv) && iv.indexOf('>' + fr + '<') >= 0 && /Online/i.test(iv) && !/QLF|ARN<|Qualif|Lagos|The Arena/i.test(iv), 'INV → ' + fr + ' · ' + show().where);
        OPT.venue = 'The Hub'; OPT.city = 'Abuja'; const iv2 = renderInvite('pass', { name: 'Eval Guest' }); add('R299 · a venue the host typed is the one printed', /The Hub · Abuja/i.test(iv2), show().where); OPT.venue = o0.venue; OPT.city = o0.city; }
      add('The mark in the kit is the approved master',""", 'R299 kit evals')
# ---- 7y · R295 · the program is never mirrored: the take and the watch page show the room as it is (4 Oct, founder) ----
sub("cx.save(); cx.translate(x + cw, y); cx.scale(-1, 1); cx.drawImage(vid, 0, 0, cw, ch); cx.restore();", "cx.drawImage(vid, x, y, cw, ch); /* R295 */", 'R295 pip')
subn("cx.save(); cx.translate((bx + bw) * k, by * k); cx.scale(-1, 1); cx.drawImage(vid, 0, 0, bw * k, bh * k); cx.restore();", "cx.drawImage(vid, bx * k, by * k, bw * k, bh * k); /* R295 */", 'R295 box', 1)  # V6 has two; 7c (split_comp.js) already swapped out the BX2 one
subn("cx.save(); cx.translate(W, 0); cx.scale(-1, 1); cx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh); cx.restore();", "cx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh); /* R295 */", 'R295 full frame', 3)
sub("cx.save(); if (seat.human) { cx.translate(W, 0); cx.scale(-1, 1); } cx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);", "cx.save(); /* R295 */ cx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);", 'R295 seat camera')
sub(" #hotzone #program video.progvid.cam.mirror{transform:scaleX(-1)}", " /* R295: the program monitor is never mirrored */", 'R295 monitor css')
sub("v.classList.toggle('mirror', !!seat.human);", "v.classList.remove('mirror'); /* R295 */", 'R295 monitor class')
# R403 (teammate line) · the stage shows tonight's venue (R122) but is no longer a third place to change it: the contest
# settings (step 1 · Edit settings) are the one place; the showcase keeps its look, its keys are shown, not pressed
sub("""'" aria-pressed="' + (v.id === cur.id) + '"' + (lock ? ' disabled' : '') + ' style="--vc:'""", """'" aria-pressed="' + (v.id === cur.id) + '" disabled style="--vc:'""", 'R403 stage venue keys shown, not pressed')
sub("""'<button role="listitem" class="open" data-vcv="+" title="Bring your own venue">""", """'<button role="listitem" class="open" data-vcv="+" disabled title="Bring your own venue">""", 'R403 stage your-venue key')
sub("""(viewer ? ' · PICKED BY THE HOST' : lock ? ' · LOCKED FOR THIS CONTEST' : ' · PICK BEFORE THE BELL')""", """(viewer ? ' · PICKED BY THE HOST' : lock ? ' · LOCKED FOR THIS CONTEST' : ' · CHANGE IT IN THE CONTEST SETTINGS')""", 'R403 stage venue footer')
# R404 (teammate line) · Go live means go live: when the host pressed Go live (step 3) and the seat check was what stood in the way,
# finishing it goes on air through the same on-air switch (its gate still stops a blocked show and says why), instead of
# opening the old setup sheet's pre-flight with a second "Hold to go live"
sub("""if (typeof GL !== 'undefined' && GL && document.getElementById('liveBody') && (typeof UI === 'undefined' || !UI.live)) { GL.go(4); } } catch (e) {} return; }""",
    """if (typeof GL !== 'undefined' && GL && document.getElementById('liveBody') && (typeof UI === 'undefined' || !UI.live)) { if (typeof ROOM7 !== 'undefined' && ROOM7.wantsLive && ROOM7.wantsLive()) { ROOM7.wantsLive(false); window.__V3.AIR.on(); } else GL.go(4); } } catch (e) {} return; }""", 'R404 seat check → on air')
# Sweep batch 1 (teammate line, 6 Oct) · the Director's profile names the format that is running (Paper printed as REVEAL)
sub("""p.play === 'floor' ? 'OPEN FLOOR' : 'REVEAL'""", """p.play === 'floor' ? 'OPEN FLOOR' : p.play === 'paper' ? 'PAPER' : 'REVEAL'""", 'sweep: director profile names Paper')
# Sweep (6 Oct, teammate line) · S19: no runtime CDN for code. The QR library came from cdnjs with an async tag; when cdnjs
# was unreachable the page's load event waited on it (every test that waits for load timed out). It is vendored
# (work/paper/vendor, MIT, the same 1.4.4) and inlined, as the file is meant to be self-contained.
sub('<script async src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>',
    '<script id="qrcode-1.4.4">\n' + rd(os.path.join(P, 'vendor', 'qrcode-generator-1.4.4.js')).replace('</script>', '<\\/script>') + '\n</script>', 'S19 QR library inlined')
# R409 (teammate line) · the clock cannot be scrubbed while the show is on air: the run-of-show slider and "restart" were V6's replay
# controls; touching the slider rewound the tape (the stage went back to the pre-show) and paused everything. On air they do nothing.
sub("$('scrub').addEventListener('input', e => { UI.playing = false; UI.t = M.t0 + (+e.target.value) * 1000;",
    "$('scrub').addEventListener('input', e => { if (UI.live && CONTEST.endedAt === null) { e.target.value = Math.round((UI.t - M.t0) / 1000); toast('THE SHOW IS ON AIR · THE CLOCK CANNOT BE MOVED'); return; } UI.playing = false; UI.t = M.t0 + (+e.target.value) * 1000;", 'R409 no scrubbing on air')
sub("$('tStart').addEventListener('click', () => { UI.playing = false; UI.t = M.t0; ENGINE.reset();",
    "$('tStart').addEventListener('click', () => { if (UI.live && CONTEST.endedAt === null) { toast('THE SHOW IS ON AIR · IT CANNOT BE RESTARTED'); return; } UI.playing = false; UI.t = M.t0; ENGINE.reset();", 'R409 no restart on air')
# R409 · the picture the take is made of is also sent to the seats over LiveKit (HOSTLK7.program), so a guest watches the show
sub("try { if (typeof WHIP7 !== 'undefined' && WHIP7.ready()) WHIP7.start(tracks.map(t => t.clone())); } catch (e) {}",
    "try { if (typeof WHIP7 !== 'undefined' && WHIP7.ready()) WHIP7.start(tracks.map(t => t.clone())); } catch (e) {} try { if (typeof HOSTLK7 !== 'undefined') HOSTLK7.program(tracks.map(t => t.clone())); } catch (e) {}", 'R409 program to the seats')
sub("function recStop(){ if (!REC.on) return; try { if (typeof WHIP7 !== 'undefined') WHIP7.stop(); } catch (e) {}",
    "function recStop(){ if (!REC.on) return; try { if (typeof HOSTLK7 !== 'undefined') HOSTLK7.program(null); } catch (e) {} try { if (typeof WHIP7 !== 'undefined') WHIP7.stop(); } catch (e) {}", 'R409 program stops')
sub("const seekTo = x => { const W = ruler.clientWidth || 300,", "const seekTo = x => { if (UI.live && CONTEST.endedAt === null) { if (!seekTo._told || Date.now() - seekTo._told > 4000) { seekTo._told = Date.now(); toast('THE SHOW IS ON AIR · THE RUN OF SHOW CANNOT BE SCRUBBED'); } return; } const W = ruler.clientWidth || 300,", 'R409 the run-of-show ruler cannot seek on air')
# R412 (teammate line) · one notification component: V6's toast() goes to TOAST7 (above every page and sheet), with an optional tone
sub("function toast(m){ const el = $('toast'); el.textContent = m; el.classList.add('on');", "function toast(m, tone){ if (typeof TOAST7 !== 'undefined') { TOAST7.show(m, tone); return; } const el = $('toast'); el.textContent = m; el.classList.add('on');", 'R412 toast to TOAST7')
sub("const LOOPS = /edCrawl|edPulse|pulse|crawl|spin|blink/i,", "const LOOPS = /edCrawl|edPulse|pulse|crawl|spin|blink|^edt/i /* R412: a notification is not a stage animation */,", 'R412 toasts are not hero animations')
# R407 (teammate line) · the host chooses at New contest: play (seat C-01, one of the field) or host only (no seat; every
# seat is an invitee). A host-only console builds its field without the host, as a producer-link console always has (W).
sub("(W ? [] : [YOU])", "(W || (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating()) ? [] : [YOU])", 'R407 field without a host-only host')
sub("""seats: () => { const ids = [...LIVEST.invited], out = [{ k: 0, id: ME.id, name: 'You', av: 'YU', taken: true, host: true }]; for (let k = 1; k < CONTEST.size; k++) { const s = ids[k - 1] ? ALL.find(x => x.id === ids[k - 1]) : null;""",
    """seats: () => { const ids = [...LIVEST.invited], sp = (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating()), out = sp ? [] : [{ k: 0, id: ME.id, name: 'You', av: 'YU', taken: true, host: true }]; for (let k = sp ? 0 : 1; k < CONTEST.size; k++) { const s = ids[k - (sp ? 0 : 1)] ? ALL.find(x => x.id === ids[k - (sp ? 0 : 1)]) : null;""", 'R407 setup seats without a host-only host')
subn("while (LIVEST.invited.size > v - 1)", "while (LIVEST.invited.size > v - ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating()) ? 0 : 1))", 'R407 invite cap', 2)
sub("if (LIVEST.invited.size >= CONTEST.size - 1) { toast('The table is full'); return false; }", "if (LIVEST.invited.size >= CONTEST.size - ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating()) ? 0 : 1)) { toast('The table is full'); return false; }", 'R407 pass next cap')
subn("const seated = 1 + LIVEST.invited.size;", "const seated = ((typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating()) ? 0 : 1) + LIVEST.invited.size; /* R407: a host-only host is not one of the field */", 'R407 go-live field size', 2)
sub("!CS.get('c-local') && FIELD()[0] === YOU &&", "!CS.get('c-local') && (FIELD()[0] === YOU || (typeof HOSTPLAY !== 'undefined' && HOSTPLAY.spectating())) &&", 'R407 local world check allows a host-only host')
# R401 (teammate line) · the start screen puts the bottom bar away until a room exists; the V5 check allows exactly that
sub("""[document.body.dataset.layout], r && r.height > 40 && r.top >= 0 && r.bottom <= innerHeight + 1, r ? 'top '""",
    """[document.body.dataset.layout] + (document.body.classList.contains('v7-fresh') ? ' (R401: on the start screen it waits for a room)' : ''), document.body.classList.contains('v7-fresh') ? !(r && r.height > 0) : r && r.height > 40 && r.top >= 0 && r.bottom <= innerHeight + 1, document.body.classList.contains('v7-fresh') ? 'start screen: the bar is put away until a room exists' : r ? 'top '""", 'R401 bottom bar eval')
css = rd(os.path.join(D, 'ed-stagegrid.css')) + '\n' + rd(os.path.join(D, 'ed-session7.css')) + '\n' + rd(os.path.join(D, 'ed-room7.css')) + '\n' + rd(os.path.join(D, 'ed-home7.css')) + '\n' + rd(os.path.join(D, 'ed-route7.css')) + '\n' + rd(os.path.join(D, 'ed-toast7.css')) + '\n' + rd(os.path.join(D, 'ed-paper.css')) + '\n' + rd(os.path.join(D, 'ed-paper-v7.css')) + '\n' + rd(os.path.join(D, 'ed-split.css')) + '\n' + rd(os.path.join(D, 'ed-doors.css')) + '\n' + rd(os.path.join(D, 'ed-invites.css')) + '\n' + rd(os.path.join(D, 'ed-ledger.css')) + '\n' + rd(os.path.join(D, 'ed-watch.css')) + '\n' + rd(os.path.join(D, 'ed-hostplay.css')) + '\n' + rd(os.path.join(D, 'ed-minimal.css')) + '\n' + rd(os.path.join(D, 'ed-phone.css')) + '\n' + rd(os.path.join(D, 'ed-rail.css')) + '\n' + rd(os.path.join(D, 'ed-passhold.css'))
i = h.index('</head>'); h = h[:i] + '<style id="paper-v7">\n' + css + '\n</style>\n<script id="vkeep-v7">\n' + rd(os.path.join(D, 'ed-vkeep.js')) + '\n</script>\n' + ''.join('<script>\n' + rd(x).replace('</script>', '<\\/script>') + '\n</script>\n' for x in [os.path.join(D, '..', 'npm', 'package', 'build', 'mp4-muxer.js'), os.path.join(D, '..', 'npm', 'wm', 'package', 'build', 'webm-muxer.js'), os.path.join(D, 'ed-rec7.js')]) + h[i:]
js = lambda f: '<script>\n' + rd(f).replace('</script>', '<\\/script>') + '\n</script>\n'
mods = js(os.path.join(P, 'package/dist/lightweight-charts.standalone.production.js')) + ''.join(js(os.path.join(D, f)) for f in ['ed-paper-core.js', 'ed-paper-feed.js', 'ed-paper.js', 'ed-paper-v7.js', 'ed-split.js', 'ed-stagesplit.js', 'ed-doors.js', 'ed-invites.js', 'ed-ledger.js', 'ed-setup.js', 'ed-watch.js', 'ed-hostplay.js', 'ed-newc.js', 'ed-room7.js', 'ed-roomnet.js', 'ed-home7.js', 'ed-pace7.js', 'ed-phone.js', 'ed-rail.js', 'ed-lufs7.js', 'ed-sound7.js', 'ed-airterm.js', 'ed-stagegrid.js', 'ed-session7.js', 'ed-route7.js', 'ed-toast7.js', 'ed-lk7.js', 'ed-hostlk.js', 'ed-passhold.js'] + ([] if '--release' in sys.argv else ['ed-testseat.js']))  # ed-testseat.js is TEST ONLY: build with --release to leave it out
j = h.rindex('</body>'); h = h[:j] + mods + h[j:]
if '--release' in sys.argv:
    assert h.count('var TESTSEAT_TAB = /^#testseat=/.test(location.hash);') == 1
    h = h.replace('var TESTSEAT_TAB = /^#testseat=/.test(location.hash);', '/* R229 · release build: no test seat */')
    # R241 · the shipped file never names the test seat (CI greps for it): its inert guards become false, its CSS goes
    h = h.replace("(typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)", 'false').replace("typeof TESTSEAT !== 'undefined'", 'false')
    h = re.sub(r'#v7TestSeat[^{}]*\{[^{}]*\}', '', h)
    for x, y in [("if (false) TESTSEAT.evals().forEach(x => R.push(x));", ''), ("if (false) { const tf = TESTSEAT.feeds(sd.id); if (tf) return tf; }", ''),
                 ("false && Object.keys(TESTSEAT._S.seats || {}).some(id => TESTSEAT.connected(id))", 'false'), ('My seat (#v7Dock) and the test seat (#v7TestSeat)', 'My seat (#v7Dock)'), ("ts = document.getElementById('v7TestSeat');", 'ts = null;')]:
        h = h.replace(x, y)
    left = re.findall(r'.{0,60}(?:TESTSEAT|v7TestSeat|ed-testseat|#testseat).{0,40}', h)
    assert not left, 'release build still names the test seat: %r' % left[:3]

out = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v7' + ('-release' if '--release' in sys.argv else '') + '.html')  # a release build never overwrites the test build
open(out, 'w').write(h)
print('wrote %s · %d bytes' % (out, len(h)))
