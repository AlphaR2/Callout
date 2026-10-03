import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R231', 'The rail: the side pane folds into four icons.', 'Like Reels and Stories, the console has a vertical stack of icons on the right edge, on the desktop and on the phone, and the stage takes the width the side pane used. Each icon opens its section in a bottom sheet: Show (the contest header and clock, Go live, the doors and Ring the bell, the face switch), Watch (the watch link card), Seats (My seat and the test seat) and Director (Director, Room, Social, Integrity, Sponsors, Seats, Motion, Clips, Show kit and Ledger). One sheet is open at a time; tapping outside, the close button, Escape or a downward drag closes it, and a short drag springs back. The icons carry live state: Show reads the clock, then Ring (pulsing amber) when the doors are open, then the 15-second countdown; Seats shows Cam on or Test on; Director shows Auto or Manual; Watch shows Live. Motion follows EarnDuel Motion (in 420 ms ease enter, out 240 ms ease exit, contents staggered 40 ms); reduced motion is a 120 ms fade. A full-screen console sheet (contest setup, More) closes the open sheet and hides the rail. The alert queue (L5) is retired from the console; the auto-director still fires alerts on air.', 'Built · V7 (t_rail.py, t_rail2.py)')]
rb = open(P('rb_v2.html')).read()
if 'R231</b>' not in rb:
    i = rb.index('    <tr><td><b>R230</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.13 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'
    ho = ho.replace(a, '<p><b>V7.13 update · the rail (R231).</b> New files: <code>ed-rail.js</code>/<code>.css</code> (RAIL7: <code>open(k)</code>, <code>close()</code>, <code>slot(k)</code> for k in show, watch, seats, director; <code>isOn()</code>; rail <code>#v7Rail</code>, scrim <code>#v7RailScrim</code>, sheets <code>#r7s-show|watch|seats|director</code> with bodies <code>.r7-body</code>; all appended inside <code>#pd</code> so <code>#pd</code>-scoped styles still apply). Body classes: <code>v7-rail</code> (on the host console), <code>r7-open</code> (a sheet is up). Placement: <code>#pdSess</code> is the Show sheet body (DOORS7 and SEAT keep their anchors); <code>#pdTabs</code> and <code>#pdPanel</code> move to Director; WATCH7.placeCard, HOSTPLAY.place and TESTSEAT.placeCard ask <code>RAIL7.slot()</code> first; PHONE7 no longer stacks the session card when the rail is on. <code>#pdAlerts</code> and <code>.rcol</code> are hidden. Substitution: the landscape stage height ignores the session card when the rail is on. Evals: three R231 checks (300 on the console). Tests: <code>t_rail.py</code> (open each sheet, tap outside, Escape, drag to close, a short drag springs back, desktop and phone) and <code>t_rail2.py</code> (New contest, Go live from the Show sheet, Ring from the sheet, round one, the Director sheet); <code>t_e2e2.py</code> and <code>t_e2e2c.py</code> now open the Show and Seats sheets as a host would.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R231'" not in b:
    b = b.replace("<li><b>Batch 42 · the watch player, New contest, the test seat, the phone console.</b>", "<li><b>Batch 43 · the rail.</b> R231: the side pane folds into four icons with bottom sheets.</li>\n<li><b>Batch 42 · the watch player, New contest, the test seat, the phone console.</b>", 1)
    i = b.index("('R230', 'The phone console follows the desktop')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R231', 'The rail: the side pane folds into four icons')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
ap = open(P('ap_body.html')).read()
if 'R231' not in ap:
    a = '<p><b>Show lifecycle.</b>'
    ap = ap.replace(a, '<p><b>The rail (R231).</b> The console\'s side pane is four icons on the right edge (Show, Watch, Seats, Director), each opening a bottom sheet; Go live and Ring the bell are in Show, and the Show icon pulses Ring when the doors are open. The alert queue (L5) is retired from the console.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
