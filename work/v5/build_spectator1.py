"""Assemble PERCH Spectator: the viewer's app, derived from the Producer V5 build (R166).
The Spectator is the end product, what viewers are shown, so it must never drift from what the Producer airs. It used to be
a hand-kept copy of an early Producer V5 build script and fell behind: the overlay rasteriser (SNAP), Open Floor's
screen program (FLOORSCREEN), the recorder fixes and later patches never reached it. Now, like Producer V6, it is the
Producer V5 build transformed: every module and patch the Producer gets, the Spectator gets on its next build. Added on
top: the viewer role and link, the Spectator screens (ed-spectator.js), the watch copy-trade (ed-watch.js), and a
viewer-only eval set."""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(D, 'build_producer5.py')).read()
def sub(a, b, label):
    global src
    n = src.count(a)
    if n != 1: raise SystemExit('SPECTATOR BUILD %s matched %d times' % (label, n))
    src = src.replace(a, b)

sub("'<title>PERCH Producer V5</title>", "'<title>PERCH Spectator</title>", 'title')
sub("rd('ed-wave.css') + '\\n' + '</style>\\n</head>\\n'", "rd('ed-wave.css') + '\\n' + rd('ed-spectator.css') + '\\n' + rd('ed-watch.css') + '\\n' + '</style>\\n</head>\\n'", 'css')
sub("rd('ed-clips.js') + '\\n' + rd('ed-canvas.js') + '\\n')", "rd('ed-clips.js') + '\\n' + rd('ed-spectator.js') + '\\n' + rd('ed-watch.js') + '\\n' + rd('ed-canvas.js') + '\\n')", 'modules')
sub("try { AUTO.start(); } catch (e) { console.error('auto-producer', e); }\\n", "try { AUTO.start(); } catch (e) { console.error('auto-producer', e); }\\ntry { SPEC.build(); } catch (e) { console.error('spectator', e); }\\ntry { WATCH.init(); } catch (e) { console.error('watch', e); }\\n", 'tail')
# the viewer's checks: the Spectator screens and the program they carry (the producer console's own checks describe a frame viewers never see)
i = src.index('    "{ const baseEvals = runEvals; runEvals = function(){'); j = src.index('\\n\\n})();" + body[k', i)
src = src[:i] + '''    "{ runEvals = function(){ const R = []; try { SPEC.evals().forEach(x => R.push(x)); CANVAS.evals().forEach(x => R.push(x)); ovStageEvals().forEach(x => R.push(x)); edNewShowEvals().forEach(x => R.push(x)); TIME.evals().forEach(x => R.push(x)); WAVE.evals().forEach(x => R.push(x)); WATCH.evals().forEach(x => R.push(x)); AUTO.evals().forEach(x => R.push(x)); BX2.evals().forEach(x => R.push(x)); AIRBUS.evals().forEach(x => R.push(x)); SEATCAM.evals().forEach(x => R.push(x)); } catch (e) { R.push({ name: 'SP · the evals ran', ok: false, detail: String(e) }); } return R; }; }''' + src[j:]
# the viewer role, the default contest, the viewer link
sub("html = head + body\n", '''body = one(body, "const CS = window.ContestStore, BOOT = CS.boot(location.hash),", "const CS = window.ContestStore, BOOT = CS.boot(/contest=/.test(location.hash) ? location.hash : /air=local/.test(location.hash) ? '' : (function(){ const l = CS.list('live')[0] || CS.list()[0]; return l ? '#contest=' + l.id + '&role=viewer' : ''; })()),", 'sp boot')
body = one(body, "const l = CS.list('live')[0] || CS.list()[0]; return l ?", "let air = null; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || k.indexOf('perch.air.') !== 0) continue; const f = JSON.parse(localStorage.getItem(k) || 'null'); if (f && f.live && !f.ended && Date.now() - f.at < 15000 && (!air || f.at > air.at)) air = f; } } catch (e) {} if (air && air.local) return ''; const l = (air && CS.list().find(x => x.id === air.id)) || CS.list('live')[0] || CS.list()[0]; return l ?", 'sp boot on air')
body = one(body, "const ROLE = { SEAT: 'seat', HOST: 'host', PRODUCER: 'producer' };", "const ROLE = { SEAT: 'seat', HOST: 'host', PRODUCER: 'producer', VIEWER: 'viewer' };", 'sp role')
body = one(body, "function rights(){ const r = SESSION.role; return {", "function rights(){ const r = SESSION.role; if (r === ROLE.VIEWER) return { trade: false, actAs: false, setup: false, produce: false, stream: false }; return {", 'sp rights')
body = one(body, "(function(){ if (!LINK.contest) return; if (LINK.role === ROLE.PRODUCER) {", "(function(){ if (!LINK.contest) return; if (LINK.role === ROLE.VIEWER || !LINK.role) { SESSION.role = ROLE.VIEWER; SESSION.contest = LINK.contest; } else if (LINK.role === ROLE.PRODUCER) {", 'sp link')
html = head + body
''', 'viewer')
sub(("open('" + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v5.html', 'w').write(html)"), ("open('" + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/spectator-v1.html', 'w').write(html)"), 'out')
sub(("print('wrote " + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/producer-v5.html'"), ("print('wrote " + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + "/home/spectator-v1.html'"), 'print')
exec(compile(src, 'build_spectator1', 'exec'), {'__file__': os.path.join(D, 'build_producer5.py'), '__name__': '__main__'})
