"""Assemble PERCH Arena V5 (EarnDuel design) from Arena V3 (features).
Keeps the engine and every V3 feature; replaces the V2 console (AR2 CSS + JS) with the EarnDuel frame;
applies the adopted rules (EarnDuel Score, 15% drawdown cap, cuts by score, copy cap 1.5% of liquidity,
copies from $10, the table blind retired). Every patch must match exactly once or the build stops."""
import re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from retone import retone, retone_js
D = os.path.dirname(os.path.abspath(__file__))
SRC = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/arena-v3.html'); OUT = ('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/arena-v5.html')
L = open(SRC).read().split('\n')
rd = lambda f: open(os.path.join(D, f)).read()
def one(s, a, b, label):
    n = s.count(a)
    if n != 1: raise SystemExit('PATCH %s matched %d times' % (label, n))
    return s.replace(a, b)

# ---- sections by line (1-based, inclusive) ----
head_meta = '\n'.join(L[0:5])                      # doctype .. viewport
base_css = '\n'.join(L[10:571])                     # inside the first <style> (L11..L571)
assert L[9] == '<style>' and L[571] == '</style>', (L[9], L[571])
markup = '\n'.join(L[919:986])                      # </head> .. </div> of #app  (L920..L986)
script = '\n'.join(L[986:])                         # <script> .. end
fonts = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;700&display=swap" rel="stylesheet">'

css = retone(base_css)
page_head = head_meta + '\n<title>PERCH Arena V5</title>\n' + fonts + '\n<style>\n' + rd('ed-kit.css') + '\n</style>\n<style id="v3-base">\n' + css + '\n</style>\n<style id="ed-arena">\n' + rd('ed-arena.css') + '\n' + rd('golive.css') + '\n' + rd('ed-onboard.css') + '\n' + rd('ed-canvas.css') + '\n' + rd('ed-wave.css') + '\n' + rd('ed-selfcam.css') + '\n' + '</style>\n</head>\n'

# ---- the script: cut the V2 shell (A2L + AR2) and insert the EarnDuel modules ----
a2l = script.index('/* =====================================================================================\n   PERCH ARENA V2 · the shell.')
tail = script.rindex('})();')
script = script[:a2l] + '__ED_BUILD__\n' + script[tail:]
ins = script.index('UI.t = M.t0;\ntry { render(true); }')
mark_sym = rd('mark-symbol.svg').strip()
icons = rd('icons.js').strip()
modules = ('/* ================= EarnDuel V5 · design kit (icons, mark) ================= */\n' + icons + '\nconst ED_MARK = ' + repr(mark_sym).replace("\\'", "'") + ';\n'
           + rd('ed-time.js') + '\n' + rd('golive.js') + '\n' + rd('ed-devals.js') + '\n' + rd('ed-arena.js') + '\n' + rd('ed-wave.js') + '\n' + rd('ed-cards.js') + '\n' + rd('ed-onboard.js') + '\n' + rd('ed-glue.js') + '\n' + rd('ed-canvas.js') + '\n' + rd('ed-selfcam.js') + '\n')
script = script[:ins] + modules + script[ins:]
script = script.replace('__ED_BUILD__\n', 'try { if (!document.body.classList.contains(\'overlay\')) ED.build(); } catch (e) { console.error(\'earnduel frame\', e); }\ntry { TIME.start(); } catch (e) { console.error(\'time pipeline\', e); }\ntry { SELFCAM.init(); } catch (e) { console.error(\'selfcam\', e); }\ntry { CANVAS.start(); } catch (e) { console.error(\'venue canvas\', e); }\n'
    '{ const baseEvals = runEvals; runEvals = function(){ const R = baseEvals(); try { if ($(\'ed\')) ED.evals().forEach(x => R.push(x)); GL.evals().forEach(x => R.push(x)); TIME.evals().forEach(x => R.push(x)); WAVE.evals().forEach(x => R.push(x)); SELFCAM.evals().forEach(x => R.push(x)); designEvals(\'#ed\').forEach(x => R.push(x)); CANVAS.evals().forEach(x => R.push(x)); edNewShowEvals().forEach(x => R.push(x)); ONBOARD.evals().forEach(x => R.push(x)); } catch (e) { R.push({ name: \'V5 · the frame evals ran\', ok: false, detail: String(e) }); } return R; }; }\n')

from rules import apply as apply_rules
s = script
s = apply_rules(s, one)
import canvas_patch
s = canvas_patch.apply(s, one)
# the crawl: the handbook's ticker item (trader · action · symbol · size)
s = one(s, "const row = f => '<span class=\"lrow' + (f.me ? ' me' : '') + '\"><span class=\"lwho\">' + f.who + '</span> <b class=\"lpn ' + (f.e.kind === 'back' ? 'up' : 'dn') + '\">' + (f.e.kind === 'back' ? (f.e.call.side === 'SHORT' ? '↓ SHORTED' : '↑ LONGED') : (f.e.missed ? '· MISSED' : '✕ PASSED')) + '</b> <span class=\"lwho\">' + f.e.call.agent + (f.e.kind === 'back' ? ' ' + usd(f.e.amt) + ' × ' + f.e.lev : '') + '</span></span>';",
    "const row = f => '<span class=\"lrow' + (f.me ? ' me' : '') + '\"><span class=\"lwho\">' + (f.me ? 'You' : f.who) + '</span><b class=\"lpn ' + (f.e.kind === 'back' && f.e.call.side !== 'SHORT' ? 'up' : 'dn') + '\">' + (f.e.kind === 'back' ? (f.e.call.side === 'SHORT' ? '↓ SHORTED' : '↑ LONGED') : (f.e.missed ? '× MISSED' : '× PASSED')) + '</b><span class=\"lwho\">' + f.e.call.agent + '</span>' + (f.e.kind === 'back' ? '<span class=\"amt\">' + usd(f.e.amt) + ' × ' + f.e.lev + '</span>' : '') + '</span>';", 'crawl')
# the conviction chip keeps its number and its label
s = one(s, "cf.textContent = Math.round(v * 100); cf.className = 'cconf ' + (v >= .7 ? 'hi' : v <= .45 ? 'lo' : '');", "cf.innerHTML = '<b>' + Math.round(v * 100) + '</b><i>CONV</i>'; cf.className = 'cconf ' + (v >= .7 ? 'hi' : v <= .45 ? 'lo' : '');", 'conv')
# the stamps speak the card's states: FILLED, PASSED, EXPIRED
s = one(s, "stamp.textContent = (j.outcome === 'OPEN' ? 'BACKED' : j.outcome) + ' · ' + fmtUSD(mine.amt * mine.lev * j.pts / c.stop);", "stamp.textContent = (j.outcome === 'OPEN' ? 'FILLED' : j.outcome) + ' · ' + fmtUSD(mine.amt * mine.lev * j.pts / c.stop);", 'stamp back')
s = one(s, "mine.missed ? 'MISSED' : 'PASS'; } }", "mine.missed ? 'EXPIRED' : 'PASSED'; if (!mine.void && mine.why !== 'gate' && mine.why !== 'out') d.el.classList.add('passcard'); } }", 'stamp pass')
# the conveyor's width drives how many sealed cards the hand holds: three on a desk, three on a phone
s = one(s, "sealedScale: () => innerWidth < 560 ? .52 : .62, cardW: () =>", "sealedScale: () => 1, cardW0: () =>", 'tape w')
s = s.replace("const TAPE = { off: 0,", "const TAPE = { cardW: () => (typeof ED !== 'undefined' && ED && ED.layout === 'portrait') ? Math.round(((wrap && wrap.clientWidth) || 390) / 3) - 16 : 212, off: 0,", 1)

# the consent sheet (19:2329): CONFIRM · side · pair @ price · venue · the clock; outcome chips; HOLD TO SIDE
s = one(s, "$('pTok').textContent = c.side + ' ' + (c.instrument || SP.SYMBOL) + ' @ ' + fpx(c) + ' · ' + c.venue;",
    "$('pTok').innerHTML = '<span class=\"side ' + c.side.toLowerCase() + '\">' + ED.ic(c.side === 'SHORT' ? 'arrowDown' : 'arrowUp') + c.side + '</span><b>' + ED.esc(ED.pairOf(c)) + ' @ ' + fpx(c) + '</b><i>' + ED.esc(venueOf(c).name + ' · ' + venueOf(c).kind) + '</i>'; $('shPay').classList.toggle('long', c.side === 'LONG');", 'pay tok')
s = one(s, "function payPaint(){ const c = PAY.c, amt = PAY.amt, lev = PAY.lev; $('pRisk').textContent = '−' + usd(amt * lev); $('pTarget').textContent = '+' + usd(amt * lev * c.mult); $('pAmtLab').textContent = c.perp ? 'if the stop is hit · ' + usd(c.size * lev) + ' exposure' : 'if the stop is hit · ' + (amt * lev / (c.stop * RULES.pointValue)).toFixed(1) + ' contracts'; $('pHoldTx').textContent = c.perp ? 'HOLD · LOCK BACK ' + lev + '× ON ' + usd(amt) : 'HOLD · LOCK BACK ' + usd(amt); }",
    "function payPaint(){ const c = PAY.c, amt = PAY.amt, lev = PAY.lev; $('pRisk').textContent = '−' + usd(amt * lev); $('pTarget').textContent = '+' + usd(amt * lev * c.mult); $('pAmtLab').textContent = 'if the stop is hit'; $('pRR').innerHTML = (+c.mult).toFixed(1) + 'R <em>· ' + (c.perp ? usd(c.size * lev) + ' exposure' : SP.qtyFor(c, amt, lev).toFixed(2) + ' contracts') + '</em>'; $('pHoldTx').textContent = c.perp ? 'HOLD TO ' + c.side + ' · BACK ' + lev + '× ON ' + usd(amt) : 'HOLD TO ' + c.side + ' · BACK ' + usd(amt); }", 'payPaint')

s, _n = retone_js(s, ['renderStudio', 'drawSeatScreen', 'cmRender', 'miniChart']); assert _n >= 2, _n
script = s


markup = one(markup, '<b>CONSENT · <span id="pTok">—</span><span class="pclock" id="pClock">—</span></b>', '<b><span class="pk">CONFIRM</span><span id="pTok">—</span></b><span class="pexp"><i>LOCKS IN</i><span class="pclock" id="pClock">—</span></span>', 'pay head')
markup = one(markup, '<p class="pline"><b id="pRisk">—</b> <span id="pAmtLab">if the stop is hit</span> · <i id="pTarget">—</i> <span id="pLevLab">if it takes</span><span class="pcap2" id="pCap">—</span></p>', '<p class="pline"><span class="oc lo"><b id="pRisk">—</b> <span id="pAmtLab">if the stop is hit</span></span><span class="oc hi"><i id="pTarget">—</i> <span id="pLevLab">if it takes</span></span><span class="oc rr" id="pRR">—</span><span class="pcap2" id="pCap">—</span></p>', 'pay line')
html = page_head + markup.replace('<div id="app">', '<div id="app">', 1) + '\n' + script
open(OUT, 'w').write(html)
print('wrote', OUT, len(html), 'bytes')
