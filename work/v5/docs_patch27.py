import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R200','The mark is drawn exactly, everywhere.','The EarnDuel mark’s 8px stroke is clipped to its inner disc. Any page that inlines the mark more than once gives each copy its own clip; a missing clip spills a dark edge past the teeth of the E.','Built · landing page'),
     ('R201','We sell outcomes, counted from the product.','Public pages lead with what a show delivers (1 full 1080p show, 1 recap reel, ~10 highlights, ~50 clips in 5 formats, a copy badge on each, A/B thumbnails, 5 invites per seat, a champion card). Counts come from the clip desk’s moment kinds × its 5 formats and are labelled as typical.','Built · landing page'),
     ('R202','Venues have their own pitch.','Venues and exchanges get a full section: their app on stage, auditable attribution, their brand in every graphic, volume that isn’t wash; about $25 per funded trader, $4,900 a month, $1,500 pilot.','Built · landing page')]
rb = open(P('rb_v2.html')).read()
if 'R200</b>' not in rb:
    i = rb.index('    <tr><td><b>R199</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-43"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-43">§43 · The landing page: outcomes, venues and the exact mark</h3>
  <p>R200–R202. The landing page (a Design artifact, desktop 1440 wide) now opens its value on deliverables rather than features: “One stream in. A week of content out.” Feature cards lead with the outcome and name the feature underneath. Venues get their own section before the cost graphic, and the pricing band links to it. The mark on the page matches the app exactly, with each copy carrying its own clip. Deliverable counts are typical for an hour-long show and are labelled as such on the page.</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-9"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-9">V6.9 · Landing page (go-to-market)</h3>
<p>Source: <code>gen_lp.py</code> + <code>lp_template.html</code> ([[TOKEN]] substitution) write <code>lp/project/Main.dc.html</code> and <code>canvas.json</code>; the board height in <code>canvas.json</code> must match the page height (11,074 px today). Sections: hero, proof, the stack, how it works, <b>what every show gives you</b> (deliverables, R201), outcome-led features, creator earnings, <b>venues</b> (R202), cost, comparison, pricing, trust, close. The mark helper <code>MK()</code> gives each inline copy its own clip (R200). Open: a phone-width artboard; pricing may change to a free first show and “Pro paid from earnings” if approved.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R201' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Deliverables per show (R201) · pipeline output.</b> What the landing page promises is what the pipeline produces at the final bell: the 1080p take, a recap reel, the highlight moments the clip desk marks (big fill, stop, knockout, lead change, card flip, copy wave, session end, round ready, recap), each rendered in 16:9, 9:16, 1:1, 4:5 and watch with a copy badge, the contest thumbnail, the per-seat invite kit and the champion card. If the pipeline changes any of these, the page changes with it.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R200'" not in b:
    b = b.replace("<li><b>Batch 24 (design) · overlay sequencing.</b>", "<li><b>Batch 25 · landing page.</b> Outcomes and deliverables first, a full venues section, the exact mark (R200–R202, §43).</li>\n<li><b>Batch 24 (design) · overlay sequencing.</b>",1)
    i = b.index("IDX += [(r, t, '#v2-42'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R200', 'The mark is drawn exactly'), ('R201', 'We sell outcomes'), ('R202', 'Venues have their own pitch')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
