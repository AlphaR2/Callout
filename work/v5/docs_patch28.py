import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R203','Each headline deliverable gets its own hero, with a count and the real picture.','On the landing page: 47 on-air graphics (12 standing, 11 lower thirds, 17 moments, 7 alerts), 8 invite-kit pieces per seat (137 for a 16-seat bracket), and seat management for up to 16 seats. Every image is captured from the app (overlay frames from the Producer, artworks from KIT.render, the field from Go live), never drawn by hand.','Built · landing page')]
rb = open(P('rb_v2.html')).read()
if 'R203</b>' not in rb:
    i = rb.index('    <tr><td><b>R202</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'R203 ·' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <p><b>R203 · deliverable heroes.</b> Three full-width sections follow “What every show gives you”: <b>47</b> broadcast graphics drawn into the video (champion, versus, results, new-leader alert, podium shown); <b>8</b> invite-kit pieces per seat (boarding pass, wallet pass, story, email, feed post, player credential, seat placard shown; 137 for a 16-seat bracket = 16 × 8 + 9 show pieces); <b>16</b> seats run from one screen (send a pass, three ways to fill, camera-and-mic check with Nudge, open seats flagged, bracket cut from who sat). If the overlay library or the kit changes, the counts and pictures change with it.</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R203' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<p><b>V6.9 update · deliverable heroes (R203).</b> Images come from <code>t_ovshots.py</code> (overlays → <code>ovshots/</code>), <code>t_kit.py</code> (KIT artworks → <code>kitshots/</code>) and <code>t_seat.py</code> (Go live → <code>seatshots/</code>); they are encoded into <code>lp_imgs.json</code> and substituted as <code>[[IMG_…]]</code> tokens (token names must be letters, digits and underscores). The page is now 14,144 px tall; the Design editor keeps its own copy in <code>project/</code>, so publish both <code>Main.dc.html</code> and <code>project/Main.dc.html</code> and set the board height in both canvas files.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R203' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Deliverable heroes (R203) · pipeline output.</b> The landing page counts what the pipeline hands over: 47 graphics that the compositor draws into the 1080p take and every clip, 8 KIT pieces per seat made at invite time, and the seat flow from Send a pass to the cut bracket.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R203'" not in b:
    b = b.replace("<li><b>Batch 25 · landing page.</b>", "<li><b>Batch 26 · deliverable heroes.</b> 47 graphics, 8 invite pieces per seat, 16 seats from one screen, each with real captures (R203).</li>\n<li><b>Batch 25 · landing page.</b>",1)
    i = b.index("IDX += [(r, t, '#v2-43'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R203', 'Deliverable heroes')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
