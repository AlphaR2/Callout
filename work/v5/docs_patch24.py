import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R170','One API, identity first.','The leaderboard and identity are one versioned contract (the Leaderboard and Identity API). Personal data lives in its own vault, readable only through /me and admin.','Planned · API plan V1'),
     ('R171','Privy signs people in; EarnDuel keeps the record.','A Privy token is verified server-side and exchanged for an EarnDuel session. The EarnDuel ID, the ledger and the clock never live in a vendor.','Planned'),
     ('R172','A contest wallet per entry.','The board watches the contest wallet and its registered links and vaults, only inside the contest window. Personal wallets are never on the board.','Planned'),
     ('R173','A hint is not evidence.','Webhooks are verified, then every transaction is re-fetched from EarnDuel’s own RPC by signature before it can count.','Planned'),
     ('R174','Every transaction is classified, and every exclusion has a reason.','Trade, deposit, withdrawal, uneven trade, entrant transfer, order escrow, airdrop, copy fee, outside the window, failed. The contest’s rule switches decide; excluded rows stay on the ledger with the reason shown.','Planned'),
     ('R175','Event time decides; the clock is the window.','Block time and slot (or the venue’s signed time) place an event in a round. The live board uses confirmed transactions; results use finalized ones only.','Planned'),
     ('R176','The ledger is append-only and hash-chained.','A root is published at every bell. Corrections and overrides are new signed events.','Planned'),
     ('R177','The ranking is a rule.','rank_by (realized, unrealized, total, return, volume, score) and its tie-breakers are set on the contest and lock at the first bell. Every row carries every measure.','Planned'),
     ('R178','A copy signer is bounded by policy.','Privy server signer with a policy: allowlisted programs, amount caps, an expiry, no key export, no transfers out. Granting needs MFA; revoking is one tap.','Planned'),
     ('R179','Nothing is pre-signed.','No durable nonces on user, payout or admin wallets. Admin and payout actions need a quorum, a full decode and a time lock.','Planned')]
rb = open(P('rb_v2.html')).read()
if 'R170</b>' not in rb:
    i = rb.index('    <tr><td><b>R169</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-40"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-40">§40 · The Leaderboard and Identity API (plan)</h3>
  <p>R170–R179. One versioned contract, identity first, collapsing three designs into one handover: the signed Venue API (Venue Canvas §11–16), the contest wallet leaderboard (classifier, rule switches, Modified Dietz) and the identity spec (R140–R147). One ledger and one clock feed one fold, and the board, the overlays, the commentary, the Spectator and the payout all read it. Privy is the sign-in and wallet layer: Free in development, Core ($299/month, 500–2,499 monthly users) at launch, Scale at 2,500, Enterprise before 10,000 or when copy trading nears the 50,000 included monthly signatures. Wallets are watched through Helius, not Privy’s Enterprise-only webhooks. The plan, the diagram, the threat model and the rubric are in the Leaderboard and Identity API document.</p>
''' + a)
rb = rb.replace('<p><b>Batch 21.</b>', '<p><b>Batch 22 (plan).</b> Leaderboard and Identity API V1: R170–R179 planned; nothing in the apps changes yet. <b>Batch 21.</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-6"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-6">V6.6 · Next: the Leaderboard and Identity API</h3>
<p><b>What it replaces in the apps.</b> Today each app folds the ledger locally (<code>standingsLive(t)</code> on the time pipeline). Phase 2 of the API moves that fold to the server; the apps then read <code>GET /v1/contests/{id}/standings</code> and the <code>/v1/stream</code> WebSocket, which also carries clock frames and air frames, so AIRBUS (R168) becomes a channel on the stream. <b>Identity.</b> The seat check’s sign-in step (O2) calls <code>POST /v1/auth/session</code> with the Privy access token; <code>/me</code> replaces the local ONBOARD record. <b>Venues.</b> <code>POST /v1/events</code> is unchanged from the Venue Canvas guide. <b>Chain.</b> Helius webhooks feed <code>/v1/ingest/chain</code>; each transaction is re-fetched by signature and classified (R173–R175). <b>Copy trading.</b> Privy server signers bounded by policy (R178), a signing service with its key in KMS. See the Leaderboard and Identity API document for endpoints, the threat model and the phases.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R170' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>One ledger, one clock, one fold (R170–R179) · pipeline rule.</b> The Leaderboard and Identity API is the pipeline’s source: identity decides whose activity it is, the watch registry and the classifier decide what counts, the clock decides when, and the fold ranks it. The auto-producer’s cues, the overlays, the commentary, the Spectator and the payout all read that same fold, so what is on the board is what is on air.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R170'" not in b:
    b = b.replace("<li><b>Batch 21 · the Spectator is the end product.</b>", "<li><b>Batch 22 (plan) · the Leaderboard and Identity API.</b> One contract, identity first; Privy for sign-in and wallets; Helius for watching; a hash-chained ledger on the contest clock; rank_by locked at the first bell (R170–R179, §40).</li>\n<li><b>Batch 21 · the Spectator is the end product.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-39'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-40', '§40 · The Leaderboard and Identity API') for r, t in [('R170', 'One API, identity first'), ('R171', 'Privy signs in; EarnDuel keeps the record'), ('R172', 'A contest wallet per entry'), ('R173', 'A hint is not evidence'), ('R174', 'Every transaction is classified'), ('R175', 'Event time decides'), ('R176', 'The ledger is hash-chained'), ('R177', 'The ranking is a rule'), ('R178', 'A copy signer is bounded by policy'), ('R179', 'Nothing is pre-signed')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
