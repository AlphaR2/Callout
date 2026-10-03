import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R204','The value prop is one picture, right under the hero.','“The old way vs EarnDuel”: the old way is a tangle of 13 tools, hires and middlemen (≈ $6,657 a month) ending in one video “when the editor delivers”; the EarnDuel way is your stream (camera, screen, trades) into one record, 47 graphics at its centre ringed by the 12 jobs it does, branching out to finished deliverables (full video, recap reel, ~50 clips in 5 formats, A/B thumbnails, copy badges, 8 invite pieces per seat) for $99 a month. The deliverable frames are real captures.','Built · landing page')]
rb = open(P('rb_v2.html')).read()
if 'R204</b>' not in rb:
    i = rb.index('    <tr><td><b>R203</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'R204 ·' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '  <p><b>R204 · the old way vs EarnDuel.</b> One full-width graphic sits directly under the hero, so the whole pitch reads before any scrolling past the fold. The seat screenshot was retaken with passes in flight (7 sent, 4 claimed).</p>\n' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R204' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V6.9 update · the funnel graphic (R204).</b> <code>gen_funnel.py</code> draws <code>funnel.svg</code> (1200 × 1010) from the cost stack, the job icons and small real captures; <code>gen_lp.py</code> inserts it as <code>[[FUNNEL]]</code>. The seat shot comes from <code>t_seat2.py</code> (passes 7 sent, 4 claimed; the prototype “simulated” tag is left out of the marketing shot only). Page height is 15,514 px. The Design editor resets <code>project/canvas.json</code> itself, so only publish <code>Main.dc.html</code>, <code>project/Main.dc.html</code> and the root <code>canvas.json</code>.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R204' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>One record in, finished work out (R204) · pipeline shape.</b> The landing page’s hero graphic is this pipeline drawn for a buyer: inputs (camera, screen, trades) → the record (47 graphics, 12 automated jobs) → the take, recap, clips in 5 formats, thumbnails, copy badges and the invite kit.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R204'" not in b:
    b = b.replace("<li><b>Batch 26 · deliverable heroes.</b>", "<li><b>Batch 27 · the old way vs EarnDuel.</b> One hero graphic under the hero: the tangle, the record, the deliverables (R204).</li>\n<li><b>Batch 26 · deliverable heroes.</b>",1)
    i = b.index("('R203', 'Deliverable heroes')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R204', 'The old way vs EarnDuel')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
