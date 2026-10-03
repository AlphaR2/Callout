import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R148','Our overlays sit over their app on the live program.','In the Producer and the Spectator the venue canvas is mounted inside the stage layer, under EarnDuel’s overlays, in the same order the recording draws: bug, scorebug, lower thirds, camera box and tape are on top of the venue’s app live, not only in the take (extends R125).','Built · eval VC-28'),
     ('R149','Checking never touches the show.','An eval may simulate going live and ending, but it restores the contest exactly; running the evals during a live show never ends it, rewinds the tape or clears the stage.','Built · browser test')]
rb = open(P('rb_v2.html')).read()
if 'R148</b>' not in rb:
    i = rb.index('    <tr><td><b>R147</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-32"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-32">§32 · Venues on the live program (batch 14)</h3>
  <p>R148–R149. The host found that a Venues show looked right in the recording but not in the Producer: the partner’s app covered EarnDuel’s graphics on the live program. The cause was stacking, not the skin: the canvas was mounted beside the stage layer, one level above every EarnDuel overlay, while the recording draws the overlays itself. The canvas now sits inside the stage layer, under the overlays. The lineup pill names the format in play (Reveal, Open Floor or Venues) instead of always saying sealed reveal. Two older evals that simulated going live and ending were ending a real live show since R137; they now restore it.</p>
''' + a)
rb = rb.replace('<p><b>Batch 13.</b> Standard evals: Arena 123, Producer 224, Spectator 63; with the Venues format 132, 233, 72.', '<p><b>Batch 14.</b> Standard evals unchanged (Arena 123, Producer 224, Spectator 63); in the Venues format Arena 133 and Producer 234 at rest (238 and 240 live), with VC-28 new in every app. <b>Batch 13.</b> Standard evals: Arena 123, Producer 224, Spectator 63; with the Venues format 132, 233, 72.')
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-b14"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-b14">V5.18 · Batch 14: Venues on the live program</h3>
<p><b>What changed.</b> <code>ed-canvas.js</code> <code>surface()</code>: in the Producer and the Spectator the venue host mounts inside <code>#stage</code> just before <code>#stageCards</code> (z 2 under z 3), not beside <code>#stage</code> in <code>#hotzone</code>, where it covered every overlay. New eval VC-28 checks the order. <code>ed-bx.js</code>: the lineup pill names the format and, in Venues, the venue. <code>newshow_patch.py</code>: the V3 air-key eval stubs <code>edEndShow</code> while it toggles the air, and the reprice eval restores <code>startedAt</code>, so evals run during a live show leave it live. <code>ed-devals.js</code>: the cut tag on the break result counts as a result colour.</p>
<p><b>Evals.</b> Standard unchanged; Venues: Arena 133 rest / 138 live, Producer 234 / 240. Browser test: a Producer Venues show stays live through two full eval runs.</p>
<p><b>To make it real.</b> A partner’s production widget must render under a transparent stage and honour the overlay zones (R104); VC-28 joins the conformance run.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R148' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Venues (R148).</b> In a Venues show the partner’s app is the program picture and every overlay in this table draws on top of it, live in the Producer and in the recording alike: the canvas sits inside the stage layer, under the overlays.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R148'" not in b:
    b = b.replace("<li><b>Batch 13 · the seat check.</b>", "<li><b>Batch 14 · Venues on the live program.</b> The venue canvas sits under EarnDuel’s overlays in the Producer, as in the recording (R148); evals never end a live show (R149); the lineup pill names the format (§32).</li>\n<li><b>Batch 13 · the seat check.</b>", 1)
    b += "\nIDX += [(r, t, '#v2-32', '§32 · Venues on the live program') for r, t in [('R148', 'Our overlays sit over their app on the live program'), ('R149', 'Checking never touches the show')]]\n"
open(P('build_docs.py'), 'w').write(b)
for f in ['vc_body3.html']:
    v = open(P(f)).read()
    if 'VC-28' not in v:
        i = v.index('<tr><td><b>VC-27</b></td>'); j = v.index('</tr>', i) + 5
        v = v[:j] + '\n<tr><td><b>VC-28</b></td><td>On the live program EarnDuel’s overlays draw over the venue app, in the order the recording uses</td><td>Read the stacking of the canvas and the overlay layer in the Producer</td><td>R125, R148</td><td>Blocking</td></tr>' + v[j:]
        v = v.replace('VC-21 to VC-27 as host evals', 'VC-21 to VC-28 as host evals')
    open(P(f), 'w').write(v)
print('ok')
