import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
st = 'Proposed · Live Rooms build doc (batch 44, 2 Oct)'
R = [('R245','Reveal is shelved, not deleted.','Formats are plug-ins behind one interface. Reveal is switched off: off the format drum and every default (Open Floor becomes the default; amends R59), its code behind a flag, its checks (R56–R58 and the card evals) in a shelved suite that still runs in CI, its auto-producer profile, cues and kit pieces switched off but kept. REVEAL_REVIVAL.md records how to switch it back on; it returns on the Paper engine\'s or a venue\'s fills, never simulated ones. Live copying at the lock (R57, R91–R96) pauses with it; viewers follow by record and copy on the venue after the show.'),
('R246','Open Floor, for real.','Every seat\'s window and camera travel over LiveKit into the split (R212); only fills verified from the seat\'s wallet on an on-chain venue or a read-only exchange key score (R60); other seats are 60 s late on every surface a seat can see, and the watch page plays 60 s behind the live edge during a round (R61).'),
('R247','Venues are proved on a sandbox first.','The reference widget and the conformance suite (R100–R127) pass end to end against a sandbox partner (Hyperliquid testnet first, Phoenix second) with funded testnet sub-accounts and signed, sequenced fills before any signed venue goes on air. Every partner stays marked simulated until certified (R121).')]
rb = open(P('rb_v2.html')).read()
if 'R245</b>' not in rb:
    i = rb.index('    <tr><td><b>R244</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % (a, b, c, st) for a, b, c in R) + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
k = 'EarnDuel\'s apps do not use LiveKit yet; Vidbloq does.</p>'
if 'Reveal shelved (2 Oct)' not in ho:
    ho = ho.replace(k, k + '\n<p><b>Batch 44 · Reveal shelved (2 Oct; R245–R247 proposed).</b> The founder decided to shelve Reveal, the least developed format, and finish Open Floor and Venues instead. P4 of the Live Rooms build becomes the formats phase: one format interface with Paper, Open Floor and Venues as live plug-ins and Reveal as a dormant one; Reveal off the drum, Open Floor the default (Paper for IRL, rehearsals and the four-trader session), its checks in a shelved suite, its cues and kit pieces switched off, and <code>docs/REVEAL_REVIVAL.md</code> written. Reveal returns on the server-side Paper engine (or a venue\'s fills). Live copying at the lock pauses with it (decision D7). Open Floor becomes real: screens over LiveKit, verified fills, the 60 s delay on the watch page (R246). Venues is finished against a sandbox partner, Hyperliquid testnet first (R247). The four-trader session runs a Paper heat, then an Open Floor heat. Fours is unaffected: house rules hold in every format (R110).</p>', 1)
open(P('ho_v2.html'), 'w').write(ho)
b = open(P('build_docs.py')).read()
if "('R245'" not in b:
    b = b.replace("R232–R244: Fours,", "R232–R247: Fours,", 1)
    i = b.index("('R244', 'Load before invites')"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R245', 'Reveal is shelved, not deleted'), ('R246', 'Open Floor, for real'), ('R247', 'Venues are proved on a sandbox first')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
ap = open(P('ap_body.html')).read()
if 'Reveal shelved' not in ap:
    a = '<p><b>Live Rooms (batch 44, proposed).</b>'
    ap = ap.replace(a, '<p><b>Reveal shelved (batch 44, proposed R245).</b> The Reveal profile (dealt cards, the sealed window, the flip, riders) is switched off with the format; its cues and scenes stay in the code, untouched, behind the format flag, and come back with it. Open Floor (R246) and Venues (R247) are the live profiles beside Paper; Open Floor is the default.</p>\n' + a, 1)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
