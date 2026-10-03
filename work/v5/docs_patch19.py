import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R155','One app, three faces.','Producer V6 is the Producer and the Arena as one app. The default link is the host’s Producer face; <code>#play</code> is the host’s Player face (the Arena, air control included, every Arena check passing); <code>#seat</code> or a seat link is a player who is not the host: the same player face, and going live, cutting the program, recording and setting up are refused, not merely hidden. The host switches faces from the session card. V5 and the Arena stay as the baseline until V6 replaces them.','Built · evals + 133/133 Arena checks in V6'),
     ('R156','The Producer has the room.','The Arena’s accordion leaderboard is a tab in the Producer’s right rail (Room): one row per seat, ranked by EarnDuel Score; a tap opens the seat (camera, proof strip, the card they hold, copy capacity) and a second tap closes it. The same rows and state the players see.','Built · eval')]
rb = open(P('rb_v2.html')).read()
if 'R155</b>' not in rb:
    i = rb.index('    <tr><td><b>R154</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-35"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-35">§35 · Producer V6: the Arena folds in (stage 1–3)</h3>
  <p>R155–R156. Decided 28 Sep: the Producer is the creators’ app and the Spectator the copy traders’; the Arena’s job (a player’s cockpit) moves into the Producer as a face, and the Arena retires once V6 passes every Arena check. <b>Done:</b> one build with three faces (producer · play · seat); rights enforced for seats; the Arena’s own patches carried (the hand of three, the consent sheet, the FILLED/PASSED/EXPIRED stamps, the crawl); the Arena’s bracket checks carried; the Room tab in the Producer. <b>Parity:</b> all 133 Arena checks pass on V6’s player face. <b>Found on the way:</b> a venue check crashed when a contest’s tape carried a different market set; fixed. <b>Still to do:</b> a seat link cannot yet seat a guest at another person’s contest (it needs the contest service to write the seat); the Spectator’s “Who to copy” keeps its own rows for now; then the Arena is retired.</p>
''' + a)
rb = rb.replace('<p><b>Batch 16.</b>', '<p><b>Batch 17 (V6).</b> Producer V6: producer face 233 (234 sideways), player face 216 live (217 sideways) including all 133 Arena checks, seat face 216 live. V5, the Arena and the Spectator unchanged in count. <b>Batch 16.</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-1"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-1">V6.1 · Producer V6: one app, three faces</h3>
<p><b>Build.</b> <code>build_producer6.py</code> runs V5’s build transformed, so every V5 patch lands in V6. Adds: <code>arena_face.py</code> (the Arena build’s script and markup patches), <code>_ed_face.css</code> (the Arena sheet’s <code>body.ed</code> rules, generated), <code>ed-seat.js/.css</code> (faces, rights, the switch, face-aware evals), and a post-pass that scopes the base’s <code>body.v2 / body.producer / body.v3</code> rules to <code>:where(:not(.ed))</code> (zero specificity, so the Producer face’s cascade is unchanged). Output <code>producer-v6.html</code>.</p>
<p><b>Faces.</b> <code>V6FACE</code> is decided before boot: default → PED; <code>#play</code> → ED as host; <code>#seat</code> → joins the first open contest as a seat (ED, rights: no setLive, setProgram, recStart). The tail builds one frame; AUTO runs only on the producer face. Checks that describe another face are reported as “PRODUCER FACE ONLY” / “HOST ONLY”, never dropped.</p>
<p><b>Room tab (R156).</b> <code>ED.boardHTML</code>, <code>ED.accTap</code>, <code>ED.accAct</code>; PED tab <code>room</code>; the tab bar scrolls sideways. V5 gets the Room tab too (shared modules).</p>
<p><b>Open.</b> Seat join across contests needs the contest service; Spectator “Who to copy” rows; retire the Arena build once V6 is adopted.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R155' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Faces (R155).</b> Producer V6 runs the host’s producer face, the host’s player face and a seat’s face from one file; only the producer face runs the director, and only the host can go live, cut or record. <b>The room (R156).</b> The Producer’s rail carries the players’ accordion leaderboard.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R155'" not in b:
    b = b.replace("<li><b>Batch 16 · the voice, the wrist and the take.</b>", "<li><b>Batch 17 · Producer V6.</b> The Arena folds into the Producer: three faces, seats’ rights enforced, all 133 Arena checks passing on V6 (R155); the Room tab (R156, §35).</li>\n<li><b>Batch 16 · the voice, the wrist and the take.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-34'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-35', '§35 · Producer V6') for r, t in [('R155', 'One app, three faces'), ('R156', 'The Producer has the room')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
