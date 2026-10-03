import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R152','One waveform for every voice.','Every place a voice plays draws the same bar waveform: the card memo, the caller (the called card, the caller lower third, the Arena caller row, the Producer caller bar), the seat check microphone and the watch memo. A memo’s bars are its shape; playing lights them to a playhead on the memo’s own clock that spoken words pull forward and that never loops; live waves read the one voice, so they move together. Reduced motion keeps progress, drops the breathing.','Built · evals (4)'),
     ('R153','Copy from the wrist.','The Spectator has a watch app: a copy alert (a followed trader takes a card; one tap copies this trade at the watch size, max loss = the size, five seconds to undo) and a voice memo (the card’s call on the waveform; the copy button lights when the trade is spoken, marked ◆ on the wave). It lives on the Spectator’s Copy page, “On your wrist”, and on its own at the Spectator link + #wrist. Every copy goes through the Spectator’s ledger.','Built · evals (4)'),
     ('R154','A take is never a blank file.','Element capture is used only after it delivers a first picture; while recording, the compositor stands in whenever it stops (scrolled away, covered, ineligible), and a hidden tab keeps drawing. The file is H.264 MP4 where the browser can, otherwise WebM, never VP9 inside .mp4.','Built · eval + recorder test')]
rb = open(P('rb_v2.html')).read()
if 'R152</b>' not in rb:
    i = rb.index('    <tr><td><b>R151</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-34"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-34">§34 · The voice, the wrist and the take (batch 16)</h3>
  <p>R152–R154. <b>The waveform.</b> The memo waveform had never been designed: random bars and a lit bar looping every four seconds, unrelated to the voice. It is now one component (<code>ed-wave</code>) in all three apps, in every place audio plays. <b>The watch.</b> Copy trading gets a wrist surface for the moments the phone is away: an alert you copy with one tap, and a voice memo whose call-to-action lights when the trade is spoken. <b>The blank take.</b> A host downloaded a take and it showed nothing. Cause: the Producer films just the program (element capture); when the browser accepts that but sends no frames, the old recorder saved a file with no picture (reproduced: 0 bytes). Also, where H.264 was not available it wrote VP9 inside an .mp4, which most players open blank. Both are fixed (R154).</p>
''' + a)
rb = rb.replace('<p><b>Batch 15.</b>', '<p><b>Batch 16.</b> Standard evals: Arena 128, Producer 230 (231 sideways), Spectator 71, with R152–R154 new. <b>Batch 15.</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v5-b16"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v5-b16">V5.20 · Batch 16: the waveform, the watch, the blank take</h3>
<p><b>New modules.</b> <code>ed-wave.js/.css</code> (all three builds, before <code>ed-cards.js</code>; replaces <code>waveBars</code>, <code>speakText</code>, <code>speak</code>; <code>data-wv-live="voice"</code> marks a live wave anywhere). <code>ed-watch.js/.css</code> (Spectator; <code>WATCH.init()</code> after <code>SPEC.build()</code>). The Spectator Copy page is now <code>#spCopyH</code> · <code>#wxHome</code> · <code>#spCopyB</code>, so the watch is never repainted; <code>SPEC</code> exposes <code>rs, rowOf, seatById, isLive, cardNo, pairOf, copiersOf, stopCopies, flash, save, capUsed</code>.</p>
<p><b>Recorder (newshow_patch).</b> <code>recFirstFrame</code> proves element capture; <code>recSwitch</code> records a canvas that draws the capture or the compositor; <code>compStart</code> keeps drawing in a hidden tab; <code>REC_MIMES</code> H.264 then WebM. The clip exporter uses the same order.</p>
<p><b>Where to see it.</b> Watch: Spectator → Copy → “On your wrist” (or the Spectator link + <code>#wrist</code>). Waveform: any card memo (Arena ticket), the caller, the seat check’s mic step.</p>
<p><b>Next.</b> Producer V6: the Arena folds into the Producer as a Seat mode (plan agreed 28 Sep).</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R154' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The take (R154).</b> The recording is the element capture of the program while it sends pictures, and the compositor’s drawing whenever it does not; never a blank file. <b>Voice (R152).</b> The caller’s voice drives one waveform everywhere it shows, on air included. <b>The wrist (R153).</b> Copy alerts and the card’s voice memo reach the Spectator’s watch app.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R152'" not in b:
    b = b.replace("<li><b>Batch 15 · the seat check hands on.</b>", "<li><b>Batch 16 · the voice, the wrist and the take.</b> One designed waveform everywhere audio plays (R152); copy trading on the watch (R153); a take is never a blank file (R154, §34).</li>\n<li><b>Batch 15 · the seat check hands on.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-33'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-34', '§34 · the voice, the wrist and the take') for r, t in [('R152', 'One waveform for every voice'), ('R153', 'Copy from the wrist'), ('R154', 'A take is never a blank file')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
