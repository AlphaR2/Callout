"""Batch 11: R125 their venue, our overlays · R126 the native look is a paid plan · R127 the venue drum in the cryptex; Go live fixes."""
import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
VC = 'https://claude.ai/artifact/7YSCdeqAm5t48r6js2hJzU'
R = [('R125', 'Their venue, our overlays.', 'The venue supplies its trading app and its logo, nothing else. The clock, standings, announcements, the ON AIR and SPECTATOR states and every broadcast graphic come only from EarnDuel’s layers (bug, scorebug, L3, L5). The bell and the round go to EarnDuel’s L5 (C4, C18), never a banner inside the canvas; the venue still receives them on its webhook. A venue’s mark is its logo tile in its own colour, drawn inside EarnDuel’s graphics.'),
     ('R126', 'The venue’s own look is a paid plan.', 'By default the canvas wears EarnDuel’s ink. A venue on the native skin plan (manifest <code>commercial.skin</code>, $2,500 a show in the simulation) may have its app wear its own colours inside the canvas; the bug, scorebug, clock, standings and alerts stay EarnDuel’s either way. The host picks the look in Go live; it is fixed at the start, and a venue without the plan is refused with the price.'),
     ('R127', 'The venue is a child of the format.', 'When the FORMAT drum lands on Venue Canvas, a VENUE drum opens beside it in the same cryptex; the venue is picked there, not in a separate list.')]
def once(s, marker, anchor, new, before=False):
    if marker in s: return s
    assert s.count(anchor) == 1, (anchor[:60], s.count(anchor))
    return s.replace(anchor, new + anchor if before else anchor + new)
# rulebook
rb = open(P('rb_v2.html')).read()
i = rb.index('    <tr><td><b>R124</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
if 'R125</b>' not in rb: rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td><a href="#v2-28">§28</a> · <a href="%s#v19">Venue Canvas guide §19</a></td></tr>\n' % (a, b, c, VC) for a, b, c in R) + rb[j:]
rb = once(rb, 'id="v2-28"', '  <h3>How V2 is checked</h3>', '''  <h3 id="v2-28">§28 · Their venue, our overlays (batch 11)</h3>
  <p>A partner venue brings its trading app and its logo. Everything that makes the show EarnDuel’s stays EarnDuel’s: the clock, the standings, the alerts, the on-air state and the look of every graphic (R125). The simulated widgets had drawn their own clock, standings card, announcement banner and badges in each venue’s palette; those are gone, and the bell and round calls go to EarnDuel’s L5. A venue’s logo tile appears in our partner strips, the lineup and the “on <i>venue</i>” tag.</p>
  <p>The venue’s own look inside the canvas is a paid plan (R126): the host chooses EarnDuel or the venue’s native look in Go live’s <b>Look</b> row; native is allowed only for a venue on the plan and is fixed at the start. The venue is picked on a VENUE drum that opens beside the FORMAT drum (R127). Go live’s three columns are separated by a rule, and the Producer no longer re-measures its programme monitor every quarter-second, which had made the Go live control jump.</p>
''', True)
rb = rb.replace('batch 10 adds R120–R124)', 'batch 10 adds R120–R124; batch 11 adds R125–R126: Arena 127, Producer 227, Spectator 70)')
open(P('rb_v2.html'), 'w').write(rb)
# handover
ho = open(P('ho_v2.html')).read()
ho = once(ho, 'id="v5-skin"', '<h3 id="v5-open">V5.6 · Open items</h3>', '''<h3 id="v5-skin">V5.14 · Their venue, our overlays (batch 11)</h3>
<p><b>R125.</b> The reference widget (<code>VCW</code>) draws no broadcast graphics: no clock, standings card, announcement banner, SPECTATOR badge, ON AIR chip or contest chip. The host no longer posts <code>announce</code> into the canvas; <code>CANVAS.announce</code> only emits the webhook event. <code>edVenueLogo(name)</code> (in ed-canvas.js) resolves a venue’s logo tile from the registry; <code>ovVm</code>, <code>ED.vmark</code> and the compositor’s strips use it.</p>
<p><b>R126.</b> Each manifest carries <code>commercial.skin = { native, feeUsd, per }</code>. <code>CANVAS.skin()</code>, <code>CANVAS.skinPlan()</code> and <code>CANVAS.setSkin(v)</code> (refuses after the start, and refuses native without the plan) sit beside <code>setVenue</code>; <code>vcp.hello</code> carries <code>skin</code>, and the widget repaints in the venue palette only when it is <code>native</code>. Go live step 1 has a <b>Look</b> row; the glue exposes <code>get('skin')</code>, <code>set('skin')</code> and <code>skinPlan()</code>.</p>
<p><b>R127.</b> Go live’s <code>drums()</code> inserts a VENUE drum after FORMAT when the format is Venue Canvas (short labels so five drums fit); the venue button list is gone.</p>
<p><b>Go live jank.</b> <code>PED.fit(force)</code> now re-measures only when a size that sets it changed (a signature of the window, the left column and the session row); the paint loop no longer clears and resets the monitor width every 250 ms. The pill’s air button (Producer and Arena) rebuilds its icon only when the state changes, so a tap is never lost to a replaced element. Also fixed: <i>On air now</i> crashed on an auto-producer lower third it had no label for (drawdown, on the floor); the drawdown bar is on a token.</p>
<p><b>To make it real:</b> the native skin plan needs a price list and a contract clause; the venue’s real widget must honour <code>skin</code> and pass a conformance check that it draws no broadcast graphics.</p>
''', True)
ho = ho.replace('<p><b>Batch 10:</b> Arena V5 118', '<p><b>Batch 11:</b> Arena V5 118 · Producer V5 218 · Spectator V1 61 at rest; in a Venue Canvas contest Arena 127, Producer 227, Spectator 70 (VC evals now include R125 and R126), all passing at 1440×900 and 390×844.</p>\n<p><b>Batch 10:</b> Arena V5 118', 1) if 'Batch 11:' not in ho else ho
open(P('ho_v2.html'), 'w').write(ho)
# auto-producer pipeline: C4/C18 carry the bell for canvas shows
ap = open(P('ap_body.html')).read()
if 'Batch 11 · their venue' not in ap:
    ap = ap.replace('<ul><li><b>Batch 10 · the venue family</b>', '<ul><li><b>Batch 11 · their venue, our overlays</b> (R125–R127): in a Venue Canvas show the bell and the round are announced only by C4 and C18 on EarnDuel’s L5; the venue’s app draws no graphics of its own, and its logo tile appears in the partner strips (Rulebook V2 §28, Handover V5.14).</li></ul>\n<ul><li><b>Batch 10 · the venue family</b>', 1)
open(P('ap_body.html'), 'w').write(ap)
# the Venue Canvas guide
v2 = open(P('vc_body2.html')).read()
v2 = v2.replace("<li><b>The brand</b>. A venue's colour and letter appear only as its own mark: the tile in the lineup, the letter in the widget's top bar, the price tag on its chart. Everything else stays in EarnDuel's palette, and no brand may be pure red or green (R68, R124).</li>",
 "<li><b>The brand</b>. A venue brings its app and its logo; EarnDuel brings every overlay (R125). Its colour and letter appear only as its logo tile, in the lineup, the partner strips and the “on <i>venue</i>” tag. The canvas wears EarnDuel's ink unless the venue is on the <b>native skin plan</b> (R126, $2,500 a show in the simulation), which lets its app wear its own colours inside the frame; the bug, scorebug, clock, standings and alerts stay EarnDuel's either way. No brand may be pure red or green (R68, R124).</li>")
open(P('vc_body2.html'), 'w').write(v2)
v3 = open(P('vc_body3.html')).read()
v3 = v3.replace('<h2>Rules R100–R124</h2>', '<h2>Rules R100–R127</h2>')
a = v3[v3.index('<div><span class="n">R124</span>'):]; a = a[:a.index('</div></div>') + len('</div></div>')]
if 'n">R125' not in v3: v3 = v3.replace(a, a + '\n' + '\n'.join('<div><span class="n">%s</span><div><b>%s</b><span>%s</span></div></div>' % r for r in R))
e = v3[v3.index('<tr><td><b>VC-25</b></td>'):]; e = e[:e.index('</tr>') + 5]
if 'VC-26' not in v3: v3 = v3.replace(e, e + '\n<tr><td><b>VC-26</b></td><td>The widget draws no broadcast graphics and receives no announcements; the canvas wears EarnDuel’s ink unless the look is native</td><td>Inspect the widget for a clock, standings, banner or badge; count announce messages; read its palette</td><td>R125</td><td>Blocking</td></tr>\n<tr><td><b>VC-27</b></td><td>The native look needs the plan and is fixed at the start</td><td>Ask for native on a venue without the plan, then with it; ask again after the bell</td><td>R126</td><td>Blocking</td></tr>')
v3 = v3.replace('VC-21 to VC-25 as host evals', 'VC-21 to VC-27 as host evals')
open(P('vc_body3.html'), 'w').write(v3)
bd = open(P('build_docs.py')).read()
if 'Batch 11 · their venue' not in bd:
    a = "<li><b>Batch 10 · the venue family.</b>"; assert bd.count(a) == 1
    bd = bd.replace(a, "<li><b>Batch 11 · their venue, our overlays.</b> The venue brings its app and its logo; EarnDuel brings every overlay (R125). The venue’s own look is a paid plan (R126). The venue is a drum beside the format in Go live (R127). Go live spacing and the Producer’s Go live jank fixed (§28).</li>\n" + a, 1)
    bd = bd.replace("  <li><a href=\\\"#v2-27\\\">§27 · Venue family</a></li>", "  <li><a href=\\\"#v2-27\\\">§27 · Venue family</a></li>\\n  <li><a href=\\\"#v2-28\\\">§28 · Our overlays</a></li>", 1)
    k = bd.index("IDX += [(r, t, '#v2-27'"); e = bd.index('\n', k)
    bd = bd[:e+1] + "IDX += [(r, t, '#v2-28', '§28 · their venue, our overlays') for r, t in [('R125', 'Their venue, our overlays'), ('R126', 'The venue’s own look is a paid plan'), ('R127', 'The venue is a child of the format')]]\n" + bd[e+1:]
open(P('build_docs.py'), 'w').write(bd)
print('docs patched for batch 11')
