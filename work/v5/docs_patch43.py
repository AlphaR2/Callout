import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R226', 'The camera waits for Go live; the bell always has its place.', 'Opening the file asked for the camera: the saved host setup (R221) turned the camera back on at load. Now the setup brings the camera back only after a face switch (the Console and Desk rebuild, within a minute); otherwise the camera is asked for at Go live, when the host goes on air. Before Go live, the doors panel under the on-air switch shows the bell waiting ("Go live first: it opens the doors. Ring the bell appears here when you are on air"), so the bell never seems to have gone. Checked end to end through the real buttons in Open Floor, Reveal, Paper and Venues: open (no camera request), Go live sheet, one-tap fixes, hold to go live (camera asked), doors, Ring the bell, the 15-second countdown, round one, a trade from the console (Open Floor; a backed call in Reveal), the end; plus the watch page (doors, countdown, live picture at 1080p, standings), the face switch and the flicker harness.', 'Built · V7 (t_e2e.py, four formats)')]
rb = open(P('rb_v2.html')).read()
if 'R226</b>' not in rb:
    i = rb.index('    <tr><td><b>R225</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.11 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'
    ho = ho.replace(a, '<p><b>V7.11 update · the camera waits for Go live (R226).</b> SETUP7 turns the camera on only when <code>sessionStorage ed.v7.switch</code> is under a minute old (set by the face switch); DOORS7 paints a waiting bell (<code>#v7Doors.pre</code>) before Go live. The release test is now <code>t_e2e.py FORMAT</code>: it opens the file as a returning host, counts camera requests, walks the Go live sheet with its one-tap fixes, holds, rings, waits for round one, trades, ends, and reads the Ledger. Run it for floor, reveal, paper and canvas (canvas with a linked venue account) before every release.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R226'" not in b:
    b = b.replace("<li><b>Batch 40 · the live watch link, a minimal console.</b>", "<li><b>Batch 41 · the camera waits for Go live.</b> R226, and an end-to-end release test.</li>\n<li><b>Batch 40 · the live watch link, a minimal console.</b>", 1)
    i = b.index("('R225', 'A minimal console on auto')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R226', 'The camera waits for Go live')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
ap = open(P('ap_body.html')).read()
if 'R226' not in ap:
    a = '<p><b>Show lifecycle.</b>'
    ap = ap.replace(a, '<p><b>Release check (R226).</b> No release ships until the end-to-end walk passes in all four formats: open with no camera request, Go live, doors, bell, round one, a trade, the end.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
