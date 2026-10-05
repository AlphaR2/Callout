"""Rulebook V2 and Handover V2: the V1 documents carried whole, re-dressed in the EarnDuel document style,
with V2's sections in front, the rules V2 touches marked where they stand, and a merge log at the end."""
import re, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from retone import sub_colors, sub_fonts
D = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(os.path.join(D, f)).read()
MARK = rd('mark-symbol.svg').strip()
SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>' + MARK + '</defs></svg>'
FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;700&display=swap" rel="stylesheet">'
DOCFIX = '''
body{background:var(--ed-ink-950)!important;color:var(--ed-paper)!important;font-family:var(--ed-font-body)!important}
h1,h2{font-family:var(--ed-font-display)!important;letter-spacing:-.02em!important;color:var(--ed-paper)}
h1{font-weight:700!important} h2{font-weight:600!important} h3,h4{font-family:var(--ed-font-body)!important;font-weight:600!important}
code,pre,.flow,.k,.does,th,.partno,.st{font-family:var(--ed-font-mono)!important}
.edtop{display:flex;align-items:center;gap:14px;margin:0 0 18px} .edtop .mark{width:48px;height:48px} .edtop span{font-family:var(--ed-font-mono);font-weight:500;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ed-ink-300)}
.v2tag{display:inline-block;margin-left:6px;padding:2px 6px;border-radius:6px;background:var(--ed-signal-a14);color:var(--ed-brand-signal);font-family:var(--ed-font-mono);font-weight:500;font-size:10px;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap;vertical-align:1px}
.v2note{display:block;margin-top:4px;color:var(--ed-brand-signal);font-size:.92em}
.tw{overflow-x:auto;border:1px solid var(--ed-ink-700);border-radius:14px;background:var(--ed-ink-900);margin:10px 0 18px}
.tw table{margin:0;min-width:720px} .tw th,.tw td{padding:10px 12px;border-bottom:1px solid var(--ed-ink-700);vertical-align:top;text-align:left} .tw tr:last-child td{border-bottom:0}
.flow{font:12px/1.6 var(--ed-font-mono);color:var(--ed-ink-300);background:var(--ed-ink-900);border:1px solid var(--ed-ink-700);border-radius:10px;padding:14px 16px;white-space:pre;overflow:auto;margin:10px 0 16px}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}@media(max-width:800px){.grid2{grid-template-columns:1fr}}
.box{background:var(--ed-ink-800);border:1px solid var(--ed-ink-700);border-radius:10px;padding:12px 14px;min-width:0} .box pre{margin:0;overflow:auto;white-space:pre} .box .k{display:block;margin-bottom:6px}
.mergelog li{margin:6px 0} .mergelog b{color:var(--ed-paper)}
section.v2{border-top:2px solid var(--ed-brand-signal)!important}
nav{max-width:100vw;box-sizing:border-box;min-width:0}
table{display:block;overflow-x:auto;max-width:100%} .tw table{display:table;max-width:none}
'''
def dress(html, title):
    m = re.search(r'<style>(.*?)</style>', html, re.S); css = m.group(1)
    css = sub_fonts(css).replace("Spectral,Georgia,serif", "var(--ed-font-body)").replace("'IBM Plex Mono',monospace", "var(--ed-font-mono)").replace("'IBM Plex Mono'", "var(--ed-font-mono)")
    css = re.sub(r'\{([^{}]*)\}', lambda mm: '{' + sub_colors(mm.group(1)) + '}', css)
    css = re.sub(r':root\{([^{}]*)\}', lambda mm: ':root{' + sub_colors(mm.group(1)) + '}', css)
    css = re.sub(r"(--[a-z0-9]+):(#[0-9A-Fa-f]{3,8})", lambda mm: mm.group(1) + ':' + sub_colors(mm.group(2)), css)
    head = '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>' + title + '</title>\n' + FONTS + '\n<style>\n' + rd('ed-kit.css') + '\n' + css + '\n' + DOCFIX + '\n</style>'
    body = html[html.index('<body>') + 6:html.rindex('</body>')]
    body = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', body)
    return head, body
LOG = '''<ul class="mergelog">
<li><b>Batch 0 · gap map.</b> Every Figma frame and component set against the V3 apps: exists, partial, missing or conflict; conflicts C1–C8 resolved, design wins on look and on rules shown on screen.</li>
<li><b>Batch 1–2 · the kit.</b> Tokens, fonts, motion scale, mark, 28 icons, the component primitives; <code>retone</code> maps every V3 colour to its token.</li>
<li><b>Batch 3 · Arena V5.</b> The Trader V2.1 frame around Arena V3's engine (desktop, portrait, landscape); the card in seven states; the ticket; the consent sheet; the copier desk; standings by score; Go live V3. Rules R4, R6, R20/R34, R43, R57 and the table blind amended.</li>
<li><b>Batch 4 · Producer V5.</b> The sealed reveal and Open Floor ported onto Producer V3 (FIRST and FADE retired); the same rules; the Producer V4.2 frame around the V3 console; broadcast layers L1–L5; the vision mixer's PVW/TAKE; the L3 cryptex; L4 moments; the L5 alert queue; the right rail; the phone's deck; Go live V3; the compositor redrawn.</li>
<li><b>Batch 5 · these documents.</b> Rulebook V2 (rules amended and added, R64–R69) and Handover V2 (build, map, data, services, evals, open items); V1 of each points here.</li>
<li><b>Batch 6 · checks.</b> Design evals (R68) in both apps; parity and frame evals; flows at five sizes; published as new artifacts.</li>
<li><b>Batch 7 · the show produces itself.</b> Go live reaches the end with one-tap fixes; the player accordion in the room; the Producer's bottom bar at every size; the broadcast kit (ed-bx); the <b>time pipeline</b> (TIME, R80–R89: one clock, bands at 60/10/5 s, the timeline in unison, holds, pacing) in both apps; the <b>auto-producer</b> (AUTO, R70–R79: events → detectors → C1–C27 → guards → traffic → director → companions, AUTO · ASSIST · MANUAL) in the Producer; both pipelines as their own documents, with this rulebook and the handover pointing to them.</li>
<li><b>Batch 8 · the viewer, the kit, the scenes.</b> <b>PERCH Spectator V1</b> on the Producer spine (viewer role, the program as the stream, the copy ledger R90–R96, Watch · Copy · League · Rooms · Hall of champions, phone portrait and landscape, the social feed and share); the broadcast kit’s second pass (B1 placements and copy, B5 scenes as one-tap presets R97, B0 layer rules R98, B6 strips, B7 motion, the overlay morph, the compositor redrawn); the <b>show kit</b> (passes, wallet, email, post, story, credentials, placard, print spec, thumbnails, lockups, app icon, stickers; live QR; zip with merge CSV) R99; Go live · quick game (195:5439); the fight words in the Arena (Combo, Belt holder, Tapped out).</li>
<li><b>Batch 56 · the stuck pass, fixed (5 Oct).</b> The console's API calls carry its sign-in; a pass link exists only once it can travel (R302).</li>
<li><b>Batch 55 · invitees need no account (5 Oct).</b> The public pass site earnduel-pass serves passes and the invitee API only (R301).</li>
<li><b>Batch 54 · P1: the room service, and passes travel (5 Oct).</b> The room contract, fixtures and /v1 API on Neon; the first preview deploy; a pass opened on another device finds its room and takes its seat (R300).</li>
<li><b>Batch 53 · Live Rooms P0 begins (5 Oct).</b> Portable paths, a release build that never names the test seat, public/ and vercel.json, the CI gate, and credentials in the Keychain.</li>
<li><b>Batch 52 · the invite-room boarding pass (5 Oct).</b> The founder chose option A: INV → the first round, the room’s name and where it is; no sample city anywhere in the kit (R299).</li>
<li><b>Batch 51 · handoff item 3 (4 Oct).</b> The seat check names only the live formats and, in Paper, a paper account (R298). The boarding pass artwork waits for the founder’s call; a proposal for invite-only rooms is in Figma.</li>
<li><b>Batch 50 · handoff item 2 (4 Oct).</b> The live Phoenix feed verified from the founder’s Mac; Paper now starts on synthetic prices and live Phoenix is the host’s explicit choice (R297). A pass opened in a browser that does not have its room shows a holding screen with only what the link carries (R296), designed in Figma first.</li>
<li><b>Batch 49 · settled on the founder’s machine (4 Oct).</b> The project moved to Claude Code and the slow checks ran in full. R263 amended: news wins (a colour visit leaves from the home shot; play-by-play may cut in), and its check reads the order of cues. R295 built: the program is never mirrored; self-views stay mirrored. R256 amended: the take’s peak is measured before encoding, and CI measures a programme with a voice over 60 s.</li>
<li><b>Batch 48 · Paper: every market, leverage per market, the new terminal (3 Oct).</b> R271–R273 built: a searchable catalogue of Phoenix's markets (rehearsal list when Phoenix cannot be reached), markets added live, leverage capped at the lower of the room's cap and the market's maximum, and the Paper terminal reskinned from a Figma design (market left, me right, house rulers for margin and leverage, LED round clock); on air the Paper 16:9 is that trader's own terminal. R270 proposed with five more cards for the round (Overlay Sequencing §17). The New contest flow is proposed for the founder's go-ahead.</li>
<li><b>Batch 47 · Paper parity, the session bar, round one planned (3 Oct).</b> Paper now draws on the stage grid like Open Floor (the field trades Paper under its own seat ids; zone C is the Paper market; Paper's events become the alerts and sounds; the desk floats outside the hot zone). R267–R269 built: one clean end path with End the show at the result, the last take kept in the browser and reopenable from the session bar, and Start a new contest when the contest has already run. R263–R266 proposed: round one's cue sheet L1–L13 (Overlay Sequencing §17), for the founder's go-ahead.</li>
<li><b>Batch 46 · the pre-show cue sheet (built, 3 Oct).</b> R259–R262. Producer V7's pre-show runs on numbered cues Q1–Q9 in one queue with two tracks (play-by-play reacts, colour fills): Starting soon (L4), Lineup, Bracket (how it works), Full bracket, table lineups alternating with the bracket, the Quad of a table once 3 of its 4 seats are ready, a Split per player with a trading window, a Duel when two players have met on the ledger, and the Bell with the tables either side of the countdown. Tables of four, snake-seeded (decision A). Triggers settle 2 s; cues keep their minimum hold; the run log (Director → Stage, Copy, Save .txt) writes each cue's layout, zones, trigger and why. Overlay Sequencing §16.</li>
<li><b>Batch 45 · the V7 stage (built, 2 Oct).</b> Producer V7 draws its program as the stage grid on one canvas from the show clock, shared by the screen and the take: eleven layouts picked by the brain with a logged reason, clock-driven motion, the S0–S14 and B1–B3 sound in the take with voice-first ducking, the sting budget and a −1 dBTP limiter, and the Stage desk under Director (R248–R258 built; R256’s LUFS check pending).</li>
<li><b>Batch 44 · Live Rooms (proposed).</b> R232–R258: Fours, the timeline waits for the bell, the server keeps the book, one room contract, the watch link is a page, identity on the server, load before invites, the stage grid, motion and sound on the show clock (R251–R258).</li>
<li><b>Batch 43 · the rail.</b> R231: the side pane folds into four icons with bottom sheets.</li>
<li><b>Batch 42 · the watch player, New contest, the test seat, the phone console.</b> R227 to R230.</li>
<li><b>Batch 41 · the camera waits for Go live.</b> R226, and an end-to-end release test.</li>
<li><b>Batch 40 · the live watch link, a minimal console.</b> R224, R225.</li>
<li><b>Batch 39 · the host plays from the console.</b> R223.</li>
<li><b>Batch 38 · the take, one setup, the watch link.</b> R220–R222.</li>
<li><b>Batch 37 · steady video, the host plays, invitations, the ledger.</b> R216–R219.</li>
<li><b>Batch 36 · doors and the bell.</b> Go live opens the doors; the host rings the bell (R215).</li>
<li><b>Batch 35 · the split in every format.</b> Paper and Venues (R214).</li>
<li><b>Batch 34 · no flicker.</b> The split is placed by style rules, never a timer (R213).</li>
<li><b>Batch 33 · the split tile.</b> The trader stands beside the screen (R212).</li>
<li><b>Batch 32 · V7: Paper built.</b> Separate IRL/marketing format on Phoenix + Jupiter (R208), the simulated stamp (R210), V7 = V6 + Paper with V6 as fallback (R211).</li>
<li><b>Batch 31 · Paper format (proposed).</b> Shared engine and qualifier tier (R208); score floor (R209).</li>
<li><b>Batch 30 · the raise.</b> Investment memo, non-custodial v1 (R207).</li>
<li><b>Batch 29 · the ledger headline.</b> Six live totals under the nav (R206).</li>
<li><b>Batch 28 · desks.</b> Every room is a trading desk: desk P&amp;L, volume and fees on Solana (R205).</li>
<li><b>Batch 27 · the old way vs EarnDuel.</b> One hero graphic under the hero: the tangle, the record, the deliverables (R204).</li>
<li><b>Batch 26 · deliverable heroes.</b> 47 graphics, 8 invite pieces per seat, 16 seats from one screen, each with real captures (R203).</li>
<li><b>Batch 25 · landing page.</b> Outcomes and deliverables first, a full venues section, the exact mark (R200–R202, §43).</li>
<li><b>Batch 24 (design) · overlay sequencing.</b> The story brain: storylines, action-score cuts, segment rundowns, seven new overlays (R188–R199 proposed, §42).</li>
<li><b>Batch 23 · the take stops flickering; one app.</b> One source per take at 1080p; standing graphics change in place; the camera fills the frame; the considering pill retired; Screen says Open Floor only; the director prefers a live picture; the Producer is home (R180–R187, §41).</li>
<li><b>Batch 22 (plan) · the Leaderboard and Identity API.</b> One contract, identity first; Privy for sign-in and wallets; Helius for watching; a hash-chained ledger on the contest clock; rank_by locked at the first bell (R170–R179, §40).</li>
<li><b>Batch 21 · the Spectator is the end product.</b> Built from the Producer; follows the Producer’s air; a seat on air is the trader, not the chart; the multiview in Auto; the player’s camera; the slim When card; the pass at its proportions (R163–R169, §39).</li>
<li><b>Batch 20 · pre-show drum; only Go Live ends the take.</b> A PRE-SHOW drum sets the pre-show; Chrome’s Stop sharing no longer ends the show (R161–R162, §38).</li>
<li><b>Batch 19 · Open Floor shares a screen.</b> One share, a window only; the live screen is the program; no Reveal view in Open Floor (R160, §37).</li>
<li><b>Batch 18 · the take carries the show.</b> Element capture made eligible; every scene rasterized into the take; the strips crawl; the lineup holds the round and the bracket every round (R157–R159, §36).</li>
<li><b>Batch 17 · Producer V6.</b> The Arena folds into the Producer: three faces, seats’ rights enforced, all 133 Arena checks passing on V6 (R155); the Room tab (R156, §35).</li>
<li><b>Batch 16 · the voice, the wrist and the take.</b> One designed waveform everywhere audio plays (R152); copy trading on the watch (R153); a take is never a blank file (R154, §34).</li>
<li><b>Batch 15 · the seat check hands on.</b> No dead end after the account step: each step goes to the next missing one, a blocked Go live opens the seat check, sponsorship starts Off (R150); a cut lights its tile at once (R151, §33).</li>
<li><b>Batch 14 · Venues on the live program.</b> The venue canvas sits under EarnDuel’s overlays in the Producer, as in the recording (R148); evals never end a live show (R149); the lineup pill names the format (§32).</li>
<li><b>Batch 13 · the seat check.</b> Player onboarding as one pipeline for every format (sign in, photo, camera, microphone, rules, account); one EarnDuel ID through Privy, venue accounts as links, KYC before payouts (R140–R147, §31).</li>
<li><b>Batch 12 · asked, cleared, in step.</b> Overlays follow the run of show (R135); going live is asked for (R136); ending a show clears the stage (R137); the recording draws the real mark (R138); drums pick by tap (R139); the third format reads “Venues” (§30). Sponsorship and prize pots specified (R128–R134, §29).</li>
<li><b>Batch 11 · their venue, our overlays.</b> The venue brings its app and its logo; EarnDuel brings every overlay (R125). The venue’s own look is a paid plan (R126). The venue is a drum beside the format in Go live (R127). Go live spacing and the Producer’s Go live jank fixed (§28).</li>
<li><b>Batch 10 · the venue family.</b> Venue Canvas becomes a family: Jupiter, Meteora, Hyperliquid, NectarFi, Roots Wallet and Phoenix in one registry, with kinds, a bring-your-own-venue pipeline (applied → sandbox → conformance → certified → on air), the lineup on the stage, the compact view, Buy/Sell on spot, C30, and Venue Canvas in the Spectator. Rules R120–R124 (§27).</li>
<li><b>Batch 9 · the frame, the clip desk, Venue Canvas.</b> Producer V5: On Air slimmer and the program bigger; L5 hold, Auto, AUTO · LOCK, the layout picker and the hint removed (each lives in one place now); the <b>clip desk</b> (every mark opens: handbook archetypes in four formats and three variants, animated cover, a 14 s video from the take, save, send to air as an L4 replay, C19). Arena V5: the room first, your copiers folded. <b>Venue Canvas</b>, the third format (R100–R119): a partner venue’s app fills the stage; the manifest, VCP 1.0, the signed Venue API, sub-accounts, the trading state, C28/C29; a reference widget and a simulated partner in both apps; its own guide.</li>
</ul>'''
AMEND = {
 'R4': ('Score is return on risk; dollars shown, ties only — amended', 'V2: the EarnDuel Score is the sort (C1)'),
 'R6': ('Drawdown lock-out', 'V2: tapped out at a 15% drawdown from the peak (C2)'),
 'R20': (None, 'V2: the cut keeps the best EarnDuel Score'),
 'R34': (None, 'V2: sorted by EarnDuel Score'),
 'R43': (None, 'V2: entry is free; the seat gate stays (C3)'),
 'R46': (None, 'V2: triggered by the 15% cap'),
 'R57': (None, 'V2: copies from $10, capped at 1.5% of liquidity (C5)'),
 'R38': (None, 'V2: the clock’s colour is its band — teal, paper white in the last minute, amber at 10 s, red at 5 s, grey when held (R83)'),
 'R28': (None, 'V2: this hold is the tech hold; a broadcast hold keeps the round running (R85)'),
}
def mark_rules(body):
    for r, (_, note) in AMEND.items():
        body, n = re.subn(r'(<tr><td><b>' + r + r'</b></td><td>)(.*?)(</td>)', lambda m: m.group(1) + m.group(2) + '<span class="v2tag">Amended V2</span><span class="v2note">' + note + '</span>' + m.group(3), body, count=1)
    return body

# ---------------- Rulebook V2 ----------------
rb = re.sub(r'<aside id="v2pointer".*?</aside>', '', open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/rb.html')).read(), flags=re.S)
head, body = dress(rb, 'Arena Pipeline and Rulebook V2')
body = body.replace('<nav class="topnav" aria-label="Sections"><ol>', '<nav class="topnav" aria-label="Sections"><ol>\n  <li><a href="#v2">V2 · EarnDuel</a></li>', 1)
body = body.replace('<header class="mast">\n  <p class="partno">Part E · the tournament application</p>\n  <h1>The Arena: pipeline, workflow and rulebook</h1>',
    '<header class="mast">\n  <div class="edtop"><svg class="mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span>EarnDuel · Part E · the tournament application · V2</span></div>\n  <h1>Arena pipeline and rulebook, V2</h1>', 1)
i = body.index('<section class="part" id="what">'); body = body[:i] + rd('rb_v2.html') + '\n' + body[i:]
body = mark_rules(body)
AP, TP = 'https://claude.ai/artifact/AUGPnidrbRNWpL3pyyGkPi', 'https://claude.ai/artifact/D4nQvPnEMqQvH7FhLeY1be'
IDX = [('R64', 'Prizes go to the top 40% by score', '#v2', 'V2'), ('R65', 'Go live is four steps; only the hold is gated', '#v2', 'V2'), ('R66', 'Five broadcast layers, with traffic rules', '#v2', 'V2'), ('R67', 'A source is previewed before it is cut', '#v2', 'V2'), ('R68', 'One design system', '#v2', 'V2'), ('R69', 'A panel with no service behind it says SIMULATED', '#v2', 'V2'),
 ('R70', 'The show produces itself', '#v2-21', '§21 · the auto-producer'), ('R71', 'An event fires once', '#v2-21', '§21 · the auto-producer'), ('R72', 'One vocabulary for the producer', '#v2-21', '§21 · the auto-producer'), ('R73', 'Guards run before air', '#v2-21', '§21 · the auto-producer'), ('R74', 'The traffic rules are law', '#v2-21', '§21 · the auto-producer'),
 ('R75', 'The camera follows the story, watchably', '#v2-21', '§21 · the auto-producer'), ('R76', 'One pipeline, every format', '#v2-21', '§21 · the auto-producer'), ('R77', 'Every story leaves an asset', '#v2-21', '§21 · the auto-producer'), ('R78', 'A human can always take over', '#v2-21', '§21 · the auto-producer'), ('R79', 'The director log is the record', '#v2-21', '§21 · the auto-producer'),
 ('R80', 'One clock', '#v2-22', '§22 · the time pipeline'), ('R81', 'Three time bases: show, wall, program', '#v2-22', '§22 · the time pipeline'), ('R82', 'What ends counts down; what records counts up', '#v2-22', '§22 · the time pipeline'), ('R83', 'Bands are data: 60 s, amber at 10 s, red at 5 s', '#v2-22', '§22 · the time pipeline'), ('R84', 'The timeline and the LED move in unison', '#v2-22', '§22 · the time pipeline'),
 ('R85', 'A broadcast hold never stops the round; a tech hold adds time back', '#v2-22', '§22 · the time pipeline'), ('R86', 'A child never recolours its parent', '#v2-22', '§22 · the time pipeline'), ('R87', 'Every graphic has an expiry on the clock', '#v2-22', '§22 · the time pipeline'), ('R88', 'Pacing follows intensity', '#v2-22', '§22 · the time pipeline'), ('R89', 'The server’s receive time decides', '#v2-22', '§22 · the time pipeline')]
IDX += [(r, t, '#v2-23' if int(r[1:]) <= 96 else '#v2-24', '§23 · the spectator' if int(r[1:]) <= 96 else '§24 · scenes and the kit') for r, t in [('R90', 'The viewer is read-only'), ('R91', 'A copy joins the order at the lock'), ('R92', 'A copy is folded at the live edge'), ('R93', 'Copies from $10, with a round loss cap'), ('R94', 'A full card is skipped, never partly filled'), ('R95', 'The basket follows the score'), ('R96', 'The room is sealed until the lock'), ('R97', 'A scene is one tap'), ('R98', 'An L4 moment takes L2 off, except what its scene keeps'), ('R99', 'The kit is generated, not typed')]]
IDX += [('R100', 'A venue goes live only certified', '#v2-25', '§25 · Venue Canvas'), ('R101', 'Venue Canvas is a format, fixed at the start', '#v2-25', '§25 · Venue Canvas'), ('R102', 'The widget speaks VCP', '#v2-25', '§25 · Venue Canvas'), ('R103', 'Each surface gets its render mode', '#v2-25', '§25 · Venue Canvas'), ('R104', 'EarnDuel’s layers stay readable', '#v2-25', '§25 · Venue Canvas'), ('R105', 'One clock, in the canvas too', '#v2-25', '§25 · Venue Canvas'), ('R106', 'Trading opens only between the bells', '#v2-25', '§25 · Venue Canvas'), ('R107', 'Only signed, verified fills count', '#v2-25', '§25 · Venue Canvas'), ('R108', 'In order, once', '#v2-25', '§25 · Venue Canvas'), ('R109', 'One funded sub-account per seat', '#v2-25', '§25 · Venue Canvas'), ('R110', 'House rules hold on any venue', '#v2-25', '§25 · Venue Canvas'), ('R111', 'The room is 60 s late, and private', '#v2-25', '§25 · Venue Canvas'), ('R112', 'Intents are coarse', '#v2-25', '§25 · Venue Canvas'), ('R113', 'No promotions in the canvas during a round', '#v2-25', '§25 · Venue Canvas'), ('R114', 'The stage never goes black', '#v2-25', '§25 · Venue Canvas'), ('R115', 'EarnDuel’s words for EarnDuel’s moments', '#v2-25', '§25 · Venue Canvas'), ('R116', 'No live copying in a canvas contest', '#v2-25', '§25 · Venue Canvas'), ('R117', 'Licences both ways', '#v2-25', '§25 · Venue Canvas'), ('R118', 'Attribution is by signed event', '#v2-25', '§25 · Venue Canvas'), ('R119', 'Versions are promises', '#v2-25', '§25 · Venue Canvas')]
IDX += [(r, t, '#v2-27', '§27 · the venue family') for r, t in [('R120', 'Venue Canvas is a family'), ('R121', 'Bring your own venue, through one pipeline'), ('R122', 'The stage knows the family'), ('R123', 'Each venue speaks its own words'), ('R124', 'One venue per contest, named everywhere')]]
IDX += [(r, t, '#v2-28', '§28 · their venue, our overlays') for r, t in [('R125', 'Their venue, our overlays'), ('R126', 'The venue’s own look is a paid plan'), ('R127', 'The venue is a child of the format')]]
IDX += [(r, t, '#v2-29', '§29 · sponsorship') for r, t in [('R128', 'A paid show has a prize pot'), ('R129', 'No pot, no bell'), ('R130', 'Paid by skill, never by chance'), ('R131', 'Entry stays free'), ('R132', 'Winners are cleared before they are paid'), ('R133', 'Prizes are paid in USDC'), ('R134', 'The sponsor is named, and the risk is said')]]
IDX += [(r, t, '#v2-30', '§30 · asked, cleared, in step') for r, t in [('R135', 'Overlays name the segment the clock is in'), ('R136', 'A show is asked for, never assumed'), ('R137', 'Ending a show clears the stage'), ('R138', 'The recording draws the real mark'), ('R139', 'A tap picks the value under the finger')]]
IDX += [(r, t, '#v2-31', '§31 · onboarding and identity') for r, t in [('R140', 'A seat is taken only after the seat check'), ('R141', 'One EarnDuel ID per person, and EarnDuel keeps it'), ('R142', 'A venue account is a link, never the identity'), ('R143', 'One pipeline for every format'), ('R144', 'Money moves only to verified people'), ('R145', 'The producer sees every seat’s checks'), ('R146', 'Checks are real'), ('R147', 'Store the least')]]
IDX += [(r, t, '#v2-32', '§32 · Venues on the live program') for r, t in [('R148', 'Our overlays sit over their app on the live program'), ('R149', 'Checking never touches the show')]]
IDX += [(r, t, '#v2-33', '§33 · the seat check hands on') for r, t in [('R150', 'The seat check never dead-ends'), ('R151', 'A cut lights its tile at once')]]
IDX += [(r, t, '#v2-34', '§34 · the voice, the wrist and the take') for r, t in [('R152', 'One waveform for every voice'), ('R153', 'Copy from the wrist'), ('R154', 'A take is never a blank file')]]
IDX += [(r, t, '#v2-35', '§35 · Producer V6') for r, t in [('R155', 'One app, three faces'), ('R156', 'The Producer has the room')]]
IDX += [(r, t, '#v2-36', '§36 · the take carries the show') for r, t in [('R157', 'Every overlay reaches the take'), ('R158', 'The strips move in the take'), ('R159', 'A scene holds the whole round')]]
IDX += [(r, t, '#v2-37', '§37 · Open Floor shares a screen') for r, t in [('R160', 'Open Floor is a screen show')]]
IDX += [(r, t, '#v2-38', '§38 · Pre-show length, and who ends the show') for r, t in [('R161', 'The pre-show is set like the round and the break'), ('R162', 'Only Go Live ends the take')]]
IDX += [(r, t, '#v2-39', '§39 · The Spectator is the end product') for r, t in [('R163', 'When and sponsorship is the choice'), ('R164', 'The boarding pass keeps its proportions'), ('R165', 'The player has a camera'), ('R166', 'The Spectator is built from the Producer'), ('R167', 'A seat on air is the trader'), ('R168', 'The Spectator shows what the Producer airs'), ('R169', 'In Auto the sources are a multiview')]]
IDX += [(r, t, '#v2-40', '§40 · The Leaderboard and Identity API') for r, t in [('R170', 'One API, identity first'), ('R171', 'Privy signs in; EarnDuel keeps the record'), ('R172', 'A contest wallet per entry'), ('R173', 'A hint is not evidence'), ('R174', 'Every transaction is classified'), ('R175', 'Event time decides'), ('R176', 'The ledger is hash-chained'), ('R177', 'The ranking is a rule'), ('R178', 'A copy signer is bounded by policy'), ('R179', 'Nothing is pre-signed')]]
IDX += [(r, t, '#v2-41', '§41 · The recording that flickered, and one app') for r, t in [('R180', 'A standing graphic changes in place'), ('R181', 'The take never alternates'), ('R182', 'The take is 1080p'), ('R183', 'A camera fills the frame'), ('R184', 'The considering pill is retired'), ('R185', 'A Screen key says when it cannot work'), ('R186', 'The director prefers a live picture'), ('R187', 'One app, the Producer as home')]]
IDX += [(r, t, '#v2-42', '§42 · Overlay sequencing (proposed)') for r, t in [('R188', 'The overlays tell the story'), ('R189', 'The action decides who is on air'), ('R190', 'Trader Focus card'), ('R191', 'Segment rundowns'), ('R192', 'The bell’s must-airs'), ('R193', 'Storylines from the fold'), ('R194', 'Play-by-play and colour'), ('R195', 'The quiet rotation'), ('R196', 'Time-driven graphics drawn from the clock'), ('R197', 'The cut line'), ('R198', 'Decisions logged'), ('R199', 'Pace-aware')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R200', 'The mark is drawn exactly'), ('R201', 'We sell outcomes'), ('R202', 'Venues have their own pitch')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R203', 'Deliverable heroes')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R204', 'The old way vs EarnDuel')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R205', 'Every room is a trading desk')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R206', 'The ledger headline')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R207', 'Non-custodial v1 and the gated raise')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R208', 'Paper: shared engine and qualifier tier'), ('R209', 'Score drawdown floor')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R210', 'The simulated stamp'), ('R211', 'V7 = V6 + Paper')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R212', 'The split tile')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R213', 'The split never flickers')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R214', 'The split in Paper and Venues')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R215', 'Doors open, then the bell')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R216', 'No rebuilt video'), ('R217', 'The host plays; faces keep the show'), ('R218', 'Invitations are records'), ('R219', 'The EarnDuel Ledger')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R220', 'The take at 30 fps; stream out'), ('R221', 'One host setup, two faces'), ('R222', 'The watch link')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R223', 'The host plays from the console')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R224', 'The watch link is live'), ('R225', 'A minimal console on auto')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R226', 'The camera waits for Go live')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R227', 'The watch page is a player'), ('R228', 'New contest and Go live are two acts'), ('R229', 'TEST ONLY · the test seat'), ('R230', 'The phone console follows the desktop')]]
IDX += [(r, t, '#v2-43', '§43 · Landing page') for r, t in [('R231', 'The rail: the side pane folds into four icons')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R232', 'Fours'), ('R233', 'Four on air'), ('R234', 'The timeline waits for the bell'), ('R235', 'The story reads the room'), ('R236', 'The server keeps the book'), ('R237', 'One room contract'), ('R238', 'The watch link is a page'), ('R239', 'Identity is checked on the server'), ('R240', 'Viewers never touch the host'), ('R241', 'Only what ships is shipped'), ('R242', 'No secret in a browser'), ('R243', 'A seat comes back'), ('R244', 'Load before invites')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R245', 'Reveal is shelved, not deleted'), ('R246', 'Open Floor, for real'), ('R247', 'Venues are proved on a sandbox first')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R248', 'The stage grid'), ('R249', 'A camera is never covered'), ('R250', 'The layout is part of the rundown')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R251', 'Motion runs on the show clock'), ('R252', 'One hero at a time'), ('R253', 'Data never makes noise'), ('R254', 'One palette, one key'), ('R255', 'Voice first'), ('R256', 'Loudness'), ('R257', 'Sting budget'), ('R258', 'The operator holds the fader')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R270', 'One person per split'), ('R271', 'Every Paper market'), ('R272', 'Leverage follows the market'), ('R273', 'The Paper terminal skin')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R263', 'The round has a home shot'), ('R264', 'Data beside a face'), ('R265', 'Stakes carry the clock'), ('R266', 'Market noise is not news'), ('R267', 'A show ends cleanly'), ('R268', 'The take is never lost'), ('R269', 'A new contest is one tap')]]
IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R259', 'The show runs on a cue sheet'), ('R260', 'Hold before you move'), ('R261', 'Play-by-play first, colour fills'), ('R262', 'The pre-show runs in order')]]
rows = ''.join('      <tr><td><b>%s</b></td><td>%s<span class="v2tag">New V2</span></td><td><a href="%s">%s</a></td></tr>\n' % r for r in IDX)
anchor = '      <tr><td><b>R53</b></td><td>One design language, two apps'
i = body.index(anchor); j = body.index('</tr>', i) + len('</tr>\n')
body = body[:j] + rows + body[j:]
body = body.replace('  <li><a href="#v2">V2 · EarnDuel</a></li>', '  <li><a href="#v2">V2 · EarnDuel</a></li>\n  <li><a href="#v2-25">§25 · Venue Canvas</a></li>\n  <li><a href="#v2-26">§26 · Batch 9</a></li>\n  <li><a href="#v2-27">§27 · Venue family</a></li>\n  <li><a href="#v2-21">§21 · Auto-producer</a></li>\n  <li><a href="#v2-22">§22 · Time</a></li>\n  <li><a href="#v2-23">§23 · Spectator</a></li>\n  <li><a href="#v2-24">§24 · Scenes &amp; kit</a></li>', 1)
k = body.rindex('</section>') + len('</section>')
body = body[:k] + '\n<section class="part" id="mergelog"><p class="partno">V2 · merge log</p><h2>What was merged into V2, and when</h2>' + LOG + '</section>' + body[k:]
open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/rb2.html'), 'w').write(head + '\n' + SPRITE + '\n' + body)
# ---------------- Handover V2 ----------------
ho = re.sub(r'<aside id="v2pointer".*?</aside>', '', open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/ho.html')).read(), flags=re.S)
head, body = dress(ho, 'PERCH Production Handover V2')
body = body.replace('<h1>Production handover</h1>', '<div class="edtop"><svg class="mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span>EarnDuel · PERCH · V2</span></div><h1>Production handover, V2</h1>', 1)
i = body.index('<h2 id="mvp">'); body = body[:i] + rd('ho_v2.html') + '\n' + body[i:]
body = re.sub(r'(<nav[^>]*>)', r'\1<a href="#v5">V5 · EarnDuel</a>', body, count=1)
k = body.rindex('</main>') if '</main>' in body else len(body)
body = body[:k] + '\n<h2 id="mergelog">Merge log</h2>' + LOG + '\n' + body[k:]
open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/ho2.html'), 'w').write(head + '\n' + SPRITE + '\n' + body)
print('rb2', len(head + body), 'ho2', len(head + body))

