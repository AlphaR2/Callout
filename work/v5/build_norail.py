"""Assemble EarnDuel V7 = V6 + Paper as a fourth format (R208, R210, R211).
V7 never edits a V6 source file. It builds V6 first, then takes V6's output and makes nine exact, counted
replacements (each must match once, or the build stops), and appends the Paper modules:
  ed-paper-core.js  · the engine: handoffs (MarketData, Oracle, Execution, Account), the stamp and guard, fills, risk
  ed-paper-feed.js  · Phoenix (WebSocket, the SDK's own message shapes), Jupiter Price v3, synthetic and tape sources
  ed-paper.js       · the host, the tab link, the terminal and the board
  ed-paper-v7.js    · the desk, the feed inspector and the glue into V6 (through window.__V7 only)
  Lightweight Charts 4.2.3 (Apache-2.0, attribution shown on every chart)
If V7 misbehaves, V6 is still built and shipped as it was: perch-producer-v6.html is the fallback."""
import os, subprocess, sys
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
sub("OF 7 · THE SAME FOR REVEAL, OPEN FLOOR AND VENUES</i>", "OF 7 · THE SAME FOR REVEAL, OPEN FLOOR, VENUES AND PAPER</i>", 'seat check foot')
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

# 8 · the name
sub("<title>EarnDuel · V6</title>", "<title>EarnDuel · V7</title>", 'title')

# 9 · the Paper modules: styles in the head, scripts at the end of the body (after V6 has booted)
css = rd(os.path.join(D, 'ed-paper.css')) + '\n' + rd(os.path.join(D, 'ed-paper-v7.css')) + '\n' + rd(os.path.join(D, 'ed-split.css')) + '\n' + rd(os.path.join(D, 'ed-doors.css')) + '\n' + rd(os.path.join(D, 'ed-invites.css')) + '\n' + rd(os.path.join(D, 'ed-ledger.css')) + '\n' + rd(os.path.join(D, 'ed-watch.css')) + '\n' + rd(os.path.join(D, 'ed-hostplay.css')) + '\n' + rd(os.path.join(D, 'ed-minimal.css')) + '\n' + rd(os.path.join(D, 'ed-phone.css')) + '\n' + rd(os.path.join(D, 'ed-rail.css'))
i = h.index('</head>'); h = h[:i] + '<style id="paper-v7">\n' + css + '\n</style>\n<script id="vkeep-v7">\n' + rd(os.path.join(D, 'ed-vkeep.js')) + '\n</script>\n' + ''.join('<script>\n' + rd(x).replace('</script>', '<\\/script>') + '\n</script>\n' for x in [os.path.join(D, '..', 'npm', 'package', 'build', 'mp4-muxer.js'), os.path.join(D, '..', 'npm', 'wm', 'package', 'build', 'webm-muxer.js'), os.path.join(D, 'ed-rec7.js')]) + h[i:]
js = lambda f: '<script>\n' + rd(f).replace('</script>', '<\\/script>') + '\n</script>\n'
mods = js(os.path.join(P, 'package/dist/lightweight-charts.standalone.production.js')) + ''.join(js(os.path.join(D, f)) for f in ['ed-paper-core.js', 'ed-paper-feed.js', 'ed-paper.js', 'ed-paper-v7.js', 'ed-split.js', 'ed-stagesplit.js', 'ed-doors.js', 'ed-invites.js', 'ed-ledger.js', 'ed-setup.js', 'ed-watch.js', 'ed-hostplay.js', 'ed-newc.js', 'ed-phone.js'] + ([] if '--release' in sys.argv else ['ed-testseat.js']))  # ed-testseat.js is TEST ONLY: build with --release to leave it out
j = h.rindex('</body>'); h = h[:j] + mods + h[j:]
if '--release' in sys.argv:
    assert h.count('var TESTSEAT_TAB = /^#testseat=/.test(location.hash);') == 1
    h = h.replace('var TESTSEAT_TAB = /^#testseat=/.test(location.hash);', 'var TESTSEAT_TAB = false; /* R229 · release build: no test seat */')

out = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v7.html')
open(out, 'w').write(h)
print('wrote %s · %d bytes' % (out, len(h)))
