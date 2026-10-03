import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
DOC='https://claude.ai/artifact/9TWutpY2eYaJCheijRqtC3'
R = [('R208','Paper is the shared engine and the qualifier tier, not a headline format.','A Paper seat trades a paper balance on EarnDuel’s own terminal against mirrored real prices (crypto perps only, the sponsoring venue’s feed with written permission). Fills walk the recorded order book at the worse of arrival and arrival + 250–500 ms and pay the real taker fee; limits fill only on a trade-through; size capped at a share of visible depth; trading freezes when the feed is older than about 1 s. House rules run inside the engine (15% lock, bells, flat at close). Free entry only: no paid challenges, resets or upgrades; fixed sponsor prizes. Every Paper surface is labelled SIMULATED; viewer mirroring is display only. Top finishers graduate to funded seats in Venues or real bouts. The same engine settles Reveal. Paper shows never count toward the investor gates. Every bout is replayable from the tape, with the hash published at the close.','Proposed · pending founder decision'),
('R209','The score has a drawdown floor, in every format.','EarnDuel Score = return ÷ max(max drawdown, 2%), with a minimum trade count and a minimum time in the market, so one lucky trade with near-zero drawdown cannot top the board.','Proposed · pending founder decision')]
rb = open(P('rb_v2.html')).read()
if 'R208</b>' not in rb:
    i = rb.index('    <tr><td><b>R207</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'R208' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '<p><b>V7.1 update · Paper format analysis (R208–R209, proposed).</b> A four-judge council (competition director, streamer, venue buyer and lawyer, simulator engineer; fact pack <code>inv/paper_pack.md</code>) scored Paper against Reveal, Open Floor and Venues: <a href="'+DOC+'">Paper format: analysis and build plan</a>. Totals out of 100: Venues 64.5, Reveal 60.5, Paper 56.5, Open Floor 51. Recommendation: build the paper engine as Reveal’s missing fill engine and run Paper as a free weekly qualifier whose winners graduate to real bouts; never a headline, never counted toward the gates. Minimum engine 5–6 weeks, tournament grade about 15. Nothing is built until the founder decides and the week-0 tests (a Hyperliquid testnet bout; the venue feed-and-seat question) pass. R209 (score floor) is proposed for every format.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R208' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Paper engine as an event source (R208, proposed).</b> In a Paper or Reveal bout the engine emits order.placed, fill, position, liquidation, dd.breach and standings the moment they happen, on the existing overlay schema, with no 60 s room delay; every surface carries the SIMULATED label. Scores use the drawdown floor (R209).</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R208'" not in b:
    b = b.replace("<li><b>Batch 30 · the raise.</b>", "<li><b>Batch 31 · Paper format (proposed).</b> Shared engine and qualifier tier (R208); score floor (R209).</li>\n<li><b>Batch 30 · the raise.</b>",1)
    i = b.index("('R207', 'Non-custodial v1 and the gated raise')]]"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R208', 'Paper: shared engine and qualifier tier'), ('R209', 'Score drawdown floor')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
