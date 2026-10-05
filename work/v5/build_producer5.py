"""Assemble PERCH Producer V5 (EarnDuel design) from Producer V3 (features).
1 · the turn: the Sealed Reveal and Open Floor are ported from the Arena lineage (port_turn), replacing FIRST and FADE;
2 · the rules: the adopted EarnDuel rules, the same patch set as the Arena (rules.py);
3 · the frame: the V3 console's parts moved into the EarnDuel Producer V4.2 frame (ed-producer.js), the on-air graphics
    redrawn as the EarnDuel layers (ed-overlays.js), the compositor redrawn to match (ed-comp.js), Go live V3 (golive.js)."""
import re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from retone import retone, retone_js
from port_turn import port
from rules import apply as apply_rules
D = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(D, f)).read()
def one(s, a, b, label):
    n = s.count(a)
    if n != 1: raise SystemExit('PATCH %s matched %d times' % (label, n))
    return s.replace(a, b)

s, miss, bad = port(open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/v3.html')).read())
if bad: raise SystemExit('turn port: unexpected misses %r' % bad)
s = apply_rules(s, one)
import canvas_patch
s = canvas_patch.apply(s, one)
import newshow_patch
s = newshow_patch.apply(s, one)

# ---- sections ----
i_head = s.index('<style>'); i_endhead = s.index('</head>')
css_all = s[i_head:i_endhead]
css = ''.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', css_all, re.S))
body = s[s.index('<body>'):]
meta = s[:s.index('<title>')]
fonts = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;700&display=swap" rel="stylesheet">'
shared = rd('ed-arena.css').replace('body.ed', 'body.pd')
head = meta + '<title>PERCH Producer V5</title>\n' + fonts + '\n<script async src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>\n<style>\n' + rd('ed-kit.css') + '\n</style>\n<style id="p3-base">\n' + retone(css) + '\n</style>\n<style id="ed-producer">\n' + shared + '\n' + rd('golive.css') + '\n' + rd('ed-onboard.css') + '\n' + rd('ed-producer.css') + '\n' + rd('ed-bx.css') + '\n' + rd('ed-auto.css') + '\n' + rd('ed-bx2.css') + '\n' + rd('ed-kit-sheet.css') + '\n' + rd('ed-clips.css') + '\n' + rd('ed-canvas.css') + '\n' + rd('ed-wave.css') + '\n' + '</style>\n</head>\n'

# ---- modules: before the first render; the frame is built after the V3 console ----
mods = ('/* ================= EarnDuel V5 · design kit (icons, mark) ================= */\n' + rd('icons.js').strip() + '\nconst ED_MARK = ' + repr(rd('mark-symbol.svg').strip()) + ';\nconst ED_SEAL = ' + repr(rd('seal-symbol.svg').strip()) + ';\n'
        + rd('ed-time.js') + '\n' + rd('golive.js') + '\n' + rd('ed-devals.js') + '\n' + rd('ed-arena.js') + '\n' + rd('ed-wave.js') + '\n' + rd('ed-cards.js') + '\n' + rd('ed-overlays.js') + '\n' + rd('ed-bx.js') + '\n' + rd('ed-auto.js') + '\n' + rd('ed-comp.js') + '\n' + rd('ed-snap.js') + '\n' + rd('ed-floorscreen.js') + '\n' + rd('ed-seatcam.js') + '\n' + rd('ed-airsync.js') + '\n' + rd('ed-producer.js') + '\n' + rd('ed-onboard.js') + '\n' + rd('ed-pglue.js') + '\n' + rd('ed-bx2.js') + '\n' + rd('ed-kit.js') + '\n' + rd('ed-clips.js') + '\n' + rd('ed-canvas.js') + '\n')
anchor = "UI.t = W && W.startMin != null ? Math.min(M.tEnd, M.t0 + Math.round(W.nowMin * 60000)) : M.t0;"
body = one(body, anchor, mods + anchor, 'modules')
k = body.rindex("})();\n\n})();")
body = body[:k] + "})();\n\ntry { if (!document.body.classList.contains('overlay')) PED.build(); } catch (e) { console.error('earnduel producer frame', e); }\ntry { TIME.start(); } catch (e) { console.error('time pipeline', e); }\ntry { AUTO.start(); } catch (e) { console.error('auto-producer', e); }\ntry { AIRBUS.init(); } catch (e) { console.error('airbus', e); }\ntry { CANVAS.start(); } catch (e) { console.error('venue canvas', e); }\n" \
    "{ const baseEvals = runEvals; runEvals = function(){ const R = baseEvals(); try { if ($('pd')) PED.evals().forEach(x => R.push(x)); GL.evals().forEach(x => R.push(x)); TIME.evals().forEach(x => R.push(x)); WAVE.evals().forEach(x => R.push(x)); if (typeof SNAP !== 'undefined') SNAP.evals().forEach(x => R.push(x)); if (typeof FLOORSCREEN !== 'undefined') FLOORSCREEN.evals().forEach(x => R.push(x)); if (typeof SEATCAM !== 'undefined') SEATCAM.evals().forEach(x => R.push(x)); if ($('pd') && typeof AIRBUS !== 'undefined') AIRBUS.evals().forEach(x => R.push(x)); if ($('pd')) AUTO.evals().forEach(x => R.push(x)); designEvals('#pd').forEach(x => R.push(x)); CANVAS.evals().forEach(x => R.push(x)); ovStageEvals().forEach(x => R.push(x)); edNewShowEvals().forEach(x => R.push(x)); ONBOARD.evals().forEach(x => R.push(x)); if (typeof BX2 !== 'undefined') BX2.evals().forEach(x => R.push(x)); if (typeof KIT !== 'undefined') KIT.evals().forEach(x => R.push(x)); if (typeof CLIPS !== 'undefined') CLIPS.evals().forEach(x => R.push(x)); } catch (e) { R.push({ name: 'V5 · the frame evals ran', ok: false, detail: String(e) }); } return R; }; }\n\n})();" + body[k + len("})();\n\n})();"):]

# ---- the time pipeline: the HUD LED reads the one clock (R80, R83) ----
body = one(body, "{ const hb = $('hBig'); if (hb._v !== big) { hb._v = big; hb.innerHTML = sevenSeg(big); hb.setAttribute('aria-label', big); } }",
    "{ const TF = TIME.now(), hb = $('hBig'); if (started) big = TF.txt; hud.dataset.tone = TF.tone; const k7 = big + '|' + TF.tone; if (hb._v !== k7) { hb._v = k7; hb.innerHTML = ED.sevenSeg(big, 'tp ' + TF.tone); hb.setAttribute('aria-label', big); } }", 'hud led')
body = one(body, "!!document.querySelector('#hBig .seg7')", "!!document.querySelector('#hBig .seg7, #hBig .led7')", 'hud eval')
# ---- evals amended for the frame (the band is the producer's HUD bar now; the scorebug carries the numbers on air) ----
body = one(body, "add('The hot zone is the broadcast frame', Math.abs(r.width / r.height - 16 / 9) < 0.02 && hz.contains($('v2band')) && hz.contains($('stage'))",
    "add('The hot zone is the broadcast frame', Math.abs(r.width / r.height - 16 / 9) < 0.02 && !hz.contains($('v2band')) && hz.contains($('stage')) && hz.contains($('stageCards'))", 'eval hz')
body = body.replace("'the band and the stage; the timeline, the HUD and the tiles are outside it (R41)'", "'the stage and its graphics; the band is the producer\\'s HUD bar now, and the timeline, the HUD and the tiles are outside it (R41 as amended, EarnDuel V5)'")
body = one(body, "add('The output draws the band from the band', /drawBand\\(/.test(compDraw.toString()) && /querySelectorAll\\('\\.c'\\)/.test(drawBand.toString()), 'the compositor reads the same cells the producer sees, so preview and output carry the same numbers');",
    "add('The output draws the scorebug from the standings', /ENGINE\\.air\\.sb/.test(compDraw.toString()) && /ovClock\\(/.test(compDraw.toString()) && /rs\\.filter\\(x => !x\\.out\\)/.test(compDraw.toString()), 'the compositor reads the same clock and the same standings the scorebug shows, so preview and output carry the same numbers (amended: the band left the frame)');", 'eval band')
body = one(body, "add('Everything in the hot zone is in the output', ['ENGINE.air.rg', 'ENGINE.air.sh', 'ENGINE.air.lb', 'ENGINE.air.l3', 'ENGINE.air.tk', 'ENGINE.air.pt', 'ENGINE.air.pip', 'v2cons', 'drawBand']",
    "add('Everything in the hot zone is in the output', ['ENGINE.air.bug', 'ENGINE.air.sb', 'ENGINE.air.rg', 'ENGINE.air.sh', 'ENGINE.air.lb', 'ENGINE.air.l3', 'ENGINE.air.mo', 'ENGINE.air.al', 'ENGINE.air.tk', 'ENGINE.air.pt', 'ENGINE.air.pip', 'v2cons', 'ENGINE.air.ms', 'ENGINE.air.ps', 'ENGINE.air.xp', 'ENGINE.air.xc', 'ENGINE.air.xr', 'ENGINE.air.lk']", 'eval out')
body = body.replace("'the band, the programme, every card, the partners strip, the considering pill and the camera box are drawn by the compositor", "'the programme, the bug, the scorebug, every L3 graphic, the L4 moment, the L5 alert, the tape and partner strips, the considering pill and the camera box are drawn by the compositor")
body = one(body, "add('The band shows every cell at every size', [...$('v2band').children].every(c => getComputedStyle(c).display !== 'none'), [...$('v2band').children].length + ' cells showing at ' + Math.round($('hotzone').getBoundingClientRect().width) + 'px",
    "add('The band shows every cell at every size', innerWidth < 1100 || [...$('v2band').children].every(c => getComputedStyle(c).display !== 'none'), [...$('v2band').children].length + ' cells in the HUD bar at ' + Math.round(innerWidth) + 'px (on a phone the pill and the program carry them)", 'eval cells')
body = body.replace("the band above the picture is always present — a seat\\u2019s numbers, or the room\\u2019s when the stage is on — so nothing below it jumps", "the band is the HUD bar above the program — a seat\\u2019s numbers, or the room\\u2019s when the stage is on — so nothing below it jumps")
body = one(body, "lc = document.querySelector('#v3 .lcol').getBoundingClientRect(), sc = document.querySelector('#v3 .lcol > .screen').getBoundingClientRect();",
    "lc = document.querySelector('#pd #pdMon').getBoundingClientRect(), sc = lc;", 'eval side')
body = one(body, "led = r('#v3 .h-clock .seg7'), air = r('#v3 .airctl');", "led = r('#hBig .led7'), air = r('#v3air');", 'eval air')

body = body.replace("querySelector('.tk .roll')", "querySelector('.tkx .roll')")
# ---- the attached producer opens with the bug and the scorebug up; FIRST and FADE leave the Table and the Terms ----
body, _n = retone_js(body, ['renderStudio', 'drawSeatScreen', 'cmRender', 'seatPanel', 'multiPaint']); assert _n >= 2, _n
body = one(body, "const html = cardsHTML(r, st, book); if (sc._html !== html) { sc._html = html; sc.innerHTML = html; }", "const html = cardsHTML(r, st, book); if (typeof OVX !== 'undefined' && OVX) OVX.apply(sc, html); else if (sc._html !== html) { sc._html = html; sc.innerHTML = html; }", 'ovx morph')
body = one(body, "add('The ticker is the tape of calls', okT && /callTape/.test(compDraw.toString()) && typeof tapeHTML === 'function', its.length ?", "add('The live tape is what traders do with each card (B6)', okT && /BX2\\.actions\\(/.test(compDraw.toString()) && typeof tapeHTML === 'function' && BX2.actions(UI.t, 12).every((x, i, a) => x.e.t <= UI.t && (!i || a[i - 1].e.t >= x.e.t) && FIELD().includes(x.s)), BX2.actions(UI.t, 12).length ? BX2.actions(UI.t, 12).length + ' actions, newest first, none from the future: ' + BX2.actions(UI.t, 1).map(x => ovFirst(x.s) + ' ' + (x.e.kind === 'pass' ? 'passed' : x.e.call.side === 'LONG' ? 'longed' : 'shorted') + ' ' + x.e.call.agent)[0] + ' — the same list goes to the output (amended: Figma B6 lists trader actions, not the call list)' : its.length ?", 'eval tape')
# R167 · when the trader fills the frame, the camera box is the program itself: the old check reads that as shown
body = one(body, "add('The camera box shows whenever it is switched on', !PROGRAM.seat || ENGINE.air.pip === false || (getComputedStyle($('v2pip')).display !== 'none' && !$('v2pip').hidden),", "add('The camera box shows whenever it is switched on', !PROGRAM.seat || ENGINE.air.pip === false || /^(camera|camslate)$/.test($('program').dataset.src || '') || (getComputedStyle($('v2pip')).display !== 'none' && !$('v2pip').hidden),", 'R167 pip eval')
html = head + body
open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v5.html'), 'w').write(html)
print(('wrote ' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v5.html'), len(html), 'bytes · turn port tolerated', len(miss), 'arena-only anchors')
