import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R215', 'Go live opens the doors; the host rings the bell.', 'In V6 holding Go live put the show on air, started the contest clock and let the first bell follow on a timer, whether or not anyone had shared a screen. Now these are two moments. Go live opens the doors: on air, recording, the host’s camera on, and the contest clock waits (startedAt stays empty); this time is the pre-show. A doors bar sits under the on-air switch and lists every seat with what it still needs: Open Floor needs a camera and a shared screen, Reveal, Venues and Paper need a camera; simulated seats are ready and say so. Ring the bell unlocks when every seat is ready; Ring anyway starts without a late seat, which joins when its feed arrives. The bell runs a 15-second countdown on air, then round one, timed by the wall clock so a slow tab cannot delay it; Paper’s bout starts with round one. Close the doors takes the show off air with nothing started. Scheduled shows open the doors by themselves at the doors time (through the same Go live gate) and flag the first-bell time; the bell is always the host’s. Checked in all four formats.', 'Built · V7 (R215 checks)')]
rb = open(P('rb_v2.html')).read()
if 'R215</b>' not in rb:
    i = rb.index('    <tr><td><b>R214</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.6 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.6 update · doors and the bell (R215).</b> New <code>ed-doors.js</code>/<code>.css</code> (<code>DOORS7</code>: readiness per seat, <code>ring(force)</code>, <code>close()</code>, the doors bar, scheduled doors). <code>setLive(true)</code> no longer sets <code>CONTEST.startedAt</code> or plays the tape; <code>AIR.off</code> during the doors closes them; the on-air switch reads “Doors open”; Go live’s last step shows Ring the bell / Ring anyway and Close the doors. The V6 bridge gained <code>ui</code>, <code>field</code>, <code>feeds</code>, <code>screen</code>, <code>setLive</code>, <code>goLive</code>, <code>camOn</code>, <code>host</code>, <code>ring(cdMs)</code> and <code>bell()</code>; <code>window.__V3.GL()</code> exposes Go live’s state for scheduled shows. Open: real remote seats need the relay before their readiness is live (today the host’s seat is checked for real and simulated seats are ready).</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R215' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Doors, then the bell (R215) · listener rule.</b> Go live means on air with the doors open; the contest has not started until <code>startedAt</code> is set by the host’s bell. Listeners must treat “on air, startedAt empty” as the pre-show: no rounds, no trading, no scoring. The bell sets <code>startedAt</code> so round one begins 15 s later (wall clock).</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R215'" not in b:
    b = b.replace("<li><b>Batch 35 · the split in every format.</b>", "<li><b>Batch 36 · doors and the bell.</b> Go live opens the doors; the host rings the bell (R215).</li>\n<li><b>Batch 35 · the split in every format.</b>", 1)
    i = b.index("('R214', 'The split in Paper and Venues')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R215', 'Doors open, then the bell')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
