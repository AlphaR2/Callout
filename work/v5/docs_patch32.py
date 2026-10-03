import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
MEMO='https://claude.ai/code/artifact/34e3fc3f-7b40-4989-8206-b90785a4d5bb'
R = [('R207','Version 1 is non-custodial, and the raise is gated.','EarnDuel never takes custody of user funds and never places an order for a user. Version 1 copies are one-tap and signed by the viewer’s own wallet on the venue; leaders earn from prize pots and subscriptions. The pooled order and the 10% profit share return only through a licensed partner, market by market. The investment memo ($750K post-money SAFE, $7M cap, $300K at signing, $450K on four gates) is the source of truth for the ask; the Handbook Overview and Pitch mirror it. Bloomberg and κ are a framework, not data (ICE FY2025 $12.64B; Bloomberg $15B is an estimate).','Decided · pending founder confirmation')]
rb = open(P('rb_v2.html')).read()
if 'R207</b>' not in rb:
    i = rb.index('    <tr><td><b>R206</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R207' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.0 update · investment memo and non-custodial v1 (R207).</b> Written from a five-judge investor council (fact pack <code>inv/factpack.md</code>) as a Claude Doc: <a href="'+MEMO+'">EarnDuel: investment memo</a>. The Handbook Overview now leads with the raise and the desks framing; Pitch carries the ask, the four tranche-2 gates, council scores, the regulatory statement and a 16-slide outline (Why now, Old way vs EarnDuel, Every room is a desk, Regulatory design, Year-3 model, First 90 days, Council, The ask). Handbook v1.0, dated 30 Sep. <b>Build impact:</b> the copy flow ships user-signed; no pooled order or profit-share code runs in production until a licensed partner is named. Open for the founder: confirm non-custodial v1, the round terms, and free first show plus Pro paid from earnings.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R207' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Copy path in version 1 (R207).</b> The copy link in every clip and overlay opens a user-signed trade on the venue; the pipeline never holds funds and never submits an order for a viewer. The pooled-order stage stays specified but switched off until a licensed partner runs it.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R207'" not in b:
    b = b.replace("<li><b>Batch 29 · the ledger headline.</b>", "<li><b>Batch 30 · the raise.</b> Investment memo, non-custodial v1 (R207).</li>\n<li><b>Batch 29 · the ledger headline.</b>",1)
    i = b.index("('R206', 'The ledger headline')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R207', 'Non-custodial v1 and the gated raise')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
