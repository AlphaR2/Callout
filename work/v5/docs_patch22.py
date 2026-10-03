import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R161','The pre-show is set like the round and the break.','Go Live → Show has a PRE-SHOW drum (None, 1, 2, 3, 5, 10, 15 min) beside FIELD, ROUND and BREAK. It writes the contest’s pre-show length; the run of show, the timeline strip and the Instant-start line all follow it, and None removes the pre-show so the first round starts on the bell.','Built · evals'),
     ('R162','Only Go Live ends the take.','At go-live the recorder films this tab, and Chrome shows its own “Sharing this tab · Stop sharing” bar for that capture, separate from the Open Floor window share. Pressing it used to end the take and the show. Now the take carries on (the compositor draws the program into it) and a notice says so; only swiping Go Live back ends the show and the take.','Built · evals + recorded take')]
rb = open(P('rb_v2.html')).read()
if 'R161</b>' not in rb:
    i = rb.index('    <tr><td><b>R160</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-38"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-38">§38 · The pre-show length, and who ends the show (batch 20)</h3>
  <p>R161. The round and the break had drums; the pre-show was fixed at 5 minutes. It now has its own drum (None to 15 min) and the run of show is built from it.</p>
  <p>R162. Pressing Chrome’s “Stop sharing” ended the live. <b>Why.</b> To record, the Producer films its own tab (<code>getDisplayMedia</code>, current tab). Chrome shows a “Stop sharing” bar for that capture, which is easy to take for the Open Floor screen share. The recorder treated the capture ending as the end of the take and stopped it, so the show looked over. <b>Fixed.</b> The capture ending is not the end of the show: the take switches to the compositor and carries on, and a notice says so. Go Live, swiped back, is the only control that ends the show and the take. Stopping the Open Floor window share only hands the program back.</p>
''' + a)
rb = rb.replace('<p><b>Batch 19.</b>', '<p><b>Batch 20.</b> Producer V5 241, V6 244 (player 227, seat 227); Arena 134; Spectator 71. Stop sharing mid-show: the take continues and Go Live ends it. <b>Batch 19.</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-4"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-4">V6.4 · Batch 20: pre-show drum; only Go Live ends the take</h3>
<p><b>golive.js</b>: DRUMS gains <code>{k:'pre', lab:'PRE-SHOW', vals:[0,1,2,3,5,10,15]}</code>, short labels in minutes, and the Instant-start copy reads the pre-show. <b>ed-glue.js / ed-pglue.js</b>: <code>env.get/set('pre')</code> read and write <code>CONTEST.preshowMin</code> (the schedule already used it). <b>golive.css</b>: five-column drum grid, labels on one line. <b>newshow_patch.py</b>: the element-capture track’s <code>ended</code> no longer calls <code>recStop()</code>; <code>recSwitch</code> falls back to the compositor and a notice says the take carries on. <code>setLive(false)</code> is the only path to <code>recStop</code>.</p>
<p><b>Checks.</b> GL.evals “R161 · the pre-show length is set like the round and the break”; SNAP.evals “R162 · only Go Live ends the take”. Recorded test: stop the tab capture mid-show → still live and recording (compositor); Go Live off → one take.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R162' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Pre-show and ending (R161, R162) · pipeline rule.</b> The pre-show length is set on its own drum (None to 15 min) and the run of show follows it. Go Live starts and ends the show; nothing else does. If the browser stops filming the tab (Chrome’s Stop sharing), the take carries on through the compositor.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R161'" not in b:
    b = b.replace("<li><b>Batch 19 · Open Floor shares a screen.</b>", "<li><b>Batch 20 · pre-show drum; only Go Live ends the take.</b> A PRE-SHOW drum sets the pre-show; Chrome’s Stop sharing no longer ends the show (R161–R162, §38).</li>\n<li><b>Batch 19 · Open Floor shares a screen.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-37'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-38', '§38 · Pre-show length, and who ends the show') for r, t in [('R161', 'The pre-show is set like the round and the break'), ('R162', 'Only Go Live ends the take')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
