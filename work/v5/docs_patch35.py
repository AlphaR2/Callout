import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R212', 'The trader stands beside the screen: the split tile replaces the camera box.', 'Wherever V6 put the camera box over a screen, V7 shows the competition split: the screen at 16:9 on the left, the trader as a 2:3 portrait on the right, the same height, a gap of 1.5% of the frame, centred with even sides (measured from a live paper-trading final: a 1794 × 1004 screen beside a 665 × 1004 camera). In a 1920 × 1080 frame: 1315 × 740 beside 493 × 740, gap 29. It applies to the take (the BX2 renderer), the Producer’s program monitor (#program + #v2pip) and the Arena when a screen is the stage on a landscape window; the camera crops to the portrait (cover), the screen fits whole (contain); camera off reads as the trader’s initials and CAMERA OFF; a nameplate sits on the trader’s tile. When the program is the trader’s camera (R167) the trader still fills the frame. Picture in picture is retired from V7; V6 keeps it as the fallback.', 'Built · V7 (R212 checks)')]
rb = open(P('rb_v2.html')).read()
if 'R212</b>' not in rb:
    i = rb.index('    <tr><td><b>R211</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.3 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.3 update · the split tile (R212).</b> New <code>ed-split.js</code> + <code>ed-split.css</code> (geometry in <code>SPLIT.tiles</code>, on-screen placement in <code>SPLIT.layout</code>, which reads the program’s own size and converts into a scaled parent’s units, so none of V6’s layouts needed editing) and <code>split_comp.js</code>, which <code>build_producer7.py</code> swaps in for the BX2 renderer’s seat branch. Checks: 262/262 Producer, 233/233 phone; with an Open Floor screen on the program the take draws 1315 × 740 beside 493 × 740. Not covered yet: the separate Spectator app (perch-spectator-v1) still draws the box; the Paper board has no trader camera; on a phone the Arena keeps its small self-view because a portrait screen cannot hold the split.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R212' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The split tile (R212) · output rule.</b> When a screen is on the program and the camera layer is on, the take draws the screen at 16:9 on the left and the trader as a 2:3 portrait on the right, the same height, centred; every overlay still sits on top. No camera box is drawn over a screen in V7.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R212'" not in b:
    b = b.replace("<li><b>Batch 32 · V7: Paper built.</b>", "<li><b>Batch 33 · the split tile.</b> The trader stands beside the screen (R212).</li>\n<li><b>Batch 32 · V7: Paper built.</b>", 1)
    i = b.index("('R211', 'V7 = V6 + Paper')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R212', 'The split tile')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
