import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
SP = 'https://claude.ai/artifact/XGvdyYgQAaLRM1a67tLFAz'; SS = 'https://claude.ai/artifact/K8NnWRzRHKbPQhWvzDwr6c'; BX = 'https://claude.ai/artifact/D4331TDH7v5iyQjzfr4fsg'
R = [('R128','A paid show has a prize pot.'),('R129','No pot, no bell.'),('R130','Paid by skill, never by chance.'),('R131','Entry stays free.'),('R132','Winners are cleared before they are paid.'),('R133','Prizes are paid in USDC.'),('R134','The sponsor is named, and the risk is said.')]
rb = open(P('rb_v2.html')).read()
if 'R128</b>' not in rb:
    i = rb.index('    <tr><td><b>R127</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> Specified, not yet built: see the spec.</td><td><a href="%s#s5">Sponsorship spec §5</a></td></tr>\n' % (a, b, SS) for a, b in R) + rb[j:]
if 'id="v2-29"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-29">§29 · Sponsorship and the prize pot (specified)</h3>
  <p>A Paid show has a prize pot from a tier ($5K, $10K, $15K, $20K, $50K), escrowed onchain in USDC before the bell, paid by EarnDuel Score and never by chance, with free entry and cleared winners (R128–R134). The <a href="''' + SP + '''">Sponsorship desk</a> prices each tier (package $14K–$95K, 36–53% to the pot) and lists 14 legal and compliance flags; the <a href="''' + SS + '''">spec</a> holds the rules, data model, escrow flow, Go live integration and evals SP-01 to SP-06. The rules are specified and not yet wired into the apps.</p>
  <p>The strategy note <a href="''' + BX + '''">If Bloomberg were an exchange</a> ranks 19 listed and onchain venues on a six-part rubric and sets the EarnDuel coefficient κ (value as a multiple of the venue median, 7.2×).</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-spons"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-spons">V5.15 · Sponsorship and the prize pot (specified, batch 11)</h3>
<p>New documents: the <a href="''' + SP + '''">Sponsorship desk</a> (an interactive pricing page: tiers, package split, payouts, how other competitions run pots, legal flags), the <a href="''' + SS + '''">Sponsorship and prize pot spec</a> (R128–R134, the <code>Sponsorship</code> record, the escrow flow, evals SP-01 to SP-06) and the strategy note <a href="''' + BX + '''">If Bloomberg were an exchange</a>.</p>
<p><b>To build next:</b> a Pot drum in Go live step 1 for Paid shows; step 3’s funding bar reading an escrow balance; the R129 gate (“ESCROW $X OF $POT”); pre-flight rows; the sponsor tab showing the pot; SP-01 to SP-06. Before real money: an audited Solana escrow with a multisig release, a KYC and screening vendor, and counsel in Nigeria, the UK, the EU and the US.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
print('ok')
