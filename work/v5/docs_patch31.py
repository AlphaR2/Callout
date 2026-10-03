import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R206','The ledger headline is always on the site.','A six-number strip under the landing-page nav: volume traded across all rooms, fees on Solana, rooms live, copies filled, paid to creators, traders on the board, each with its change. It reads GET /v1/ledger/totals (the sum of every desk from the fold). Marked “Preview figures” until launch; real totals replace them.','Built · landing page (preview data)')]
rb = open(P('rb_v2.html')).read()
if 'R206</b>' not in rb:
    i = rb.index('    <tr><td><b>R205</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R206' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V6.9 update · the ledger strip (R206).</b> <code>#ledger</code> in <code>lp_template.html</code>, directly under the nav; live HTML, not an image, so it can be wired to <code>GET /v1/ledger/totals</code> at launch. The figures are preview values and are labelled so. Page height 16,367 px.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R206' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The ledger totals (R206) · pipeline output.</b> Every desk’s volume, fees and copies roll up into one public total that the website headline reads.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R206'" not in b:
    b = b.replace("<li><b>Batch 28 · desks.</b>", "<li><b>Batch 29 · the ledger headline.</b> Six live totals under the nav (R206).</li>\n<li><b>Batch 28 · desks.</b>",1)
    i = b.index("('R205', 'Every room is a trading desk')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R206', 'The ledger headline')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
