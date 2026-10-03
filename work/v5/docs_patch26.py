import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R188','The overlays tell the story.','Every graphic has a named job: a storyline or a segment step (Overlay Sequencing §10).','Proposed · for review'),
     ('R189','The action decides who is on air.','Cuts follow an action score with dwell, stickiness and per-round coverage; R186 is retired to a tie-breaker.','Proposed'),
     ('R190','A trader without a camera is a live Trader Focus card.','Never an empty slate.','Proposed'),
     ('R191','Every segment has a rundown sized to its real seconds.','Must-airs first, fillers in rank order, the opener reserved from the bell, a fixed drop order.','Proposed'),
     ('R192','The bell’s must-airs.','TIME, the standings after the round, the bracket (4+ seats).','Proposed'),
     ('R193','Storylines from the fold.','Leader, bubble, danger, surge, slide, streak, rivalry, upset, big fill, copy wave, quiet.','Proposed'),
     ('R194','Play-by-play on the event graphic; colour on its own line.','One voice at a time.','Proposed'),
     ('R195','The quiet has a rotation.','One filler every 20–40 s at relax or build; none at peak.','Proposed'),
     ('R196','The recording draws time-driven graphics from the clock.','Snapshots capture graphics at rest only.','Proposed'),
     ('R197','The last 5 minutes belong to the cut line.','Cut Line graphic once; bubble seats +5.','Proposed'),
     ('R198','Every decision is logged with its reason.','Storyline, score, budget; any rule can be frozen.','Proposed'),
     ('R199','The brain is pace-aware.','Real-second holds, dwell and cooldowns; rundown recomputed on a pace change.','Proposed')]
rb = open(P('rb_v2.html')).read()
if 'R188</b>' not in rb:
    i = rb.index('    <tr><td><b>R187</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-42"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-42">§42 · Overlay sequencing (design for review)</h3>
  <p>R188–R199, proposed. From the host’s 30 Sep recording: the countdown still flickered in the take (snapshots of a running animation), the standings after the round were squeezed out at 20× pace (a 15-second break with nine graphics queued), and the director stayed on the host (R186, now to be retired). The Overlay Sequencing document sets out the story brain: storylines from the fold, an action score for the camera, segment rundowns sized to real seconds, an if-else table, play-by-play and colour through the overlays, the job of every existing overlay, and seven new ones (Trader Focus, Cut Line, Movers, Colour line, Upset, Standings after the round, Streak tag). Nothing is built until it is approved.</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-8"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-8">V6.8 · Next: the overlay brain (for review)</h3>
<p>The Overlay Sequencing document (R188–R199, proposed) is the spec for the next build. Where it lands in code: a story model and planner inside <code>ed-auto.js</code> (the engine’s <code>E.det</code> grows storylines and an action score; <code>director()</code> cuts by score; a segment rundown replaces per-event queuing at the bell and the break); <code>SEATCAM</code>’s slate becomes the Trader Focus card; the compositor draws the countdown natively (<code>ed-bx2.js</code>); new zones for the Cut Line, Movers, Colour line, Upset and Standings in <code>ed-bx.js</code>, each carried by the take and the Spectator. Step 0 fixes the three regressions first.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R188' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Overlay sequencing (R188–R199, proposed) · pipeline rule.</b> The cue rulebook gains a story model and a planner: storylines from the fold decide the beats, an action score decides the camera, and each segment runs a rundown sized to its real seconds, so the bell’s standings and the bracket always air. See the Overlay Sequencing document; not yet built.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R188'" not in b:
    b = b.replace("<li><b>Batch 23 · the take stops flickering; one app.</b>", "<li><b>Batch 24 (design) · overlay sequencing.</b> The story brain: storylines, action-score cuts, segment rundowns, seven new overlays (R188–R199 proposed, §42).</li>\n<li><b>Batch 23 · the take stops flickering; one app.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-41'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-42', '§42 · Overlay sequencing (proposed)') for r, t in [('R188', 'The overlays tell the story'), ('R189', 'The action decides who is on air'), ('R190', 'Trader Focus card'), ('R191', 'Segment rundowns'), ('R192', 'The bell’s must-airs'), ('R193', 'Storylines from the fold'), ('R194', 'Play-by-play and colour'), ('R195', 'The quiet rotation'), ('R196', 'Time-driven graphics drawn from the clock'), ('R197', 'The cut line'), ('R198', 'Decisions logged'), ('R199', 'Pace-aware')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
