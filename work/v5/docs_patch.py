"""Sync the four documents with batch 8: Spectator V1, the broadcast kit (second pass), the show kit, Go live quick game.
Idempotent: every insertion is keyed by a marker and skipped if already present."""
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

SP = 'https://claude.ai/artifact/AjWAqq2A2i1NzFcHtumtrL'
AP, TP = 'https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi', 'https://claude.ai/artifact/D4nQvPnEMqQvH7FhLeY1be'

# ================= Rulebook V2 =================
RULES = [
 ('R90', 'The viewer is read-only.', 'A spectator link opens the viewer role: no trading, no acting as a seat, no setup, no production. The viewer’s only writes are their own copies, follows, reminders and chat.', 'Spectator V1 · <code>ROLE.VIEWER</code>, <code>rights()</code>'),
 ('R91', 'A copy joins the order at the lock.', '“This trade” joins the trader’s decision on the card in its window (the viewer does not see the side while it is sealed), or the trader’s next card. A filled order is never joined at its price: same order, same price, or not at all.', 'Social V2 copy sheet 66:1257 · <code>SPEC.fillsOf</code>'),
 ('R92', 'A copy is folded at the live edge.', 'The copy ledger is a pure function of the tape and the contest clock’s live edge. A replay moves the viewer’s playhead only; it never un-happens a copy, and copying is off until the viewer is back to live.', 'the replay eval · <code>SPEC.liveT</code>'),
 ('R93', 'Copies from $10, with a round loss cap.', 'The minimum is $10; a loss cap is required (default 3 × the per-trade risk) and the copy stops when realised losses reach it; skip if the price moved more than 0.5% before the fill (on by default); pause and stop are the viewer’s, and stopping exits the open copy at market.', 'C1 copy sheet 61:3214 · R57'),
 ('R94', 'A full card is skipped, never partly filled.', 'Copy capacity per card is 1.5% of the market’s liquidity (R57). A card at capacity is skipped for new copiers and the receipt says so.', 'capacity meter 66:1151'),
 ('R95', 'The basket follows the score.', 'The top three by EarnDuel Score, weighted by score above 50, no trader above 40%, rebalanced each round, one loss cap for the basket.', 'copy sheet · basket 66:1368'),
 ('R96', 'The room is sealed until the lock.', 'Where the room is, who is on the card and the research card read “face down” while the card’s window is open, and reveal at the lock with the seats’ decisions (R56).', 'Now on the card 115:14197'),
 ('R97', 'A scene is one tap.', 'The nine B5 scenes set the program source, the layers and the moment together (Shift+1…9). Taking a scene holds the auto-producer’s graphics until the producer releases it.', 'B5 28:1908 · <code>BX2.scene</code>'),
 ('R98', 'An L4 moment takes L2 off, except what its scene keeps.', 'Starting soon keeps Partners; the break keeps the tape, Partners and the BREAK bug; the countdown is an L5 piece over the armed scorebug. With the scorebug off, TIME rises to y54.', 'B0 22:1130 · amends R66'),
 ('R99', 'The kit is generated, not typed.', 'Every pass, credential, placard and thumbnail is drawn from the contest’s data. Serials read ED-{show}{yy}-{QF|FN|CH}-{seed}; the QR carries the claim link and the serial at error correction H. Fight words (Combo, Belt holder, Tapped out) are for the competitive layer only; money verbs stay literal.', 'Invites &amp; IRL 45:1116 · vocabulary 3:351'),
]
rows = ''.join('    <tr><td><b>%s</b></td><td><b>%s</b> %s</td><td>%s</td></tr>\n' % (r[0], r[1], r[2], r[3]) for r in RULES)
rb = open(P('rb_v2.html')).read()
i = rb.index('<h3>The words on screen'); j = rb.rindex('</table></div>', 0, i)
if 'R90</b>' not in rb: rb = rb[:j] + rows + rb[j:]
open(P('rb_v2.html'), 'w').write(rb)
patch('rb_v2.html', [
 ('id="v2-23"', '  <h3>How V2 is checked</h3>', '''  <h3 id="v2-23">§23 · The spectator and the copy</h3>
  <p><a href="''' + SP + '''">PERCH Spectator V1</a> is the viewer’s app. Its stream is the Producer’s program, produced by the auto-producer in AUTO; its numbers are the same ledgers; the viewer is read-only (R90). Its one ledger of its own is the copy ledger: a copy joins a trader’s order at the lock and fills at their price or not at all (R91), it is folded at the contest clock’s live edge so a replay never un-happens it (R92), it starts at $10 with a required round loss cap (R93), a full card is skipped (R94), and the basket is the top three by score (R95). What the room holds on the card stays face down until the lock (R96). Pages: Watch (the stream, Now on the card, the rail: Room · Signals · Chat · My copies), Copy, League, Rooms, Hall of champions, and on a phone the Feed, the Watch tabs and You.</p>
  <h3 id="v2-24">§24 · Scenes, the show kit and the fight words</h3>
  <p>The producer’s nine styled scenes are one-tap presets (R97) and follow the B0 layer rules as amended (R98). The show kit — boarding passes in three tiers, wallet pass, email invite, post and story, credentials in four roles, the seat placard, the print spec, the contest thumbnail, the lockups, the app icon and the sticker sheet — is generated from the contest (R99). In the Arena the standings carry the fight words where they belong: <b>3× COMBO</b> for three or more profitable fills in a row, <b>BELT HOLDER</b> on the champion, <b>TAPPED OUT</b> for a seat out on drawdown; a seat cut at a round keeps <b>CUT R</b><i>n</i>. <b>Slip</b> (for PASS) is in the Figma vocabulary and is not adopted: the ticket’s action bar is left for a decision.</p>
''', 'before'),
])
rb = open(P('rb_v2.html')).read()
rb = re.sub(r'<h3>How V2 is checked</h3>\s*<p>.*?</p>', '''<h3>How V2 is checked</h3>
  <p>Arena V5 runs 109 evals at rest and 114 live (the V3 evals with R4/R6 amended, the V5 frame’s, Go live’s, the design’s and the time pipeline’s). Producer V5 runs 204 at rest and 210 live (Producer V3’s, the sealed reveal and Open Floor ported in, the V5 frame’s, Go live’s, the design’s, the time pipeline’s, the auto-producer’s including a full rehearsal with no operator, the broadcast kit’s scene and layer evals, and the show kit’s). Spectator V1 runs 53 (the viewer role, the stream is the program, the auto-producer, the score sort, one viewport, the copy ledger’s rules R91–R96, the design’s, the time pipeline’s, the auto-producer’s and the scenes’). All three pass at 1920×1080, 1440×900, 1280×800, a phone held upright (390×844) and sideways (844×390).</p>''', rb, count=1, flags=re.S)
open(P('rb_v2.html'), 'w').write(rb)

# ================= Handover V2 =================
patch('ho_v2.html', [
 ('perch-spectator-v1.html', '  <tr><td><b><a href="https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi">Auto-Producer pipeline</a></b>',
  '  <tr><td><b><a href="' + SP + '">PERCH Spectator V1</a></b> <code>perch-spectator-v1.html</code></td><td>The Producer V5 spine (contest store, ledgers, program, auto-producer), viewer role</td><td>Social V2 · Spectator V2.1 115:14070, rail tabs 115:14417, Copy 106:12112, League 106:12499, Rooms 107:12454, Hall of champions 107:13269, mobile 82:6587 · 82:7123, Social feed · copy · share 69:3550 · 69:4078 · 69:4223, components 66:1116 · 67:1251 · 61:3214</td><td>53</td></tr>\n', 'before'),
 ('V5.7 · Spectator V1', '<h3 id="v5-open">', '''<h3 id="v5-spectator">V5.7 · Spectator V1</h3>
<p>Built by <code>build_spectator1.py</code>: the Producer V5 assembly plus <code>ed-spectator.js</code> and <code>ed-spectator.css</code>. A link without a contest boots the first live contest in the store; <code>#contest=…&amp;role=viewer</code> opens a given one. <code>PED.build</code> still runs (the auto-producer needs its frame) and is hidden; the one <code>#hotzone</code> is moved, never copied, into whichever stream the viewer is on (Watch, or the Feed on a phone). The playhead follows the contest clock’s live edge (<code>CS.nowMin</code>); Replay 30 s moves it back 30 wall seconds of show time and Back to live returns it.</p>
<div class="tw"><table>
<tr><th>Region</th><th>Figma</th><th>Data</th></tr>
<tr><td>Top bar: nav, event pill (LIVE + LED), copy status chip (Copying · Paused · Following), promo</td><td>115:14071 · 61:3240</td><td>the contest, <code>TIME</code>, the copy ledger</td></tr>
<tr><td>Stream + the viewer’s overlays: copy wave toast, signal toasts, audience chip, Replay 30 s, Clip this, invite hint</td><td>115:14094</td><td>the program; waves from the top two’s fills</td></tr>
<tr><td>Now on the card: pair, card #, the window, where the room is, who holds it, in one line, Copy · Follow all · Open research</td><td>115:14197 · 68:2330</td><td>the current call; judges and fills after the lock (sealed before it)</td></tr>
<tr><td>Rail: Room (standings row V2, expanded with cam, proof strip, open position, capacity, Follow / Copy), Signals, Chat (verified), My copies + league teaser</td><td>115:14237 · 115:14417</td><td>standings by score; signals from followed and copied traders; chat seeded and event-driven, the viewer’s own messages with an attached position</td></tr>
<tr><td>Copy sheet: This trade · Auto-copy this round · Basket, and Copying · Paused · Ended; hold to confirm (1.2 s)</td><td>66:1430 · 61:3214</td><td>the copy ledger (R91–R95)</td></tr>
<tr><td>Copy page: tiles, active copies, recent fills (incl. skipped with why), who to copy, basket, copy a champion</td><td>106:12112</td><td>the copy ledger</td></tr>
<tr><td>League: standings (Copiers · Squads · Traders), your season, challenges, squads</td><td>106:12499</td><td>copiers and squads seeded (SIMULATED); your row, score and rank from your ledger; traders live</td></tr>
<tr><td>Rooms: live · upcoming · replays with the kit’s contest thumbnail; ticker rooms</td><td>107:12454</td><td>the contest store; long/short share from verified open positions</td></tr>
<tr><td>Hall of champions: belt holder hero, past champions’ battle cards</td><td>107:13269</td><td>the current contest’s champion when finished; past belt holders seeded (a Hall service is a seam)</td></tr>
<tr><td>Share: share card (closed copy, receipt, clip, invite) with a live QR, Link · Story · Post · Chats, challenge a friend</td><td>69:4223 · 67:1314</td><td>downloads capability for the PNGs</td></tr>
<tr><td>Phone: portrait (session row, Room · Signals · Chat · League, basket CTA, tab bar Feed · Watch · Copy · League · You) and landscape (action rail)</td><td>82:6587 · 82:7123 · 69:3550</td><td>same</td></tr>
</table></div>
<p>Services to build behind it: the copy execution service (pooled orders at the lock, capacity, skips), the viewer identity and follow graph, room chat with position attachment, the league and squads, the Hall, and clips. Until then each is simulated or seeded, and says so where it matters (R69).</p>

<h3 id="v5-bx2">V5.8 · The broadcast kit, second pass</h3>
<p><code>ed-bx2.js</code> / <code>ed-bx2.css</code>, in the Producer and the Spectator. B1 placements (bug at x1638, sponsor tab at x112, lower thirds on the 966 baseline, left third at y560); the bug’s LIVE · REPLAY · BREAK · HELD states; the six lower thirds’ Figma copy (seed and avg R on Trader, this round on Stat, volatility on Market, a guest caller on Caller); L5 copy (eliminated; TIME shows the round length); the Widget/Leaderboard redesign with sparklines; the strips (the activity tape now lists what traders do with each card; Markets and Partners added; Partner markets kept); B5 scenes 1–9 with the starting-soon and break cards (R97); B0 layer rules as amended (R98); B7 motion (L3 accent, wipe and stagger; L5 drop and glow; versus slam; countdown punch and drain; the lock stinger). The Producer’s own alert queue now follows B0: P0 tapped out and TIME, P1 lead, P2 stop, P3 big fill (≥ $500), P4 combo and card; holds 4 s (combo 3, tapped out 5, TIME 8) with a 600 ms gap.</p>
<p>The overlay is morphed zone by zone (<code>OVX.apply</code>) instead of being rebuilt on every clock tick, so enter and exit motion plays and the tape crawl never restarts. The compositor (<code>compDraw</code>) is redrawn to the same geometry: bug, LED clock, sponsor tab, L3 with its icon and value block, the new leaderboard, poll, caller and race bar, the starting-soon and break cards, the countdown ring, the scrim, the alert with its border and glow at y170/y54, the four strips and the stinger. Other L4 moments are drawn as a titled card; element capture (Chrome) records the frame exactly.</p>

<h3 id="v5-kit">V5.9 · The show kit</h3>
<p><code>ed-kit.js</code>, opened from the Producer’s <b>Show kit</b> tab. Seventeen artworks, generated as SVG at print or platform size: boarding pass (Qualifier · Finalist · Champion, 1650×600 = 5.5×2 in at 300 dpi), wallet pass, email invite, post 4:5, story 9:16, credentials (Player, Crew, Press, Guest; 900×1200 = 3×4 in), seat placard, print spec (dieline, safe zone, micro-perf, crop marks), the contest thumbnail, the horizontal lockups (dark, volt), the stacked lockup, the app icon and the sticker sheet. Venue, city and date are set in the sheet; everything else comes from the contest (names, seeds, seats C-nn, tiers by stage, record, serials). The QR is real (qrcode-generator 1.4.4 from cdnjs, ECC H, with a quiet zone and the centre mark; decoded in the tests); offline it falls back to a marked placeholder. The barcode is the Figma’s decorative strip. Downloads: one SVG, or the kit as a .zip (every artwork for every seat, <code>merge.csv</code> for the print shop’s variable data, <code>PRINT-NOTES.txt</code>). The SVGs set type in Unbounded, Geist and Geist Mono: install them or outline type before PDF/X-4. Rooms in the Spectator use the same thumbnail generator.</p>

<h3 id="v5-quick">V5.10 · Go live · quick game</h3>
<p>Figma 195:5439 is not a separate mode: it is Go live with Start = Instant and Sponsorship = Off on step 4. Built in <code>golive.js</code>, in both apps: skipped steps read OFF at 55%; step 4 reads READY unless something blocks; the header reads START · INSTANT · WHEN YOU HOLD with no LED; the pre-flight list is Sponsorship, Cameras, Mics (naming who is muted), Markets, Partners and Clip desk (Seats appears only when it needs a look); the Unsponsored show card; the hold is volt when ready and takes 1.5 s; the footer names the path. The Producer’s disabled hold button, which the V3 base painted red, now reads as disabled.</p>
''', 'before'),
])
ho = open(P('ho_v2.html')).read()
ho = ho.replace('<td>191 at rest · 197 live</td>', '<td>204 at rest · 210 live</td>')
ho = re.sub(r'<h3 id="v5-open">V5\.6 · Open items</h3>\s*<ul>.*?</ul>', '''<h3 id="v5-open">V5.6 · Open items</h3>
<ul>
<li><b>Decision · the rehearsal pace.</b> The rehearsal tape runs at 20×, so a 60 s window passes in 3 s of tape and many rehearsal windows void; at 20× a break is 15 wall seconds and the auto-producer squeezes the lower-priority break graphics. Proposed: slow the tape to 1× while a window is open. Not decided. The Spectator follows the contest’s own pace, so a viewer at a rehearsal sees 20× too.</li>
<li><b>Decision · P1–P4</b> from the Time pipeline (Last call, the time bank, final-five escalation, short windows only for spectacle).</li>
<li><b>Decision · Slip.</b> The Figma vocabulary replaces PASS with SLIP on the action bar; not adopted until decided (PASS is not a money verb, so R72 allows it).</li>
<li><b>Deviations from Figma, deliberate:</b> the phone’s basket CTA is a volt tint, not solid volt (the handbook’s 5% volt rule); the versus kicker says ROUND n, not BOUT n (the format is a field, not pairings); the email invite is a design comp (SVG), the ESP’s HTML build is a seam; the barcode encodes nothing.</li>
<li><b>Seeded, and marked:</b> the copier league, squads and challenges’ history; past belt holders in the Hall; chat handles; cameras on other seats in pre-flight.</li>
<li>The compositor draws L4 moments other than the countdown, starting soon and the break as a titled card; element capture records the frame exactly.</li>
<li>The Arena still carries the producer’s code, unreachable; the Producer is where it runs.</li>
</ul>''', ho, count=1, flags=re.S)
ho = re.sub(r'(<h3 id="v5-evals">V5\.5 · Evals and tests</h3>)', r'\1\n<p><b>Batch 8:</b> Arena V5 109 at rest · 114 live; Producer V5 204 at rest · 210 live (adds BX2 · scenes and layer rules, KIT · the show kit); Spectator V1 53 (SP · viewer role, program, auto-producer, score sort, one viewport, copy ledger R91–R96, basket cap, design; TP; AP; BX2). All pass at 1920×1080, 1440×900, 1280×800, 390×844 and 844×390. The show kit’s QR codes are decoded with OpenCV in the tests.</p>', ho, count=1) if 'Batch 8:</b> Arena' not in ho else ho
ho = ho.replace('v3.html (Producer V3) ─► build_producer5.py', 'v3.html (Producer V3) ─► build_producer5.py', 1)
if 'build_spectator1.py' not in ho:
    ho = ho.replace('</div>\n\n<h3 id="v5-map">', '''
producer-v5 assembly ─► build_spectator1.py ──────────────────────► perch-spectator-v1.html
                   + ed-spectator.css · ed-spectator.js (viewer role, copy ledger, pages)
all three          + ed-bx2 (scenes, layer rules, motion, OVX morph, compositor) · ed-kit (show kit) · golive (quick game)</div>

<h3 id="v5-map">''', 1)
open(P('ho_v2.html'), 'w').write(ho)

# ================= Auto-Producer pipeline =================
patch('ap_body.html', [
 ('id="s18b"', '<section id="s19">', '''<section id="s18b"><p class="partno">Section 18b · batch 8</p><h2>Scenes and the producer’s hand</h2>
<p>The nine Figma B5 scenes are one-tap presets in the Producer (the L4 pop, and Shift+1…9). A scene sets the program source, the layers and the moment together; taking one while the director runs in AUTO or ASSIST holds the director’s graphics (<code>AUTO.kill</code>) so the scene is not undone on the next event, and <b>Release · back to auto</b> hands the graphics back (R97).</p>
<div class="tw"><table><tr><th>#</th><th>Scene</th><th>Program</th><th>Layers</th><th>Director trigger</th></tr>
<tr><td>1</td><td>Starting soon</td><td>none (brand gradient)</td><td>starting-soon card (LED to the bell, schedule), Partners strip</td><td>pre-show · timed</td></tr>
<tr><td>2</td><td>Walk-out · versus</td><td>camera</td><td>versus slam; no bug, no scorebug</td><td>round_ready (C2)</td></tr>
<tr><td>3</td><td>Countdown</td><td>chart</td><td>countdown on L5 over the armed scorebug and bug</td><td>round_start −3 s</td></tr>
<tr><td>4</td><td>Live round · events</td><td>the leader’s chart</td><td>bug, scorebug, tape + partner markets, leaderboard, trade alert, lead change</td><td>live play</td></tr>
<tr><td>5</td><td>Head-to-head</td><td>camera</td><td>poll (0.8×), caller (0.85×), race bar together — the one place several L3 graphics share the frame</td><td>hotkey</td></tr>
<tr><td>6</td><td>Round results</td><td>chart under a scrim</td><td>TIME at y54, results; scorebug and strips off</td><td>round_end</td></tr>
<tr><td>7</td><td>Bracket update</td><td>camera under a scrim</td><td>bracket</td><td>round_end +</td></tr>
<tr><td>8</td><td>Break</td><td>none (amber gradient)</td><td>BREAK bug, the LED, trade of the round, leaderboard, up next; tape + Partners</td><td>break · timed</td></tr>
<tr><td>9</td><td>Champion</td><td>camera</td><td>champion; no bug</td><td>session_end</td></tr></table></div>
<p>The layer rule is amended (R98): an L4 moment takes the scorebug and the strips off, except what its scene keeps. The fallback alert queue that runs when the director is off now uses the B0 table (priorities P0–P4, holds, the 600 ms gap, big fill at $500), the same as the director’s. The overlay is morphed zone by zone so the motion the director times actually plays; the Spectator shows the same program to viewers.</p>
</section>
''', 'before'),
 ('batch 8 · Spectator V1', '<p>House rule (from the Rulebook): a change to the pipeline lands here first', '<ul><li><b>Batch 8 · Spectator V1</b> (<a href="' + SP + '">artifact</a>): the viewer’s stream is this pipeline’s program, run in AUTO; Rulebook V2 §23–§24 and R97–R98; Handover V2 §V5.8.</li></ul>\n', 'before'),
])

# ================= Time pipeline =================
patch('tp_body.html', [
 ('id="t16b"', '<section id="t17">', '''<section id="t16b"><p class="partno">Section 16b · batch 8</p><h2>The spectator’s clock, and the countdown on L5</h2>
<p><b>The live edge.</b> The Spectator’s playhead is the contest record’s own clock (<code>CS.nowMin</code> at the record’s pace), not a local timer: if the tab sleeps, the next paint snaps back to the edge. Replay 30 s moves the viewer’s playhead back 30 wall seconds of show time (× the pace); the LED, the scorebug and every graphic follow it, and the bug reads REPLAY. The copy ledger never follows the playhead: it is folded at the live edge (R92), so a replay cannot un-happen or pre-empt a copy.</p>
<p><b>The countdown is an L5 piece.</b> 3 · 2 · 1 · TRADE sits over the armed scorebug (scene 3). Each digit punches in over 180 ms; the ring drains linearly across each 1 000 ms tick; TRADE bursts its rays and the piece leaves 1.1 s later (3.6 s in all). It still reads the one clock (R80): the digits are the wall seconds left before the bell.</p>
<p><b>Starting soon and the break</b> carry the LED at their own size (160 px and 99 px): teal before the show, amber in the break, the same frame as the scorebug.</p>
</section>
''', 'before'),
])
print('docs patched')
