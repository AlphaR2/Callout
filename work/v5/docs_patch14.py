import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
LG = 'https://claude.ai/artifact/AkLsPQHR3Z9hBoVWA7TEgb'; AP = 'https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi'
R = [('R135','Overlays name the segment the clock is in.','Every overlay reads one stage label from the run of show: PRE-SHOW · QF NEXT, the round and R-number in play, BREAK · SF NEXT, RESULT. Graphics that announce use the round in play or the next one; recaps (race, trade of the round, results) use the round just played. The recording draws the same label.','Built · eval R135 walks every segment'),
 ('R136','A show is asked for, never assumed.','Going live, by the slide, the key or the hold, needs the setup walked to Pre-flight first. Until then the air control opens Go live at step 1 with “What are you streaming?”. Same in Arena and Producer.','Built · eval R136'),
 ('R137','Ending a show clears the stage.','Ending a show resets the contest, the tape, every overlay, the programme, the auto-producer and your trades for that show; the next show is numbered (#2) and Go live asks from step 1. Clips, your account and the camera-box setting are kept.','Built · eval R137'),
 ('R138','The recording draws the real mark.','The compositor that makes the recorded take draws the EarnDuel mark from the same symbol as the page, transparent outside its badge, on the scorebug, the bug, the countdown and the stinger. No stand-in disc.','Built · checked on the compositor canvas'),
 ('R139','A tap picks the value under the finger.','The Go live drums spin by drag, wheel and keys and pick by tap; the drum holds the pointer to spin, so a tap is resolved by what is under the finger.','Built · checked by tapping every drum')]
rb = open(P('rb_v2.html')).read()
if 'R135</b>' not in rb:
    i = rb.index('    <tr><td><b>R134</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % (a, b, c, d) for a, b, c, d in R) + rb[j:]
if 'id="v2-30"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-30">§30 · Asked, cleared and in step (batch 12)</h3>
  <p>R135–R139. The overlays now follow the run of show exactly: before the fix, the pre-show and every break announced the round after next (“SEMI-FINAL” before the first bell, “FINAL” in the first break). Going live is asked for in both apps (R136), ending a show clears the stage for the next one (R137), the recorded take draws the real, transparent mark (R138), and the Go live drums pick by tap (R139). The third format is called <b>Venues</b> on screen; the integration standard keeps the name Venue Canvas.</p>
  <p>Business model: creators pay a subscription for the outcome and venues a monthly plan, each at a tenth of the market or less; see the <a href="''' + LG + '''">cost ledger</a>. Entry stays free for players (R131).</p>
''' + a)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-b12"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-b12">V5.16 · Batch 12: asked, cleared and in step</h3>
<p><b>What changed.</b> <code>golive.js</code>: <code>S.asked</code> (set when the setup reaches Pre-flight), a gate reason with <code>step: 1</code>, the “What are you streaming?” prompt, <code>GL.reset()</code>, the tap fix on the drums, and two globals, <code>edNewShow()</code> and <code>edEndShow()</code>, used by Arena’s air control, Arena’s Go live end, and the V3 console’s <code>AIR.on/off</code> (patched by <code>newshow_patch.py</code> in the Producer and Spectator builds). <code>ed-auto.js</code>: <code>AUTO.fresh()</code>. <code>ed-bx.js</code>: <code>cur()</code> returns <code>seg</code> (in play or next) and <code>played</code> (just finished), and exports <code>cur</code> and <code>stageName</code>. <code>ed-overlays.js</code>: <code>ovRoundLabel</code> reads the segment kind; <code>ovStageEvals()</code>. <code>ed-comp.js</code> and <code>ed-bx2.js</code>: <code>edMarkImg()</code> draws the real mark on the canvas. The third format reads “Venues” on the wheel, the lineup, the tags, the recording and the auto-producer profile.</p>
<p><b>Evals.</b> Arena 120, Producer 221, Spectator 63 (was 118, 218, 61); with the Venues format 129, 230, 72. New: R135 (every segment of the run of show), R136 (the gate asks), R137 (a full reset after an ended show). The flow test slides Arena and the Producer live without setup (both open step 1), walks to Pre-flight, holds, ends, and checks the stage is clear and the next show asks again.</p>
<p><b>Business model.</b> The <a href="''' + LG + '''">cost ledger</a> prices every touch point creators and venues pay for today and proposes Starter $29, Pro $99, Studio $299 a month for creators and $4,900 a month (or a $1,500 pilot) for venues. To confirm: the cost to serve a show ($6 is a working figure).</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'id="s18e"' not in ap:
    a = '<section id="s19"><p class="partno">Section 19</p>'; assert ap.count(a) == 1
    ap = ap.replace(a, '''<section id="s18e"><p class="partno">Section 18e · batch 12</p><h2>Overlays follow the run of show (R135)</h2>
<p>Every overlay, on screen and in the recording, takes its stage from the segment the clock is in, never from a counter. One label function (<code>ovRoundLabel</code>) and one resolver (<code>BX.cur()</code>) serve the scorebug, the round title, the countdown, versus, the poll, the race, the trade of the round and the results.</p>
<div class="tw"><table><thead><tr><th>Segment on the timeline</th><th>Scorebug label</th><th>Announce graphics (round title, countdown, versus, poll)</th><th>Recap graphics (race, trade of the round, results)</th></tr></thead><tbody>
<tr><td>Not started</td><td>PRE-SHOW · NOT STARTED</td><td>Round 1</td><td>Round 1 (nothing played yet)</td></tr>
<tr><td>Scheduled, before the doors</td><td>PRE-SHOW · STARTS IN mm:ss</td><td>Round 1</td><td>—</td></tr>
<tr><td>Pre-show</td><td>PRE-SHOW · QF NEXT</td><td>Quarter-final</td><td>—</td></tr>
<tr><td>Quarter-final</td><td>QUARTER-FINAL · R1</td><td>Quarter-final</td><td>Quarter-final</td></tr>
<tr><td>Break 1</td><td>BREAK · SF NEXT</td><td>Semi-final (up next)</td><td>Quarter-final (just played)</td></tr>
<tr><td>Semi-final</td><td>SEMI-FINAL · R2</td><td>Semi-final</td><td>Semi-final</td></tr>
<tr><td>Break 2</td><td>BREAK · FINAL NEXT</td><td>The final (up next)</td><td>Semi-final (just played)</td></tr>
<tr><td>Final</td><td>FINAL · R3</td><td>The final</td><td>The final</td></tr>
<tr><td>Result</td><td>RESULT</td><td>—</td><td>The final</td></tr>
</tbody></table></div>
<p>A 4-seat field starts at the semi-final and a 2-seat field at the final; the labels follow the bracket (QF, SF, FINAL, R16, R32). The auto-producer’s cues (C19 at the break, the countdown before each bell) fire from the same segments, so what it takes to air and what the scorebug says always agree. The fault it fixes: the break resolver added one to a round number that was already the next round, so the pre-show said “SEMI-FINAL” and the first break said “FINAL”.</p>
<p><b>Show lifecycle.</b> Going live is asked for (R136); ending a show clears the stage and gives the auto-producer a fresh engine, keeping its mode (R137). The recorded take draws the real mark (R138).</p>
</section>

''' + a)
open(P('ap_body.html'), 'w').write(ap)
vc = open(P('vc_body1.html')).read()
if 'On screen the format is called' not in vc:
    a = "alongside <b>Reveal</b> and <b>Open Floor</b>."; assert vc.count(a) == 1
    vc = vc.replace(a, a + " On screen the format is called <b>Venues</b> (the Format wheel, the lineup and the recording); Venue Canvas stays the name of this standard.")
open(P('vc_body1.html'), 'w').write(vc)
print('ok')
