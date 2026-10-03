import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R180','A standing graphic changes in place.','Only a new graphic plays its entrance (lower thirds, alerts, moments, countdowns, polls, callers). The scorebug, the bug, the board and the strips update in place. Before, a scorebug whose rows changed replayed its entrance from invisible (a one-frame blink), and the tape strip was rebuilt ten times a second, restarting its crawl.','Built · evals + mutation test'),
     ('R181','The take never alternates.','A still program sends no frames, and that is not a loss. The recorder picks one source for the whole take: the element capture when the program monitor captures at 1600 px or more, otherwise the compositor at 1920 × 1080. It hands over only if the capture is really gone (track ended, tab hidden, program off screen) and back on the first real frame. Before, 0.7 s of stillness switched sources back and forth, and the two framed the camera differently: that was the flicker.','Built · recorded test: 0 switches, 0 reversals'),
     ('R182','The take is 1080p.','The compositor draws at 1920 × 1080 (it was 1280 × 720) at 10 Mb/s: the mark, the type and every graphic are vectors at full size, so logos are sharp.','Built'),
     ('R183','A camera fills the frame.','A camera in the program is object-fit: cover on every path. An older screen rule (contain) had outranked it, letterboxing the host camera on screen while the compositor drew it full frame.','Built'),
     ('R184','The considering pill is retired from the air.','The pill at the top (SERIOUSLY CONSIDERING · side · price · agent) came from the reconstructed-screen era. The card on the table reaches the room through the L3 market card.','Built'),
     ('R185','A Screen key says when it cannot work.','Outside Open Floor the Screen keys are dimmed and marked FLOOR ONLY, and pressing one says why (in Reveal a screen would show a sealed decision before the flip) and what to do (choose Open Floor in Go live → Show before the first bell).','Built'),
     ('R186','The director prefers a live picture.','When the host’s camera is live, the director does not cut to a seat that has no camera: it keeps the live picture on air and names the seat in a lower third. Seat cards air only when there is no live picture at all.','Built'),
     ('R187','One app, the Producer as home.','V6 is the EarnDuel app. A host on a laptop opens the Producer; a host on a phone opens the desk (Player face), with the auto-director running underneath; a seat opens the desk and never runs the director. #producer and #play pick a face explicitly. The director, the recorder and the air frames run on the host’s device on any face. Arena V5 is retired: the Player face is the Arena.','Built · evals')]
rb = open(P('rb_v2.html')).read()
if 'R180</b>' not in rb:
    i = rb.index('    <tr><td><b>R179</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-41"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-41">§41 · The recording that flickered, and one app (batch 23)</h3>
  <p>R180–R187. From a 44-second take recorded by the host (30 Sep, 02:17), frame by frame. <b>The flicker had three causes.</b> (1) The recorder switched to the compositor whenever the element capture sent no frame for 0.7 s, which happens whenever the program is still, and switched back on the next frame. The two sources framed the host camera differently (letterboxed on screen by an outranked CSS rule, full frame in the compositor), so the picture jumped. (2) The scorebug replayed its entrance, from invisible, every time its rows changed: a one-frame blink. (3) The tape strip was rebuilt ten times a second, restarting its crawl. <b>Also seen.</b> The considering pill (a leftover from the reconstructed-screen era) at the top; seat cards held on air for 15 s while a live camera was available; soft logos from a 720p take of a small on-screen monitor; Screen refused in a Reveal show with no clear reason. <b>Fixed</b> as R180–R186. <b>One app</b> (R187): the Producer is home; the Player face is the desk for seats and for a host on a phone, with the director running underneath.</p>
''' + a)
rb = rb.replace('<p><b>Batch 22 (plan).</b>', '<p><b>Batch 23.</b> A still program records with 0 source switches and 0 reversals at 1920 × 1080. <b>Batch 22 (plan).</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-7"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-7">V6.7 · Batch 23: the take stops flickering; one app</h3>
<p><b>Recorder</b> (<code>newshow_patch.py</code>): <code>recSwitch</code> chooses one source per take (<code>REC.sharp</code>: element capture at ≥ 1600 px, else the compositor), switches only on a real loss (track ended, <code>document.hidden</code>, hot zone off screen) and back on the first real frame after it (<code>REC.mode</code>, <code>REC.switches</code>). <code>COMP.W/H</code> 1920 × 1080; <code>videoBitsPerSecond</code> 10e6. <b>Overlay morph</b> (<code>ed-bx2.js</code> OVX.apply): only <code>zl3 zal zmo zcd zxp zxc</code> re-enter on new content; the strip is morphed, never rebuilt. <b>CSS</b>: <code>#hotzone #program video.progvid.cam{object-fit:cover}</code>; <code>#hotzone #v2cons{display:none}</code> (the compositors skip it too); <code>.floor-only</code> on Screen keys. <b>Director</b> (<code>ed-auto.js cut()</code>): no cut to a seat without a camera while <code>camStream</code> is live. <b>One app</b>: <code>AUTO.start()</code> runs wherever <code>#hotzone</code> exists and the device is not a seat; AIRBUS publishes on any host face; V6FACE picks the Player face for a host at ≤ 760 px unless <code>#producer</code>; SEAT.go always writes the face into the hash. Title: EarnDuel · V6. Arena V5 is kept as a build for its tests but no longer shipped.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R181' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The take and the one app (R180–R187) · pipeline rule.</b> A take is recorded from one source for its whole length, at 1080p, and never alternates. Standing graphics change in place; only new graphics enter. The director prefers a live picture. The director runs on the host’s device on any face, so a solo host on a phone is still directed; seats never run it.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R180'" not in b:
    b = b.replace("<li><b>Batch 22 (plan) · the Leaderboard and Identity API.</b>", "<li><b>Batch 23 · the take stops flickering; one app.</b> One source per take at 1080p; standing graphics change in place; the camera fills the frame; the considering pill retired; Screen says Open Floor only; the director prefers a live picture; the Producer is home (R180–R187, §41).</li>\n<li><b>Batch 22 (plan) · the Leaderboard and Identity API.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-40'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-41', '§41 · The recording that flickered, and one app') for r, t in [('R180', 'A standing graphic changes in place'), ('R181', 'The take never alternates'), ('R182', 'The take is 1080p'), ('R183', 'A camera fills the frame'), ('R184', 'The considering pill is retired'), ('R185', 'A Screen key says when it cannot work'), ('R186', 'The director prefers a live picture'), ('R187', 'One app, the Producer as home')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
