import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
OB = 'https://claude.ai/artifact/Gk97RcnycN8n91u9k4Vcyz'
R = [('R140','A seat is taken only after the seat check.','Sign-in, photo, camera, microphone, rules and account; until then the pass is opened, not claimed.','Built · eval R140'),
 ('R141','One EarnDuel ID per person, and EarnDuel keeps it.','A sign-in method (Privy) opens the ID; it is not the ID. A seat link opens the seat check first.','Built (sign-in simulated)'),
 ('R142','A venue account is a link, never the identity.','Proved by a signature from the venue wallet and attached to the ID; one ID can link many venues.','Built (signature simulated)'),
 ('R143','One pipeline for every format.','Only the account step changes: an EarnDuel contest account for Reveal and Open Floor, a linked venue account for Venues.','Built · eval R143'),
 ('R144','Money moves only to verified people.','A full identity check before any prize or leader payout, and a sanctions screen of every payout wallet (extends R132).','Specified'),
 ('R145','The producer sees every seat’s checks.','Go live shows each seat’s photo and checks; pre-flight lists who is not through; the host’s own seat check blocks going live.','Built · eval R145'),
 ('R146','Checks are real.','The camera check reads real frames and measures light; the microphone check listens for a voice; a photo needs one face, or a person’s review.','Built · browser test'),
 ('R147','Store the least.','The photo and check results live on the ID; frames and audio from the checks are never stored; identity documents stay with the KYC vendor.','Built')]
rb = open(P('rb_v2.html')).read()
if 'R140</b>' not in rb:
    i = rb.index('    <tr><td><b>R139</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-31"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-31">§31 · Player onboarding and identity (batch 13)</h3>
  <p>R140–R147. Every seat goes through one seat check, the same in every format: sign in, photo, camera, microphone, rules, account. Only the account step changes (an EarnDuel contest account, or a linked venue account in Venues). One EarnDuel ID per person, signed in through Privy; venue accounts are links; full KYC only before money is paid. See <a href="''' + OB + '''">Player onboarding and identity</a>.</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-b13"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-b13">V5.17 · Batch 13: the seat check (player onboarding)</h3>
<p><b>What changed.</b> New module <code>ed-onboard.js</code> + <code>ed-onboard.css</code> in Arena and Producer: <code>ONBOARD</code> with <code>open, close, status, ready, missing, seat, nudgeAll, set, evals</code>. A seven-step sheet (sign in, photo, camera, microphone, rules, account, ready); real camera and mic checks through <code>getUserMedia</code>; photo cropped to 384 px with blank, size and face checks; state in <code>localStorage</code> key <code>ed.onboard.v1</code>. Go live: env <code>readiness(seat)</code>, seat tiles show the photo and four dots, pre-flight adds a Players row with fixes <code>onboard</code> and <code>obnudge</code>, and <code>gate()</code> refuses while the host’s own check is not done (<code>onboard: true</code>, opening the sheet). Arena: a “Seat check” button, and a seat link (<code>#contest=…&amp;role=seat</code>) opens the check by itself. Other seats are simulated until a seat service exists.</p>
<p><b>Evals.</b> Arena 123, Producer 224, Spectator 63; with Venues 132, 233, 72. New: R140, R143, R145. The browser flow test walks every step with a test camera and microphone, and checks that Venues asks for the venue link.</p>
<p><b>Production seams.</b> Privy SDK for sign-in and the embedded wallet; a seat-check service and <code>seat.status</code> events; Didit and Smile ID for tier-2 KYC; Chainalysis sanctions screening of payout wallets. Spec: <a href="''' + OB + '''">Player onboarding and identity</a>.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
print('ok')
