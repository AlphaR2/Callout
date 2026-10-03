import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R224', 'The watch link is live.', 'The watch page used to know only what its link carried (the scheduled bell), so an instant show read "soon" forever, and opening the link from the app booted the whole console underneath, which restored the host setup and asked for the camera. Now a watch link opens a viewer, never a host (WATCHMODE: no camera, no setup restore, no doors, no ledger writes, no hostplay). The console tells the watch page what is happening every second: doors open, the bell and its countdown, live, finished, and the standings on the broadcast delay. On the same computer the program picture itself goes to the watch page peer to peer (WebRTC, signalled over a BroadcastChannel with a storage fallback), from the compositor that draws the take. People on other devices get the picture once stream-out (WHIP) and a playback URL are set; the live state reaches them when the contest service carries it. Checked: two tabs, the watch page went from DOORS OPEN to the bell countdown to LIVE with the picture playing and the standings shown, in both the in-app link and the standalone page, with no camera request.', 'Built · V7 (two-tab test)'),
 ('R225', 'A minimal console on auto.', 'While the director is on Auto or Assist, the console hides what only a manual director uses: the source strip (multiview and Take), the On air now column and the L1 to L4 layer keys. The program monitor takes the space. Camera, Mic, Screen, Record and Settings stay. Choosing Manual in the Director panel brings them all back. Nothing is removed from the page, so cuts, graphics, the take and every check keep working.', 'Built · V7')]
rb = open(P('rb_v2.html')).read()
if 'R225</b>' not in rb:
    i = rb.index('    <tr><td><b>R223</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.10 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'
    ho = ho.replace(a, '<p><b>V7.10 update · the live watch link, a minimal console (R224, R225).</b> <code>ed-watch.js</code> gained the live link: the console posts <code>{t:"state"}</code> every second on BroadcastChannel <code>ed-watch-live</code> (and <code>localStorage ed.watch.msg</code> / <code>ed.watch.live.&lt;id&gt;</code>); the viewer sends <code>hello</code>, the console answers with a WebRTC offer carrying the compositor canvas, the viewer answers. <code>WATCHMODE</code> (in the head, from <code>#watch=</code>) stops SETUP7, FACE7, DOORS7, LEDGER7, INVITES, HOSTPLAY and <code>toggleCam</code> in a viewer. New <code>ed-minimal.css</code>: <code>#pdSrc</code>, <code>#pdOnAir</code> and the L1–L4 dock keys show only with <code>body.v7-manual</code>, which HOSTPLAY sets from the director\'s mode. Tests: <code>t_wlive.py</code>, <code>t_wlive2.py</code>, <code>t_min.py</code>. Open: other devices need WHIP stream-out and a contest service for the live state.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R224' not in ap:
    a = '<p><b>Show lifecycle.</b>'
    ap = ap.replace(a, '<p><b>The watch page is a listener (R224).</b> It reads the console\'s state (doors, bell, live, finished, delayed standings) and the program picture; it never asks for a camera or acts as a host. <b>Minimal console (R225):</b> manual-only controls appear only when the director is on Manual.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R225'" not in b:
    b = b.replace("<li><b>Batch 39 · the host plays from the console.</b>", "<li><b>Batch 40 · the live watch link, a minimal console.</b> R224, R225.</li>\n<li><b>Batch 39 · the host plays from the console.</b>", 1)
    i = b.index("('R223', 'The host plays from the console')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R224', 'The watch link is live'), ('R225', 'A minimal console on auto')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
