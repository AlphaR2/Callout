import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
R = [('R157','Every overlay reaches the take.','The recording is the program as the viewer sees it. The hot zone forms its own stacking context, so the browser films exactly it (element capture). Where it cannot, the compositor draws the take: the small graphics by hand, and every L4 scene (round titles, lineup, versus, 3-way, battle, bracket, results, head-to-head, P&amp;L race, recap, trade of the round, podium, champion) rasterized from the overlay itself. Pipeline rule: every overlay zone is either drawn by the compositor or rasterized; a new zone fails the check until the take carries it.','Built · evals + recorded take'),
     ('R158','The strips move in the take.','The live tape, the partner markets (the sponsorship strip), the markets and the partners strips crawl in the recording at the on-screen pace, clipped past their labels; reduced motion holds them still.','Built · eval + recorded take'),
     ('R159','A scene holds the whole round.','The lineup shows every trader in the round and is named by it: the quarter-final 8, the semi-final 4, the final 2, a round of 16 its 16; the cards scale to fit and a short last row sits centred. The bracket shows every round (four columns for 16 seats) with no overlapping matches, and the champion\\u2019s seal sits above the name.','Built · evals')]
rb = open(P('rb_v2.html')).read()
if 'R157</b>' not in rb:
    i = rb.index('    <tr><td><b>R156</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n')
    rb = rb[:j] + ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % r for r in R) + rb[j:]
if 'id="v2-36"' not in rb:
    a = '  <h3>How V2 is checked</h3>'; assert rb.count(a) == 1
    rb = rb.replace(a, '''  <h3 id="v2-36">§36 · The take carries the show (batch 18)</h3>
  <p>R157–R159. The host downloaded a take: the alerts and lower thirds were there, but not the leaderboard, the round titles (quarter-final, semi-final, final), the bracket, the winner or the podium, and the ticker stood still. <b>Why.</b> (1) The browser films a single element only if it forms a stacking context; the hot zone did not, so element capture was refused on every take and the compositor drew it. (2) The compositor had real drawings only for the bug, the scorebug, the lower thirds, the alerts and the strips; every L4 scene was a placeholder card, and the leaderboard was off while any scene was up. (3) The strips were drawn at a fixed position. <b>Also found.</b> The lineup capped the field at four and named the round by guessing from the seat count; the bracket drew only three rounds at fixed positions; the champion box put the seal over the name (on screen too). The director was already scheduling every scene at its moment (all 14); the take just could not show them. <b>Fixed</b> as R157–R159, with the pipeline rule that every overlay zone reaches the take.</p>
''' + a)
rb = rb.replace('<p><b>Batch 17 (V6).</b>', '<p><b>Batch 18.</b> Producer V5 237, V6 240 (player 223, seat 223), Spectator 71, Arena 133; Venues: Arena 143, Producer 252. A take recorded through the compositor carries the bracket, lineup, podium, champion, round title and results, and the tape crawls. <b>Batch 17 (V6).</b>', 1)
open(P('rb_v2.html'), 'w').write(rb)
ho = open(P('ho_v2.html')).read()
if 'id="v6-2"' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'; assert ho.count(a) == 1
    ho = ho.replace(a, '''<h3 id="v6-2">V6.2 · Batch 18: the take carries the show</h3>
<p><b>New module.</b> <code>ed-snap.js</code> (Producer V5 and V6, after <code>ed-comp.js</code>): <code>SNAP.image('.zmo', kind)</code> clones the overlay zone with its computed styles inlined (pseudo-elements, the sprite symbols it uses, canvases as images, <code>zoom</code>), embeds the Google fonts when they can be fetched, wraps it in an SVG foreignObject at 1920×1080 and keeps the last good image; it re-rasterizes on mutation or a finite animation (≈6–10 ms a pass). <code>SNAP.usable()</code> falls back to the hand-drawn card where a browser would taint the canvas.</p>
<p><b>Compositor (ed-bx2.js).</b> Every L4 scene without a canvas twin (twins: soon, breakcard, countdown, clip) is drawn from <code>SNAP</code>; <code>crawl()</code> moves the tk / pt / ms / ps strips. <b>ed-producer.css</b>: <code>#hotzone{isolation:isolate}</code> makes element capture eligible. <b>ed-bx.js/.css</b>: the lineup holds the whole round (zoomed cards, centred rows) and is named by the round; the bracket lays out every round; the champion seal is in flow.</p>
<p><b>The pipeline rule (SNAP.evals).</b> The hot zone must stay a stacking context; every zone on the overlay must be in the compositor’s list (<code>zscr zbug zsb zlb zsh zl3 zxp zxc zxr zmo zcd zal zstrip zlk</code>) — a new zone fails until the take carries it; every scene must rasterize; the four strips must crawl; the lineup must hold the round; the bracket must show every round without overlap.</p>
''' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'R157' not in ap:
    a = '<p><b>Show lifecycle.</b>'; assert ap.count(a) == 1
    ap = ap.replace(a, '<p><b>The take carries every overlay (R157–R159) · pipeline rule.</b> Whatever the director airs is in the recording: the browser films the program itself where it can, and otherwise the compositor rasterizes each scene from the overlay. Adding a graphic means adding it to the overlay; if it lives in a new zone, the take must carry that zone before the checks pass. The strips crawl in the take; the lineup and the bracket hold the whole field of the round.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
b = open(P('build_docs.py')).read()
if "('R157'" not in b:
    b = b.replace("<li><b>Batch 17 · Producer V6.</b>", "<li><b>Batch 18 · the take carries the show.</b> Element capture made eligible; every scene rasterized into the take; the strips crawl; the lineup holds the round and the bracket every round (R157–R159, §36).</li>\n<li><b>Batch 17 · Producer V6.</b>", 1)
    i = b.index("IDX += [(r, t, '#v2-35'"); j = b.index('\n', i) + 1
    b = b[:j] + "IDX += [(r, t, '#v2-36', '§36 · the take carries the show') for r, t in [('R157', 'Every overlay reaches the take'), ('R158', 'The strips move in the take'), ('R159', 'A scene holds the whole round')]]\n" + b[j:]
open(P('build_docs.py'), 'w').write(b)
print('ok')
