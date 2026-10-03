import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R150','The seat check never dead-ends.','Every step of the seat check hands on to the next missing one; the Ready screen names what is left with a button straight to it, and “Take my seat” says what to finish first instead of sitting disabled. A Go-live hold blocked by the seat check opens the seat check instead of only showing a toast. The microphone passes on a normal speaking voice (a few frames above the floor within 15 s), and a quiet mic says so and offers another try. A new Producer show starts with sponsorship Off; Paid is a choice, not a default gate (extends R140, R129).','Built · eval + click-through test'),
     ('R151','A cut lights its tile at once.','When the program changes, the seat’s tile, the camera box and the card icons repaint from the program itself, never from a cached copy: the tiles rebuild when a seat’s record is replaced, and every check that reads them settles the paint first.','Built · evals (6/6 runs clean)')]
rb = open(P('rb_v2.html')).read()
if 'R150</b>' not in rb:
    i = rb.index('    <tr><td><b>R149</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-33"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-33">§33 · The seat check hands on (batch 15)</h3>
  <p>R150–R151. The host created a trading account in the Producer and was then stuck: nothing moved on to the competition. Four things stacked up. The microphone check could fail without saying so, leaving the Ready screen with a disabled “Take my seat” and no way back to the missing step. Holding Go live while the seat check was unfinished only showed a toast. And a new Producer show defaulted to Paid sponsorship, adding a funding gate the host had not asked for. Now each step hands on to the next missing one, Ready links straight to what is left, a blocked hold opens the seat check, and sponsorship starts Off. Clicked through end to end: blocked hold → seat check → account → mic → Take my seat → Go live step 4 → fill → hold → LIVE. While checking, a stale-paint race was found in the program tiles and fixed (R151).</p>
''' + a)
rb = rb.replace('<p><b>Batch 14.</b> Standard evals unchanged', '<p><b>Batch 15.</b> Standard evals: Arena 124, Producer 225 (226 on a phone held sideways), Spectator 63; Venues: Arena 134 rest / 139 live, Producer 235 / 241, Spectator 63, with R150 new. <b>Batch 14.</b> Standard evals unchanged', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-b15"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-b15">V5.19 · Batch 15: the seat check hands on</h3>
<p><b>What changed.</b> <code>ed-onboard.js</code>: <code>nextMissing()</code> routes every step (account, rules, the seat button) to the first unfinished step; Ready lists a <code>fixmiss</code> button per missing step; the seat button reads “FINISH X FIRST →” with <code>aria-disabled</code>; the mic passes at RMS &gt; .018 on 4 frames within 15 s; a “NEXT →” hint follows a passing camera check and the photo; clicks stop propagation. <code>golive.js</code>: a hold blocked by the seat check opens <code>ONBOARD</code>. <code>ed-pglue.js</code>: <code>defaultSpons: 'off'</code>. <code>newshow_patch.py</code>: <code>paintStrips()</code> rebuilds when any seat object differs (not only the id key); the tile, camera-box and rail evals settle the paint first (<code>window.__v3Band</code>, <code>V3.paintRail2</code>).</p>
<p><b>Evals.</b> Standard: Arena 124/129, Producer 225/225, Spectator 63. Venues: Arena 134/139, Producer 235/241, 6 of 6 runs clean. Click-through (<code>t_obflow2.py</code>) reaches LIVE.</p>
<p><b>To make it real.</b> The real microphone check should show a live level meter so a quiet mic is visible before it fails; the onboarding spec’s flow diagram gains the “next missing step” arrows.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R150' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>Seat check (R150).</b> Going live waits on the host’s seat check; a blocked hold opens it, every step hands on to the next missing one, and a new Producer show starts with sponsorship Off. A cut repaints its tile and camera box at once (R151).</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R150'" not in b:
    b = b.replace("<li><b>Batch 14 · Venues on the live program.</b>", "<li><b>Batch 15 · the seat check hands on.</b> No dead end after the account step: each step goes to the next missing one, a blocked Go live opens the seat check, sponsorship starts Off (R150); a cut lights its tile at once (R151, §33).</li>\n<li><b>Batch 14 · Venues on the live program.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-32'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-33', '§33 · the seat check hands on') for r, t in [('R150', 'The seat check never dead-ends'), ('R151', 'A cut lights its tile at once')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
