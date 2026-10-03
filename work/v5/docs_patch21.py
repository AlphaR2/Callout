import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R160','Open Floor is a screen show.','One screen share: every Screen key (the layer dock, the rail, the utility bar, the player face) starts the same share, which asks for a window and refuses this tab and whole screens, so the Producer never films itself. In Open Floor a live screen is the program: sharing cuts to it, full frame, with the camera in the camera box and every overlay on top, and the director only cuts to a live screen (a cut elsewhere lands on it). Open Floor never airs the Reveal view: a seat with no live screen is a slate. Each source keeps its own video: the screen plays in the program, the camera in the stage video; the take records exactly that. On the player face the screen is the stage, as in the Arena.','Built · evals + recorded take')]
rb = open(P('rb_v2.html')).read()
if 'R160</b>' not in rb:
    i = rb.index('    <tr><td><b>R159</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-37"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-37">§37 · Open Floor shares a screen (batch 19)</h3>
  <p>R160. The host chose Open Floor, pressed Screen and still saw the Reveal view; the screen flickered and the take held nothing. <b>Why.</b> (1) There were two screen shares: the Producer’s published the screen as a feed that nothing displayed, and the program, cut to a seat, always drew the reconstructed order-flow chart; the other (the Arena’s) put the screen on the stage video, the same element the camera uses. (2) The Producer’s share accepted any surface, including the whole screen or this tab, so the Producer filmed itself inside itself: a hall of mirrors, which flickers. (3) The take films the program, which never contained the screen; the compositor drew the reconstruction, and its camera box read the stage video the other share had taken. (4) The director cut between seats’ reconstructions. <b>Fixed</b> as one rule: one share, a window only; in Open Floor the live screen is the program and the director only cuts to it; no reconstruction in Open Floor; the screen and the camera each in their own video.</p>
''' + a)
rb = rb.replace('<p><b>Batch 18.</b>', '<p><b>Batch 19.</b> Producer V5 240, V6 243 (player 226, seat 226); Venues Producer 255. A take with a shared window records the window full frame under the overlays. <b>Batch 18.</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-3"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-3">V6.3 · Batch 19: Open Floor shares a screen</h3>
<p><b>New module.</b> <code>ed-floorscreen.js</code> (Producer V5 and V6, after <code>ed-snap.js</code>): <code>SCREEN.toggle/stop</code> rewritten (no stage-video takeover on the producer face; publish as ME’s screen feed; cut the program to it in Open Floor); <code>captureScreen</code> and the UTIL <code>screen</code> entry route to <code>SCREEN</code>; <code>renderProgram</code> plays a live screen in a persistent <code>#progVid</code>, shows a slate for a seat with no screen in Open Floor, and falls back to the reconstruction only in Reveal; <code>FLOORSCREEN.route(seat)</code> is asked by the director’s <code>cut()</code> in Open Floor. <b>ed-bx2.js</b>: the compositor draws <code>#progVid</code> fitted to the frame. <b>ed-producer.css</b>: <code>.progvid</code>, <code>.progslate</code>.</p>
<p><b>Checks (FLOORSCREEN.evals).</b> One screen, a window only; in Open Floor a shared screen is the program and the take draws it; Open Floor never airs the Reveal view.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R160' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Open Floor (R160) · pipeline rule.</b> In Open Floor the program is a live screen: the host shares a window (never this tab or the whole screen), the program cuts to it full frame, the camera sits in the camera box, every overlay draws on top, and the director cuts only to a live screen. A seat with no screen is a slate; the Reveal view is never aired in Open Floor.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R160'" not in b:
    b = b.replace("<li><b>Batch 18 · the take carries the show.</b>", "<li><b>Batch 19 · Open Floor shares a screen.</b> One share, a window only; the live screen is the program; no Reveal view in Open Floor (R160, §37).</li>\n<li><b>Batch 18 · the take carries the show.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-36'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-37', '§37 · Open Floor shares a screen') for r, t in [('R160', 'Open Floor is a screen show')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
