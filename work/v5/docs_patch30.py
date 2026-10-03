import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R205','Every room is a trading desk.','A room’s members’ linked wallets form its watch registry; the fold rolls counted trades up into desk_pnl (realized + unrealized), desk_volume (notional, wash-filtered) and desk_fees (Solana network fees at block-time USD plus signed venue fees). One wallet counts for one desk at a time. Desk board ranks by any of the three; every row returns all three. Spec: Leaderboard &amp; Identity API §9.1; pitch: landing page “Every room is a trading desk”.','Planned · spec + landing page')]
rb = open(P('rb_v2.html')).read()
if 'R205</b>' not in rb:
    i = rb.index('    <tr><td><b>R204</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'R205 ·' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '  <p><b>R205 · desks.</b> The landing page gains “Every room is a trading desk” (between “Why creators switch” and the venues section, nav link “Desks”), with a Figma-designed desk card and desk board. The Leaderboard &amp; Identity API gains §9.1 with the three desk measures, opt-in membership and the <code>/v1/desks</code> endpoints.</p>\n' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R205' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V6.9 update · desks (R205).</b> Figma frame 220:5960 (“LP · Every room is a trading desk”, 1200 × 640) on the same page as the value graphic; exported at 2× to <code>fig/desks.b64</code> and inserted as <code>[[DESKS]]</code>. Build work: a <code>desk_id</code> on the watch registry, the three desk measures in the fold, and <code>GET /v1/desks/{id}</code>, <code>/standings</code> and <code>/board</code>. Landing page height 16,254 px.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R205' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Desks (R205) · pipeline input.</b> A room is a desk: the same ledger and fold that run a contest also roll members’ counted trades into desk P&amp;L, volume and fees on Solana. The auto-producer can read the desk board for storylines (room against room) exactly as it reads a contest board.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R205'" not in b:
    b = b.replace("<li><b>Batch 27 · the old way vs EarnDuel.</b>", "<li><b>Batch 28 · desks.</b> Every room is a trading desk: desk P&amp;L, volume and fees on Solana (R205).</li>\n<li><b>Batch 27 · the old way vs EarnDuel.</b>",1)
    i = b.index("('R204', 'The old way vs EarnDuel')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R205', 'Every room is a trading desk')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
