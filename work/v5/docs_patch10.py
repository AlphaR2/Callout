"""Sync the documents with batch 10: the venue family (bring your own venue), R120–R124, C30, the stage lineup,
the compact view, and Venue Canvas in the Spectator. Idempotent: every insertion is keyed by a marker."""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
P = lambda f: os.path.join(D, f)
def patch(fn, pairs):
    s = open(P(fn)).read()
    for marker, anchor, new, where in pairs:
        if marker in s: continue
        assert s.count(anchor) == 1, (fn, anchor[:60], s.count(anchor))
        s = s.replace(anchor, (new + anchor) if where == 'before' else (anchor + new))
    open(P(fn), 'w').write(s)
VC = 'https://claude.ai/artifact/7YSCdeqAm5t48r6js2hJzU'
FAM = 'Jupiter, Meteora, Hyperliquid, NectarFi, Roots Wallet and Phoenix'
RULES = [
 ('R120', 'Venue Canvas is a family.', 'One manifest per venue from the house template, with a kind from a fixed list (aggregator, AMM, perp L1, perp DEX, app, wallet); a new kind is a rulebook change.'),
 ('R121', 'Bring your own venue, through one pipeline.', 'Applied → sandbox → conformance → certified → on air; only a certified venue can be picked; a failed blocking check keeps it in the sandbox.'),
 ('R122', 'The stage knows the family.', 'Before the first bell, at a showcase break and after the result the stage shows tonight’s venue, the certified lineup and an open slot, and clears them when trading opens; C30 introduces the venue once; below the widget’s minimum size the stage shows EarnDuel’s compact view.'),
 ('R123', 'Each venue speaks its own words.', 'Spot says Buy/Sell, perps say Long/Short; users link by wallet or app account as the manifest says; the ledger always records LONG/SHORT.'),
 ('R124', 'One venue per contest, named everywhere.', 'Fixed at the start; named on the stage tag, the program, the auto-producer’s profile and the Spectator strip; a partner’s brand is only its own mark.'),
]
rows = ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td><a href="%s#v19">Venue Canvas guide §19</a></td></tr>\n' % (r[0], r[1], r[2], VC) for r in RULES)
rb = open(P('rb_v2.html')).read()
if 'R120</b>' not in rb:
    i = rb.index('    <tr><td><b>R119</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n'); rb = rb[:j] + rows + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
patch('rb_v2.html', [
 ('id="v2-27"', '  <h3>How V2 is checked</h3>', '''  <h3 id="v2-27">§27 · The venue family: bring your own venue</h3>
  <p>Venue Canvas is a <b>family</b>, not one partner (R120). EarnDuel already has the broadcast, so a venue brings its own app to it. The first children are ''' + FAM + ''', each one manifest built from one template, each with a kind (aggregator, AMM, perp L1, perp DEX, app, wallet) that sets how it is framed and the words on its ticket: Buy/Sell on spot, Long/Short on perps, LONG/SHORT always in the ledger (R123). A new venue joins through one pipeline: applied → sandbox → conformance → certified → on air, and only a certified venue can be picked (R121). The stage is ready for it (R122): before the first bell the Arena, the Producer, the program output and the Spectator show <b>tonight’s venue</b>, the certified lineup and an open <b>“+ Your venue”</b> slot; the auto-producer’s <b>C30</b> introduces the venue once at the pre-show; and on a stage smaller than the widget’s minimum (a phone’s stream slot) EarnDuel’s compact view replaces the squeezed app. One venue per contest, fixed at the start and named on every surface (R124). Every partner is simulated until signed and certified; the details are in <a href="''' + VC + '''#v7b">the Venue Canvas guide §7b</a>.</p>
''', 'before'),
])
rb = open(P('rb_v2.html')).read()
rb = rb.replace('In a Venue Canvas contest the <code>VC ·</code> evals join (Arena 126, Producer 227)', 'In a Venue Canvas contest the <code>VC ·</code> evals join (Arena 131, Producer 232, Spectator 69 — batch 10 adds R120–R124)')
open(P('rb_v2.html'), 'w').write(rb)
patch('ho_v2.html', [
 ('id="v5-family"', '<h3 id="v5-canvas">V5.12 · Venue Canvas</h3>', '', 'before'),
])
ho = open(P('ho_v2.html')).read()
if 'id="v5-family"' not in ho:
    i = ho.index('<h3 id="v5-canvas">V5.12 · Venue Canvas</h3>'); j = ho.index('<h3', i + 10) if ho.find('<h3', i + 10) > 0 else len(ho)
    add = '''<h3 id="v5-family">V5.13 · The venue family (batch 10)</h3>
<p>Venue Canvas became a family: ''' + FAM + ''' in one registry (<code>CANVAS.VENUES</code>, built by <code>family()</code>), with the kind vocabulary (<code>CANVAS.KINDS</code>), the onboarding pipeline (<code>CANVAS.apply</code> → sandbox, <code>CANVAS.certify</code> → certified, <code>CANVAS.retire</code>, <code>CANVAS.lineup()</code>) and <code>setVenue</code> refusing anything not certified. On the stage: the lineup layer <code>#vcLineup</code> (tonight’s venue, the certified lineup, “+ Your venue”; the host picks until the bell, viewers can’t), the compact view <code>#vcMini</code> below the widget’s <code>minSize</code>, and the compositor’s lineup slate. The widget reads the venue’s kind and version from <code>vcp.hello</code> and says Buy/Sell on spot. The auto-producer adds <b>C30</b> (<code>venue.intro</code>, once at the pre-show). Go live’s venue picker lists the certified family. <b>The Spectator now carries Venue Canvas</b> (<code>build_spectator1.py</code> includes <code>canvas_patch</code>, <code>ed-canvas.js/.css</code> and starts <code>CANVAS</code>): the stream shows the program seat’s canvas 60 s late, and the “Now on the card” strip becomes “Now on the stage” with the family and a copy-is-off line. Rules R120–R124 (Rulebook §27), guide §7b.</p>
<p><b>To make it real:</b> a partner-facing onboarding portal over <code>apply</code>/<code>certify</code> (manifest upload, sandbox keys, the conformance run and its report); signed agreements per venue; confirm NectarFi’s and Roots Wallet’s account and market details with them.</p>
'''
    ho = ho[:j] + add + ho[j:]
ho = ho.replace('<p><b>Batch 9:</b> Arena V5 113 at rest', '<p><b>Batch 10:</b> Arena V5 118 at rest · 123 live; Producer V5 218 · 224 (side 219 · 225); Spectator V1 61. In a Venue Canvas contest: Arena 131, Producer 232, Spectator 69, the new <code>VC ·</code> evals for R120–R124 included, all passing at 1440×900 and 390×844.</p>\n<p><b>Batch 9:</b> Arena V5 113 at rest', 1) if 'Batch 10:</b> Arena' not in ho else ho
if 'Decision · the venue family' not in ho:
    ho = ho.replace('<h3 id="v5-open">V5.6 · Open items</h3>\n<ul>\n', '<h3 id="v5-open">V5.6 · Open items</h3>\n<ul>\n<li><b>Decision · the venue family.</b> The five named venues and Phoenix are illustrative manifests; each needs a signed agreement and a certification run. NectarFi (a money app) and Roots Wallet (a wallet) link differently from exchanges; confirm with them.</li>\n', 1)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if '<td>C30</td>' not in ap:
    i = ap.index('<tr><td>C29</td><td>venue.fault</td>'); j = ap.index('</tr>', i) + len('</tr>')
    ap = ap[:j] + '\n<tr><td>C30</td><td>venue.intro</td><td>Alert “TONIGHT ON THE STAGE · <i>venue</i> · <i>kind</i>” over the stage while the lineup slate shows (R122)</td><td>L5</td><td>alert hold</td><td>2</td><td>once per show</td><td>Venue Canvas only</td><td>stage</td></tr>' + ap[j:]
ap = ap.replace('<tr><td><b>Venue Canvas</b> (R100–R119)</td><td>C28, C29;', '<tr><td><b>Venue Canvas</b> (R100–R124)</td><td>C28, C29, C30;')
ap = ap.replace('C1–C29', 'C1–C30')
open(P('ap_body.html'), 'w').write(ap)
patch('ap_body.html', [
 ('id="s18d"', '<section id="s19">', '''<section id="s18d"><p class="partno">Section 18d · batch 10</p><h2>The venue family on the program</h2>
<p>Venue Canvas is a family of venues (''' + FAM + '''), so the canvas profile no longer assumes Jupiter: the profile line, C28’s lower third and C29’s alert name whichever venue the contest picked. A new event, <code>venue.intro</code>, fires once when a canvas contest enters its pre-show and triggers <b>C30</b>: an L5 “TONIGHT ON THE STAGE · <i>venue</i> · <i>kind</i>” while the stage shows the lineup slate (tonight’s venue, the certified family, “+ Your venue”), which the compositor draws on the recording too. The slate leaves when trading opens. See <a href="''' + VC + '''#v7b">the Venue Canvas guide §7b</a> and Rulebook V2 §27.</p>
</section>

''', 'before'),
])
ap = open(P('ap_body.html')).read()
if 'Batch 10 · the venue family' not in ap:
    ap = ap.replace('<ul><li><b>Batch 9 · Venue Canvas</b>', '<ul><li><b>Batch 10 · the venue family</b> (<a href="' + VC + '#v7b">guide §7b</a>): C30 and the lineup slate (§18d); Rulebook V2 §27; Handover V2 §V5.13.</li></ul>\n<ul><li><b>Batch 9 · Venue Canvas</b>', 1)
open(P('ap_body.html'), 'w').write(ap)
patch('tp_body.html', [
 ('id="t16d"', '<section id="t17">', '''<section id="t16d"><p class="partno">Section 16d · batch 10</p><h2>The lineup follows the clock</h2>
<p>The venue family’s lineup on the stage (R122) is driven by the same frame: it shows while <code>TIME.now().kind</code> is <code>preshow</code>, <code>countdown</code>, <code>result</code> or <code>done</code> (and at a <code>break</code> when the stage is the venue showcase), and leaves on the <code>clock.segment</code> that opens round 1, the moment the trading state turns <b>open</b>. C30 keys on the pre-show segment, once per show (id <code>vintro|startedAt|venue</code>), so replaying the clock replays it identically (R71).</p>
</section>

''', 'before'),
])
bd = open(P('build_docs.py')).read()
if 'Batch 10 · the venue family' not in bd:
    a = "<li><b>Batch 9 · the frame, the clip desk, Venue Canvas.</b>"
    assert bd.count(a) == 1
    bd = bd.replace(a, "<li><b>Batch 10 · the venue family.</b> Venue Canvas becomes a family: " + FAM + " in one registry, with kinds, a bring-your-own-venue pipeline (applied → sandbox → conformance → certified → on air), the lineup on the stage, the compact view, Buy/Sell on spot, C30, and Venue Canvas in the Spectator. Rules R120–R124 (§27).</li>\n" + a, 1)
    bd = bd.replace("  <li><a href=\"#v2-26\">§26 · Batch 9</a></li>", "  <li><a href=\"#v2-26\">§26 · Batch 9</a></li>\\n  <li><a href=\"#v2-27\">§27 · Venue family</a></li>", 1)
    k = bd.index("IDX += [('R100',"); e = bd.index('\n', k)
    bd = bd[:e+1] + "IDX += [(r, t, '#v2-27', '§27 · the venue family') for r, t in [('R120', 'Venue Canvas is a family'), ('R121', 'Bring your own venue, through one pipeline'), ('R122', 'The stage knows the family'), ('R123', 'Each venue speaks its own words'), ('R124', 'One venue per contest, named everywhere')]]\n" + bd[e+1:]
open(P('build_docs.py'), 'w').write(bd)
print('docs patched for batch 10')
