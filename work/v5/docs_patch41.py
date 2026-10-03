import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R223', 'The host plays from the console.', 'The console is the host\'s desk too, so nothing reloads and the camera and shared screen stay up. Before the bell the host picks one of two seats. Playing: the My seat card on the console trades their own seat (the calls dealt in Reveal: open, back with the hold sheet, or pass; the trade ticket in Open Floor; the venue app on the stage in Venues; their own terminal in Paper), and every other seat reaches them as it reaches any seat (R11): positions, books, screens and standings on the broadcast delay (60 s in Open Floor, Venues and Paper; sealed until the flip in Reveal); a rival\'s live shared screen on the program monitor is veiled (outside the hot zone, so the take and the stream are untouched); the Integrity panel stays with producers; the auto-director cuts. Producing only: the host sees every seat live and their seat cannot trade. The choice locks at the bell, so nobody watches live and then trades. A producer link is unchanged: live view, never trades. The desk (Arena face) stays as the phone layout (Desk (phone)). Checked: a $500 call backed from the console in Reveal and recorded at the lock; a verified Open Floor fill from the ticket; rivals seen 60 s behind while playing; the veil on a rival\'s screen; the lock at the bell.', 'Built · V7 (R223 checks)')]
rb = open(P('rb_v2.html')).read()
if 'R223</b>' not in rb:
    i = rb.index('    <tr><td><b>R222</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'V7.9 update' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.9 update · the host plays from the console (R223).</b> New <code>ed-hostplay.js</code>/<code>.css</code> (HOSTPLAY: <code>mode</code> play | produce in <code>ed.hostplay.v1</code>, locked at the bell; <code>tFor(seat, t)</code> gives the time at which the host may see a seat; <code>rows()</code>; the My seat card <code>#v7Dock</code> under the watch card; the veil <code>#v7Veil</code>; R223 checks). Substitutions: <code>seatPending</code>, <code>seatJustActed</code>, <code>seatView</code>, <code>drawSeatScreen</code> and <code>seatBandHTML</code> read <code>HOSTPLAY.tFor</code>; every <code>rows || standingsLive(UI.t)</code> reads the delayed room rows while the host plays; the Integrity panel closes; <code>rights().trade</code> is false for a producing-only host. Bridge: <code>hp</code> (time, delay, me, rows, program, ticket, book, calls, reveal, back, pass), <code>autoMode</code>, <code>rightsNow</code>; <code>window.__V3.AUTO()</code>; PAPERV7 gained <code>openTerm</code>/<code>closeTerm</code>. The face switch reads Console | Desk (phone). Tests: <code>t_hp.py</code>, <code>t_hp4.py</code> (back a Reveal call from the console), <code>t_hp6.py</code> (Open Floor fill, the veil). Open: on-air graphics that read the live tape are not delayed for a playing host in Reveal (they show nothing a seat cannot see there); a playing host who also needs the live integrity view should hand it to a co-producer link.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R223' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The playing host (R223) · listener rule.</b> A host who plays is a seat: every listener on the console that shows another seat reads it at <code>HOSTPLAY.tFor(seat, t)</code> (the broadcast delay), and the auto-director cuts. A host who produces only sees everything live and cannot trade. The choice locks at the bell.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R223'" not in b:
    b = b.replace("<li><b>Batch 38 · the take, one setup, the watch link.</b>", "<li><b>Batch 39 · the host plays from the console.</b> R223.</li>\n<li><b>Batch 38 · the take, one setup, the watch link.</b>", 1)
    i = b.index("('R222', 'The watch link')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R223', 'The host plays from the console')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
