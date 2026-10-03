"""Sync the four documents with batch 9: Producer V5 frame (On Air slimmer, redundant controls removed), the clip desk
(every mark opens: formats, variants, motion, video, send to air), Arena V5 (the room first, copiers folded), and
Venue Canvas (the third format, R100–R119, its own guide). Idempotent: every insertion is keyed by a marker."""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
P = lambda f: os.path.join(D, f)
def patch(fn, pairs):
    s = open(P(fn)).read()
    for marker, anchor, new, where in pairs:
        if marker in s: continue
        assert s.count(anchor) == 1, (fn, anchor[:60], s.count(anchor))
        s = s.replace(anchor, (new + anchor) if where == 'before' else (anchor + new))
    open(P(fn), 'w').write(s)

VC = 'https://claude.ai/artifact/7YSCdeqAm5t48r6js2hJzU'
AP, TP = 'https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi', 'https://claude.ai/artifact/D4nQvPnEMqQvH7FhLeY1be'
EV = dict(a_rest=113, a_live=118, p_rest=213, p_live=219, a_vc=126, p_vc=227)

RULES = [
 ('R100', 'A venue goes live only certified.', 'A validated manifest and a passed conformance suite; the manifest is locked to the certified widget version.'),
 ('R101', 'Venue Canvas is a format, fixed at the start.', '<code>play: "canvas"</code> beside Reveal and Open Floor; the format and the venue are fixed at the first bell.'),
 ('R102', 'The widget speaks VCP.', 'It answers <code>vcp.hello</code> with <code>vcp.ready</code> within 2.5 s in the same major version and answers every ping, or it is not mounted.'),
 ('R103', 'Each surface gets its render mode.', 'The seat plays its own sub-account live; the broadcast and viewers see spectator (60 s late) or showcase; the broadcast never gets player mode.'),
 ('R104', 'EarnDuel’s layers stay readable.', 'The widget keeps its controls and key numbers out of every overlay zone the host sends; full-frame layers cover it by design.'),
 ('R105', 'One clock, in the canvas too.', 'The canvas shows EarnDuel’s clock frames and never a countdown of its own (R80).'),
 ('R106', 'Trading opens only between the bells.', 'The trading state is EarnDuel’s call; the venue enforces it on its server by timestamp; a fill after the bell never reaches the board.'),
 ('R107', 'Only signed, verified fills count.', 'Scored fills arrive as venue-signed events and pass verification; the widget’s display is never the score (extends R60).'),
 ('R108', 'In order, once.', 'Per-account sequence, idempotent by id; a gap is pulled before anything after it applies; a conflict stops the account.'),
 ('R109', 'One funded sub-account per seat.', 'Funded at the start balance; no deposits or withdrawals until closed; the main account is never touched.'),
 ('R110', 'House rules hold on any venue.', 'The bracket, three open, the risk range, the 15% cap, flat at the close and the instrument list apply unchanged.'),
 ('R111', 'The room is 60 s late, and private.', 'Only the handle leaves the venue; wallets are hashed on EarnDuel’s side (extends R61).'),
 ('R112', 'Intents are coarse.', 'The canvas reports what a seat is doing, never a size, a side or a price.'),
 ('R113', 'No promotions in the canvas during a round.', 'The brand is the venue’s top bar; no ads, referral prompts or deposit calls to action while trading is open.'),
 ('R114', 'The stage never goes black.', 'A fault shows EarnDuel’s fallback within a heartbeat and reconnects; the auto-producer cuts to the stage (C29).'),
 ('R115', 'EarnDuel’s words for EarnDuel’s moments.', 'Bells, round starts, tap-outs and cuts appear in the canvas as the host announces them.'),
 ('R116', 'No live copying in a canvas contest.', 'Follow by record; a venue-native copy may open only after the show, same price, 1.5% cap (R57, R62).'),
 ('R117', 'Licences both ways.', 'The venue licenses its canvas and events for the broadcast and clips; EarnDuel licenses standings, clips and results back.'),
 ('R118', 'Attribution is by signed event.', 'Links, funded accounts and contest volume are counted from the signed log; both reports reconcile to it.'),
 ('R119', 'Versions are promises.', 'Semver for VCP and the API; the widget frozen 24 h before a show; a breaking change is a new major and a new certification.'),
]
rows = ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td><a href="%s#v19">Venue Canvas guide §19</a></td></tr>\n' % (r[0], r[1], r[2], VC) for r in RULES)
rb = open(P('rb_v2.html')).read()
if 'R100</b>' not in rb:
    i = rb.index('    <tr><td><b>R99</b></td>'); j = rb.index('</tr>', i) + len('</tr>\n'); rb = rb[:j] + rows + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)

patch('rb_v2.html', [
 ('id="v2-25"', '  <h3>How V2 is checked</h3>', '''  <h3 id="v2-25">§25 · Venue Canvas, the third format</h3>
  <p>Beside Reveal and Open Floor, a contest can now be <b>Venue Canvas</b> (<code>play: "canvas"</code>, R101): the whole stage is a partner venue’s own trading app. The venue owns the canvas and the account each seat trades from; EarnDuel owns the frame — the clock, the rules, the standings, the layers and the show. It extends Open Floor, so R59–R63 hold: verified fills only (now signed and sequenced, R107–R108), the room 60 s late (R111), no riders and no live copying (R116). Each seat trades a funded contest sub-account (R109) under the house rules (R110); trading opens only between the bells, enforced by the venue on its server (R106). The widget speaks VCP (R102), gets a render mode per surface (R103), keeps EarnDuel’s layers clear (R104), shows EarnDuel’s clock (R105) and announcements (R115), reports only coarse intents (R112), carries no promotions in a round (R113), and never leaves the stage black (R114). The business side — certification (R100), licences (R117), attribution (R118) and versions (R119) — and the full data model, protocol and API are in <a href="''' + VC + '''">the Venue Canvas guide</a>. Go live’s format drum has the third value, a venue picker and a preflight row (“Venue · Jupiter canvas · widget 2.3.1 answered in VCP 1.0 · 8 of 8 sub-accounts funded”); the auto-producer runs the <code>canvas</code> profile with two new cues, C28 and C29 (<a href="''' + AP + '''#s18c">Auto-Producer §18c</a>).</p>
  <h3 id="v2-26">§26 · Batch 9: the Producer’s frame, the clip desk, the Arena’s room</h3>
  <p><b>Producer V5.</b> On Air Now is a slim 168 px column (150 px at 1400 px and below) so the program gets the width; the timeline, the sources row and the dock are tighter, so the program is taller at every desktop size. Controls the automation made redundant left the bottom of the timeline, and each function lives in one place now: the <b>L5 hold</b> is the Alert queue’s HOLD QUEUE; <b>Auto</b> is the Director tab’s AUTO · ASSIST · MANUAL (and the mini switch on a sideways phone); <b>AUTO · LOCK</b> is the Director’s PIN PROGRAM with the auto-director; <b>LAYOUT single / PiP</b> is the Camera box in the L3 pop and the ✕ on On Air (DUEL and QUAD were simulated and are gone); the hint line is the TAKE button’s tooltip. The dock lists L1–L4, Camera, Mic, Screen, Record and Settings (amends R66’s dock).</p>
  <p><b>The clip desk.</b> Every clip in the Clips tab opens: the moment’s thumbnail archetype from the handbook (The Number, Wipeout, Takeover, Versus, The Card, The Crowd, Belt, Recap) in 16:9, 9:16, 1:1 and 4:5 with the handbook’s safe zones, three variants (face-led, number-led, duel-led), the cover animated with the motion presets, and a 14 s video — the cover, the take from the program recording (or the motion hero where there is no take), the caption and the end card — that saves as MP4 or WebM with the take’s audio. <b>Send to air</b> puts it on L4 as a replay; the auto-producer airs the round’s best as a replay at the break (C19). Publishing to socials is a seam, marked SIMULATED.</p>
  <p><b>Arena V5.</b> The room comes first under the session header, and <b>Your copiers</b> folds into one line under it (N copying · $X pending, SIMULATED), opening on tap. The Figma Trader V2.1 frame put the leader desk above the room; during a duel copying is off for contestants and the desk is simulated, while the room is the live contest, so the room leads (amends the V5 frame map).</p>
  <p><b>Proposed, not yet decided:</b> the Producer’s right-rail tabs consolidate to <b>Director</b> (with the alert queue) · <b>Audience</b> (Social + Integrity) · <b>Clips</b> · <b>Show</b> (Sponsors, Show kit, Motion — which duplicates Go live’s show style — and Settings), with Seats folded into the source tiles or, in a canvas contest, becoming the Venue tab.</p>
''', 'before'),
])
rb = open(P('rb_v2.html')).read()
rb = re.sub(r'Arena V5 runs \d+ evals at rest and \d+ live', 'Arena V5 runs %d evals at rest and %d live' % (EV['a_rest'], EV['a_live']), rb, count=1)
rb = re.sub(r'Producer V5 runs \d+ at rest and \d+ live', 'Producer V5 runs %d at rest and %d live' % (EV['p_rest'], EV['p_live']), rb, count=1)
if 'In a Venue Canvas contest' not in rb:
    rb = rb.replace('  <h3>How V2 is checked</h3>\n  <p>', '  <h3>How V2 is checked</h3>\n  <p>In a Venue Canvas contest the <code>VC ·</code> evals join (Arena %d, Producer %d), with an async probe for replay, forgery and gaps. ' % (EV['a_vc'], EV['p_vc']), 1)
open(P('rb_v2.html'), 'w').write(rb)

# ================= build_docs: index rows, nav, merge log =================
bd = open(P('build_docs.py')).read()
if 'Batch 9 ·' not in bd:
    bd = bd.replace("the fight words in the Arena (Combo, Belt holder, Tapped out).</li>\n</ul>'''",
        "the fight words in the Arena (Combo, Belt holder, Tapped out).</li>\n<li><b>Batch 9 · the frame, the clip desk, Venue Canvas.</b> Producer V5: On Air slimmer and the program bigger; L5 hold, Auto, AUTO · LOCK, the layout picker and the hint removed (each lives in one place now); the <b>clip desk</b> (every mark opens: handbook archetypes in four formats and three variants, animated cover, a 14 s video from the take, save, send to air as an L4 replay, C19). Arena V5: the room first, your copiers folded. <b>Venue Canvas</b>, the third format (R100–R119): a partner venue’s app fills the stage; the manifest, VCP 1.0, the signed Venue API, sub-accounts, the trading state, C28/C29; a reference widget and a simulated partner in both apps; its own guide.</li>\n</ul>'''", 1)
    bd = bd.replace("body = body.replace('  <li><a href=\"#v2\">V2 · EarnDuel</a></li>', '  <li><a href=\"#v2\">V2 · EarnDuel</a></li>\\n  <li><a href=\"#v2-21\">§21 · Auto-producer</a></li>",
                    "body = body.replace('  <li><a href=\"#v2\">V2 · EarnDuel</a></li>', '  <li><a href=\"#v2\">V2 · EarnDuel</a></li>\\n  <li><a href=\"#v2-25\">§25 · Venue Canvas</a></li>\\n  <li><a href=\"#v2-26\">§26 · Batch 9</a></li>\\n  <li><a href=\"#v2-21\">§21 · Auto-producer</a></li>", 1)
    k = bd.index("rows = ''.join('      <tr><td><b>%s</b></td><td>%s<span class=\"v2tag\">New V2</span>")
    bd = bd[:k] + "IDX += " + repr([(r[0], r[1].rstrip('.'), '#v2-25', '§25 · Venue Canvas') for r in RULES]) + "\n" + bd[k:]
    assert 'Batch 9 ·' in bd and '#v2-25' in bd
open(P('build_docs.py'), 'w').write(bd)

# ================= Handover V2 =================
patch('ho_v2.html', [
 ('venue-canvas-guide', '  <tr><td><b><a href="https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi">Auto-Producer pipeline</a></b>',
  '  <tr><td><b><a href="' + VC + '">Venue Canvas guide</a></b> <code>venue-canvas-guide.html</code></td><td>The partner integration guide: business model, pipeline, data model, VCP 1.0, the Venue API, R100–R119, certification</td><td>—</td><td>—</td></tr>\n', 'before'),
 ('<code>ed-clips.js</code> (CLIPS)', '  <tr><td><code>ed-devals.js</code></td>',
  '  <tr><td><code>ed-clips.js</code> (CLIPS)</td><td>The clip desk (Producer). A moment → the handbook archetype (T0) and its slots from the event; four formats with safe zones; three variants; the cover as SVG and canvas; the animated poster; the 14 s video (poster intro, the take cut from <code>REC.blob</code> at the mark, caption, alert bar, end card) rendered with MediaRecorder; save (downloads capability → file picker → anchor); send to air as an L4 replay; the Clips panel rows.</td></tr>\n'
  '  <tr><td><code>ed-canvas.js</code> (CANVAS, VCW)</td><td>Venue Canvas (both apps). Manifests and validation; the VCP host (mount, handshake, heartbeat, zones, modes, subject changes, fallback, orders, intents); the reference widget <code>VCW</code> in a sandboxed <code>srcdoc</code> frame (shadow-root fallback); the Venue API host side (HMAC-SHA256, 5-minute window, per-account sequence and gap pull, idempotency, standings, outbox); the simulated partner <code>SIM</code>; the Seats-tab panel; the <code>VC ·</code> evals and <code>CANVAS.probe()</code>.</td></tr>\n'
  '  <tr><td><code>canvas_patch.py</code></td><td>Makes <code>play: "canvas"</code> a format in the base FLOOR module of both apps: Open Floor semantics (verified only, 60 s room, no riders), the Trade key points to the canvas, screen share stays Open Floor’s.</td></tr>\n', 'before'),
 ('<b>Venue partner backend</b>', '  <tr><td><b>Mic check</b></td>',
  '  <tr><td><b>Venue partner backend</b> (per venue)</td><td>Sub-accounts and funding, fills, trading-state enforcement, signed events, pull-by-seq, flat at close (guide §12)</td><td><code>CANVAS.SIM</code> (SIMULATED)</td></tr>\n'
  '  <tr><td><b>Venue API service</b></td><td>Event ingest (verify, sequence, dedupe), OAuth, JWKS for session tokens, webhooks and the stream, reports, certification runs (guide §11, §13, §20)</td><td><code>CANVAS.API</code> in the browser</td></tr>\n', 'before'),
 ('id="v5-batch9"', '<h3 id="v5-open">', '''<h3 id="v5-batch9">V5.11 · Batch 9: the frame, the clip desk, the room</h3>
<p><b>Producer.</b> <code>#pdOnAir</code> is 168 px (150 at ≤1400) with 28 px rows; the timeline’s padding and the source tiles (124×78) are tighter; the dock’s items are 46 px on desktop. Removed from under the timeline: L5 hold, Auto, AUTO · LOCK, LAYOUT (single/PiP/duel/quad) and the hint line. <code>LAYERS</code> no longer has L5 or auto; the dock eval asserts L1–L4, Camera, Mic, Screen, Record, Settings and the absence of <code>#pdLock</code> and <code>[data-layout]</code>. <code>S.layout</code>/<code>S.lock</code> stay in the state, unused. Where each function went is in Rulebook §26.</p>
<p><b>The clip desk.</b> Marks carry <code>w</code> (wall time), and <code>seat</code> for cuts or <code>alert: { kind, head, val }</code> for fired alerts; the auto-producer’s moments carry <code>call</code> and <code>data</code> (pnl, n, net, prev, round, tally). C19 adds <code>L4('clip')</code>, the round’s best (<code>CLIPS.best()</code>); the compositor draws the replay still at 1280×720 with a REPLAY tag (ink and volt). The take path is verified end to end: the program recording → stop → a clip opens its segment of the take → a ~1 MB MP4 with audio.</p>
<p><b>Arena.</b> The room (<code>#edRingT</code> + <code>#edRows</code>) sits right after the session header; <code>#edDesk</code> is a 48 px collapsible (<code>#edDeskTg</code>, <code>aria-expanded</code>) whose body opens on tap. At 1440×900 all eight rows show.</p>
<h3 id="v5-canvas">V5.12 · Venue Canvas</h3>
<p>The third format, in both apps, specified in full in <a href="''' + VC + '''">the Venue Canvas guide</a>. Built: <code>canvas_patch.py</code> (the format), <code>golive.js</code> (the drum’s third value, the venue picker, the preflight row with <i>Link and fund</i>), <code>ed-glue.js</code>/<code>ed-pglue.js</code> (env: <code>venues</code>, <code>venueStatus</code>, <code>venueLink</code>, <code>get/set('venue')</code>), <code>ed-canvas.js</code> and <code>ed-canvas.css</code> (host, widget, API, simulated partner, panel), <code>ed-auto.js</code> (the <code>canvas</code> profile, <code>venue.featured</code> → C28, <code>venue.fault</code> → C29, the venue lower third), <code>ed-comp.js</code> (the VENUE CANVAS tag on the recording). Mount points: the Arena’s <code>#edCanvas</code> (under the bug and the camera, player mode) and the Producer’s <code>#hotzone</code> (under <code>#stageCards</code>, showcase or spectator of <code>PROGRAM.seat</code>). The recording draws EarnDuel’s reconstruction of the seat with the tag, because a cross-origin frame can’t be captured. Spectator V1 inherits it on its next build.</p>
<p><b>To make it real:</b> the venue’s backend per §12 of the guide; the Venue API service (ingest, OAuth, JWKS, webhooks, stream, reports, certification) per §11, §13 and §20; move <code>CANVAS.API</code>’s verification to the server; serve the widget from the venue’s origin with <code>allow-scripts allow-same-origin allow-popups</code> and origin checks.</p>
''', 'before'),
])
ho = open(P('ho_v2.html')).read()
if '+ ed-clips' not in ho:
    ho = ho.replace("                   + ed-time.js (both apps) · ed-overlays.js · ed-bx.js · ed-auto.js · ed-comp.js · ed-producer.js · ed-pglue.js</div>",
        "                   + ed-time.js (both apps) · ed-overlays.js · ed-bx.js · ed-auto.js · ed-comp.js · ed-producer.js · ed-pglue.js\n                   + ed-clips.js/.css (clip desk) · ed-canvas.js/.css (Venue Canvas, both apps) · canvas_patch (both apps)</div>", 1)
ho = re.sub(r'(<h3 id="v5-evals">V5\.5 · Evals and tests</h3>)', r'\1\n<p><b>Batch 9:</b> Arena V5 %d at rest · %d live; Producer V5 %d at rest · %d live (the dock without L5/auto/lock/layout, the clip desk’s <code>CLIPS ·</code> evals, the room-first desk). In a Venue Canvas contest the <code>VC ·</code> evals join: Arena %d, Producer %d, all passing at 1440×900 and 390×844, with <code>CANVAS.probe()</code> passing replay (200 duplicate), forgery (401) and a pulled gap. The widget is driven through its frame in the tests: SHORT, PLACE, a verified fill on the board.</p>' % (EV['a_rest'], EV['a_live'], EV['p_rest'], EV['p_live'], EV['a_vc'], EV['p_vc']), ho, count=1) if 'Batch 9:</b> Arena' not in ho else ho
if 'Decision · the Producer’s tabs' not in ho:
    ho = ho.replace('<h3 id="v5-open">V5.6 · Open items</h3>\n<ul>\n', '<h3 id="v5-open">V5.6 · Open items</h3>\n<ul>\n<li><b>Decision · the Producer’s tabs.</b> Proposed: Director (with the alert queue) · Audience (Social + Integrity) · Clips · Show (Sponsors, Show kit, Motion, Settings); Seats into the source tiles, or the Venue tab in a canvas contest. Waiting for your call.</li>\n<li><b>Decision · Venue Canvas commercials.</b> Tiers, rev share (15% / 12%), the $10 bounty and the funding mode (sponsor · paper · self) in guide §3 are a proposal; counsel reviews the funding mode before the first show.</li>\n<li><b>Venue Canvas · the recording.</b> A cross-origin widget can’t be captured into the program recording; the compositor draws EarnDuel’s reconstruction with a VENUE CANVAS tag. A venue-side render feed (a video track from the venue) is the way to put the real canvas on the recording.</li>\n', 1)
open(P('ho_v2.html'), 'w').write(ho)

# ================= Auto-Producer pipeline =================
ap = open(P('ap_body.html')).read()
if '<td>C28</td>' not in ap:
    i = ap.index('<tr><td>C27</td><td>comeback</td>'); j = ap.index('</tr>', i) + len('</tr>')
    ap = ap[:j] + '\n<tr><td>C28</td><td>venue.featured</td><td>Lower third “ON THE JUPITER CANVAS · VERIFIED FILL · 60 S LATE” and a cut to that seat’s canvas</td><td>L3</td><td>6 s</td><td>—</td><td>2 min per seat</td><td>Venue Canvas only</td><td>cut</td></tr>\n<tr><td>C29</td><td>venue.fault</td><td>Alert “JUPITER CANVAS · RECONNECTING · FALLBACK”, cut to the stage (R114)</td><td>L5</td><td>alert hold</td><td>1</td><td>1 min</td><td>Venue Canvas only</td><td>stage</td></tr>' + ap[j:]
if '<b>Venue Canvas</b> (R100' not in ap:
    a = '<tr><td><b>Solo</b> (field 1, R29)</td>'
    ap = ap.replace(a, '<tr><td><b>Venue Canvas</b> (R100–R119)</td><td>C28, C29; every seat-derived event read 60 s late; fills only once verified</td><td>C5–C7, C16, C23 (no cards, no live copy), C24 (the canvas is the screen)</td><td>The seat’s canvas in spectator mode, 60 s late; the stage in showcase mode between rounds and on a fault</td></tr>\n' + a, 1)
ap = ap.replace('Rendering the clip files and thumbnails is the media service (SEAM, §16).', 'Since batch 9 every clip opens in the Producer: the archetype in four formats and three variants, the animated cover, and a 14 s video cut from the program recording, saved as MP4 or WebM, or sent to air as an L4 replay (C19 airs the round’s best at the break). Server-side rendering and publishing to socials remain the media service (SEAM, §16).')
open(P('ap_body.html'), 'w').write(ap)
patch('ap_body.html', [
 ('id="s18c"', '<section id="s19">', '''<section id="s18c"><p class="partno">Section 18c · batch 9</p><h2>Replays, and the Venue Canvas profile</h2>
<p><b>Replays.</b> C19 now fires three L4 moments at the break: the trade of the round, then <b>the round’s best moment as a replay</b> (<code>L4('clip')</code>, rank 6), then the leaderboard. The replay is the top-scored clip of the round, drawn as its thumbnail archetype with the motion presets, with a REPLAY tag; the compositor records the same still. Every moment now keeps its call and its data (P&amp;L, the combo count, net, the previous leader, the round, the tally), so a clip names who, what and how much from the event itself (T0 rule 4).</p>
<p><b>Venue Canvas.</b> A third profile, <code>canvas</code> (<a href="''' + VC + '''">the Venue Canvas guide</a>). Verified venue fills feed the same fill, stop, lead and drawdown cues as Open Floor, 60 s late. Two new events come from the canvas host: <code>venue.featured</code> (the latest verified venue fill the room may see) → <b>C28</b>, the venue lower third and a cut to that seat’s canvas, once per seat every 2 minutes; and <code>venue.fault</code> → <b>C29</b>, an alert and a cut to the stage while EarnDuel’s fallback covers the canvas. The director cuts to a seat’s canvas in spectator mode; the profile line reads VENUE CANVAS · JUPITER. The catalogue is C1–C29.</p>
</section>

''', 'before'),
])
ap = open(P('ap_body.html')).read(); ap = ap.replace('C1–C27', 'C1–C29'); open(P('ap_body.html'), 'w').write(ap)

# ================= Time pipeline =================
patch('tp_body.html', [
 ('id="t16c"', '<section id="t17">', '''<section id="t16c"><p class="partno">Section 16c · batch 9</p><h2>The clock inside a venue’s canvas</h2>
<p>In a Venue Canvas contest the stage is a partner’s app, and it still shows <b>one clock</b> (R80, R105). The host sends the widget a <code>clock.frame</code> — the LED text, the band as <code>tone</code> (calm · late · last · amber · red · zero · held), the timeline label, the segment and the round — whenever the frame changes, at most every 250 ms, from the same <code>TIME.now()</code> the LED, the timeline and the scorebug read. The widget draws it; it never counts down on its own. Bells, round starts, tap-outs and cuts reach the canvas as <code>announce</code> from <code>TIME.on</code>’s <code>clock.bell</code> and <code>clock.segment</code>. The trading state follows the clock too: <b>locked</b> in the pre-show and breaks, <b>open</b> between the bells, <b>halted</b> when the producer holds, and the venue enforces it on its server by the bell’s timestamp (R106). An eval checks the widget’s LED against <code>TIME</code> to the second and the tone. The full protocol is in <a href="''' + VC + '''#v9">the Venue Canvas guide §9</a>.</p>
</section>

''', 'before'),
])
print('docs patched for batch 9')
