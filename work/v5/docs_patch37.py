import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R214', 'Paper and Venues use the split too: the app is the trader’s screen.', 'In Paper and Venues the app took the whole stage and the trader’s camera was hidden under it, while the take drew the camera full frame: the screen and the recording disagreed. Now the app (the Paper board; the venue’s trading app) sits in the 16:9 tile and the trader’s camera in the 2:3 tile beside it, on screen and in the take. The camera tile shows the seat on the program when it has a live camera, otherwise yours (Paper) or that seat’s initials (Venues). Placed by style rules; the script measures sizes and swaps the camera source only when the person on air changes (R213). In Paper the take draws the board’s own chart canvas, the market and the standings, and no V6 graphic (V6’s scorebug reads V6’s seats, not Paper’s). In Venues the take draws a labelled venue card in the screen tile, because a browser cannot copy another site’s app into a recording; EarnDuel’s graphics stay on top. Reveal is unchanged: a trader on air fills the frame (R167). Checked: all four formats; in Paper 8 s of frames with 0 layout changes and the camera playing.', 'Built · V7 (R214 checks)')]
rb = open(P('rb_v2.html')).read()
if 'R214</b>' not in rb:
    i = rb.index('    <tr><td><b>R213</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.5 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.5 update · the split in every format (R214).</b> New <code>ed-stagesplit.js</code> (the camera tile <code>#v7Cam</code>, the size variables, and the take’s split for Paper and Venues). The V6 bridge gained <code>prog()</code>, <code>cam()</code> and <code>seatCam(id)</code>; the BX2 renderer calls <code>STAGESPLIT.draw</code> before its own program, and in Paper returns before V6’s graphics. Which format shows what: Open Floor, the trader’s shared window beside their camera; Paper, the Paper board beside the camera; Venues, the venue app beside the seat on air; Reveal, the trader full frame. Open: the take in Venues shows a venue card, not the app itself (browser rule); the Paper camera is the host’s, since Paper seats have no cameras yet.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R214' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The split in Paper and Venues (R214) · output rule.</b> When an app holds the stage (the Paper board, a venue’s app), the program is the app at 16:9 beside the trader’s camera at 2:3, on screen and in the take; in Paper the take carries no V6 graphic.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R214'" not in b:
    b = b.replace("<li><b>Batch 34 · no flicker.</b>", "<li><b>Batch 35 · the split in every format.</b> Paper and Venues (R214).</li>\n<li><b>Batch 34 · no flicker.</b>", 1)
    i = b.index("('R213', 'The split never flickers')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R214', 'The split in Paper and Venues')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
