# Broadcast page (22:1116) spec + diff — file 0y5FgDAx9wrAQNGT4j7PGC
All px at native 1920×1080. Tokens: volt #D7F04A, signal #4FD6C8, ink950 #0B0C0E, ink900 #121316, ink800 #1A1B1F, ink700 #2A2D33, ink500 #5C606B, ink300 #A2A6B0, paper #F3F3EE, long #3DDC84, short #F0445A, amber #F0AE3C, violet #8E7CF8. Mono = Geist Mono Medium; tracking given in px (0.08em at mono sizes). "Mark" = EarnDuel/Mark/Primary · Curl Clasp · Mono ink (95:1672) → our #ed-mark symbol. Screenshots: ../figshots/<node>.png (copied from MCP inline renders; curl to figma.com is 403 at the proxy).

## B0 pipeline 22:1130 (rules every scene obeys)
- Layers: L0 program feed (camera/chart/screen; never covered >40% in live play) · L1 frame & bug (safe frame, watermark, camera-box borders) · L2 persistent HUD (scorebug, ticker, show timeline; on all round) · L3 contextual (lower thirds, race bar, leaderboard sidebar, poll, card reveal) · L4 full-screen moments (versus, round title, results, bracket, break, champion; hides L3) · L5 alerts & stingers (countdown, lead change, fills, stops, eliminations, transitions; one at a time, queued).
- Traffic: one L5 on screen, queue by priority P0 first, 600 ms gap · L4 hides all L3 and pauses the L5 queue except P0 · lower thirds never stack: newer replaces older, 240 ms exit then 420 ms enter · L2 scorebug + ticker stay on in every live state, slide off only for L4 moments · money coloured by outcome (long/short); volt = "you"/"the show", never money · title-safe 96 px L/R, 54 px T/B; action-safe 93%.
- Event table (event → graphic, layer, hold, pri): round_ready → round title → versus L4 5s — · round_start −3s → countdown 3·2·1·TRADE **L5** 4s P0 · order_filled → trade-alert L3 6s — · pnl ≥ +$500 on fill → Big fill L5 4s P3 · stop_hit → Stop hit L5 4s P2 · rank_1_changed → Lead change L5 4s P1 · 3 wins in a row → Combo L5 3s P4 · player_out → Tapped out L5 5s P0 · round_end → TIME → Round results L5→L4 8s P0 · session_end → Champion L4 ∞ P0.
- Run of show: 01 PRE-SHOW T−15:00→0 (starting-soon + LED TIMED L4; show-open sting HOTKEY L5; rules explainer HOTKEY L4; walk-out battle cards HOTKEY L4; bracket reveal HOTKEY L4) · 02 ROUND INTRO ≈60 s (round title AUTO round_ready L4; versus 1v1/3-way/lineup AUTO round_ready L4; market reveal AUTO market_set L3; countdown AUTO round_start −3s L5) · 03 LIVE 25–30 min (scorebug AUTO persistent L2; ticker AUTO every event L2; race bar AUTO pnl_tick L3; trade-alert L3 AUTO order_filled; lead/fill/stop/combo AUTO L5; card torn→exposed AUTO card_revealed L3; poll HOTKEY L3; caller/guest ID AUTO voice_join L3) · 04 ROUND END ≈90 s (TIME AUTO round_end L5; tapped out AUTO player_out L5; results AUTO round_end+2s L4; bracket advance AUTO L4; h2h recap HOTKEY L4) · 05 BREAK 5 min (break scene + LED TIMED L4; trade of the round HOTKEY L4; standings sidebar AUTO L3; up next TIMED T−60s L3) · 06 FINAL & WRAP ≈3 min (champion AUTO session_end L4; podium AUTO L4; session recap HOTKEY L4; outro sting + credits HOTKEY L5).
- Motion tokens (EarnDuel · Motion): duration/in 420 · out 240 · stagger 60 · tick 1000 · punch 180 · hold/alert 4000 · hold/lower-third 6000 · hold/versus 5000 · hold/results 8000 · ease/enter cubic-bezier(.16,1,.3,1) · ease/exit (.7,0,.84,0) · ease/punch (.34,1.56,.64,1).
- Safe-area map (1/3 scale): scorebug TL, alerts top-centre, sidebar right (x≈1410–1800, y≈240–840), lower thirds BL, ticker full-width bottom.

## B1 on-air components 23:1116

### L1 Brand bug 23:1484 (Live 23:1397 / Replay 23:1426 / Break 23:1455) — 186×60
- bg rgba(11,12,14,.6) r40 pl10 pr16 py10 gap12, row. Mark 40. Column gap2: "EARNDUEL" Unbounded SemiBold 16 paper −0.32 lh1.1; row gap6: dot 8 + label Mono 10 +0.8 upper lh1.4.
- Live: dot + "LIVE" short (dot pulses). Replay: amber "REPLAY". Break: ink300 "BREAK".
- Placement in every scene: x1638 y54 (right edge 1824 = 96 safe).

### L2 Scorebug 23:1120 — 482×84
- bg rgba(18,19,22,.94) r14 clip, shadow 0 10 30 rgba(0,0,0,.45), row.
- Volt block p16 full height: Mark 52.
- Clock col px18 py12 gap6: round label Mono 11 signal +0.88 upper "SEMI-FINAL · R2"; LED timer (digits 26.8×38 gap5, colon 8w with two 4×4 signal squares at y11/y24, glow 0 0 6 rgba(79,214,199,.55)) "25:37" (unlit segments ink800).
- Divider 1×60 ink700.
- Rows col pl16 pr18 py12 gap8; row gap10: rank Mono 12 (01 amber, 02 ink300) · avatar 24 ink800 r12 initials Unbounded SB 9 paper −0.18 (you: volt bg, ink950 text) · name Geist SB 14 paper −0.14 w64 · P&L Mono 14 long/short. Data: top two by score, "Chen +$2,166 / Ada +$1,531".
- Placement 96,54. Sponsor tab hangs below (see B6).

### L3 Lower third 23:1323 — six types, one skeleton
- Skeleton: bg rgba(18,19,22,.94) r14 clip row; accent bar 8w full height; body pl22 pr36 py18 gap20 row (icon/avatar + text col gap6); optional value block: ink950, border-l 1 ink700, px28, col gap6 right-aligned: label Mono 11 ink500 +0.88 upper; value Geist Mono Bold 36 −0.72 lh1.
- Text col: kicker Mono 12 +0.96 upper lh1.4 (white-space pre, double spaces around "·"); headline Unbounded SB 32 −0.64 lh1.1 (Trader/Host 36 −0.72); sub Mono 14 ink300 lh1.3.
- Trader 23:1232 640×123: accent volt; avatar 64 ink800 r32 "CW" Unbounded SB 20 −0.4; kicker volt "#1 SEED  ·  RECORD 11–3"; head 36 "Chen Wu"; sub "72% win rate · avg 1.4R · 11 fills"; value "P&L" / "+$2,166" long.
- Trade alert 23:1245 732×118: accent short; icon box rgba(240,68,90,.16) r12 p14, arrowDown 32 short; kicker short "TRADE  ·  10:14:32"; head "Chen shorts JUP/USDC"; sub "@ 0.873 · stop 0.89 · take 0.85 · 833 contracts"; value "RISK" / "$500" paper. (Long variant: long accent/icon/kicker, arrowUp.)
- Host 23:1258 352×123: accent signal; volt circle r40 p12 with Mark 40; kicker signal "HOST"; head 36 "Nzube"; sub "EarnDuel · Thursday Open"; no value block.
- Caller 23:1289 503×118: accent violet; circle rgba(142,124,248,.2) r40 p16, voice icon 32 violet; kicker violet "ON THE LINE  ·  CALLER"; head = caller handle "@tradesbytemi"; sub = their question "Asks: is Gus over-leveraged on this short?"; no value. Trigger voice_join (a guest/audience caller, not the AI call-reader).
- Stat 23:1299 693×117: accent amber; big number Unbounded Bold 64 amber −1.92 lh1 "72%"; kicker amber "WIN RATE · THIS ROUND"; head Geist SB 26 paper −0.26 lh1.3 "Chen has won 8 of 11 cards"; sub "Field average: 41%"; value "RANK" / "#1" amber.
- Market 23:1310 654×118: accent signal; icon box rgba(79,214,200,.16) r12 p14 chart 32 signal; kicker signal "MARKET SET  ·  ROUND 2"; head "JUP/USDC · Spot"; sub "Regime: balanced auction · volatility low"; value "LAST" / "0.873" signal.
- Placement: scene 4 trade alert at 96,848 (bottom edge 966, 30 above the strip stack at 996). Scene 5 caller at 96,560 at 0.85 scale (427.5×99.8).
- Hold 6 s; newer replaces older.

### L5 Alert 23:1393 — 820 wide, h101 (Time 117)
- bg rgba(18,19,22,.96) border 2 tone@.7 r18 clip, glow 0 0 40 tone@.35, row.
- Icon block px24 full height bg tone, icon 40 ink950 stroke. Text col flex1 px24 py18 gap6: kicker Mono 13 +1.04 upper tone; head Unbounded SB 34 −0.68 lh1.1 paper (Time 48 −0.96). Value block ink800 px28 full height: Geist Mono Bold 34 −0.68 lh1.
- Types (tone · icon · kicker · head · value/value colour):
  - Lead change: amber · trophy · NEW LEADER · "Chen takes #1" · +$2,166 long
  - Big fill: long · arrowUp · BIG FILL · "Ada banks the take" · +$750 long
  - Stop hit: short · arrowDown · STOPPED OUT · "Ben’s stop is hit" · −$500 short
  - Combo: violet · chart · 3× COMBO · "Gus is on a run" · +$1,120 long
  - Tapped out: short · close · TAPPED OUT · "Fatima is eliminated" · −$503 short
  - Card revealed: signal · eye · CARD TORN · "JUP/USDC · SHORT" · 01:30 signal
  - Time: volt · pause · TIME · "Round 2 is over" (48) · 25:00 volt (the round length)
- Placement top-centre 550,170 (scene 4); scene 6 (scorebug off) at 550,54. Hold 4 s.

## B6 tickers & strips 30:3588 (L2, bottom stack)
- Strip/Activity 30:3591 1920×40: bg rgba(11,12,14,.92) border-t ink700. Label block ink800 px20 gap8: dot 8 short + "LIVE TAPE" Mono 12 paper +0.96. Items row gap20 pl16, Mono 12 lh1.3; item px8 gap6: trader ink300 "Chen" · action "↓ SHORTED" short / "↑ LONGED" long / "× PASSED" short · card id ink300 "jupiter-07" · size ink500 "$500 × 1" (blank for passed). It is what traders do with each card (back/pass), not the call list.
- Strip/Markets 30:3636 1920×44: bg rgba(18,19,22,.96). Label volt px20 "MARKETS" Mono 12 ink950 +0.96. Items gap28 pl20, separated by 1×16 ink700; item gap8: venue mark 18 · symbol Mono 12 paper +0.96 upper · price Mono 13 ink300 · change Mono 12 "▼ 1.2%" short / "▲ 2.4%" long. Data: JUP/USDC 0.8730 ▼1.2 · SOL/USDC 148.22 ▲2.4 · PHX-PERP 5,641.00 ▲0.6 · CHE-FUT 12.84 ▼0.3 · BTC-PERP 64,210 ▲1.1 · ETH-PERP 3,188.4 ▼0.8 · BONK/USDC 0.00002 ▲5.9.
- Strip/Partners 30:3696 1920×56: bg rgba(18,19,22,.96). Label ink800 px20 "PARTNERS" Mono 12 ink300 +0.96. Row gap48 pl32: venue mark 28 + name Geist SB 18 paper −0.18 (Jupiter, Phoenix, Che) ×3, then 3 logo slots (border 1 dashed ink500 r8 px22 py8 "PARTNER LOGO" Mono 11 ink500 +0.88). Right pr32: "MARKET DATA BY PARTNER VENUES" Mono 10 ink500 +0.8. Used pre-show and in breaks instead of markets.
- Strip/Partner markets 62:16620 1920×52: bg rgba(18,19,22,.97). Label volt px20 "PARTNERS" Mono 12 ink950. Items (border-r ink700, px22 gap10, full height): mark 26 · name Geist SB 16 paper −0.16 · symbol Mono 11 ink300 +0.88 upper · price Mono 14 paper · change Mono 12 long/short. Right "presented by" ink800 pl20 pr24 gap12: "PRESENTED BY" Mono 10 ink500 +0.8 + slot (dashed ink500 r6 px18 py6 "SPONSOR LOGO" Mono 11 ink300 +0.88). Replaces Markets in the live stack.
- Strip/Stack 30:3723: Activity (40) over Partner markets (52), y996.
- Sponsor tab 62:16660 232×38: bg rgba(11,12,14,.9) border 1 ink700 radius 0 0 10 10, px14 py6 gap10: "PRESENTED BY" Mono 10 ink500 +0.8 + slot (dashed ink500 r5 px14 py4 "SPONSOR LOGO" Mono 10 ink300 +0.8). At 112,138 (16 in from the scorebug's left, flush under it).
- Venue mark: square r6, letter Unbounded SB 13 ink950 −0.26 centred; Jupiter signal "J", Phoenix amber "P", Che violet "C".

## Program feed placeholders 28:1728 (L0)
- Chart 28:1729: linear-gradient(to bottom, #121417, #0A0B0D); 96 px grid lines rgba(42,45,51,.35); candles 14w bodies (long rgba(61,220,132,.55) / short rgba(240,68,90,.55)) with 2w wicks @.5, pitch 25 px; label "PROGRAM FEED · CHART" Mono 14 ink500 +1.12 at 1650,1010.
- Camera 28:1903: radial-gradient centre #292B30 → #1B1C20 50% → #0D0D0F; silhouette head circle 300 at 810,260, body ellipse 760×600 at 580,620 (ink700-ish fill); label "PROGRAM FEED · CAMERA".

## B5 scenes 28:1908 (one-tap presets)
| # | Scene | Layers on (position) | Program (L0) | Notes |
|---|---|---|---|---|
| 1 | Starting soon 28:1911 | Full-frame pre-show card (no bug/scorebug): Mark 200 at 240,300; "EARNDUEL" Unbounded Bold 150 −4.5 at 480,316; "THURSDAY OPEN · STARTING IN" Mono 26 volt +2.08 at 244,560; LED 567.8×159.6 at 240,610 (digits 112.56×159.6, gap21, colon 33.6 w/ 16.8 squares, glow 25.2); schedule rows 560×92 at x1170 y560/670/780 (bg rgba(18,19,22,.85) border ink700 r14; time Mono 24 signal at +26; round Geist SB 26 paper at +130 "QUARTER-FINAL/SEMI-FINAL/THE FINAL"; "8 → 4" Mono 20 ink300 at +450); Strip/Partners y1024 | None: bg linear-gradient(143deg, rgb(31,36,15) 7%, rgb(13,14,15) 43%, rgb(15,26,26) 79%) | PRE-SHOW · TIMED · L4; loops until T−0 with the LED counting down |
| 2 | Walk-out · versus 28:2051 | Versus/1v1 full frame (scrim, signal/violet diagonal panels, kicker "SEMI-FINAL · BOUT 2", two battle cards READY, VS mark, pill "JUP/USDC · SPOT  25:00 · 1 CARD EVERY 90 S · WINNER ADVANCES"). No bug, no scorebug, no strips | Camera | ROUND INTRO · AUTO round_ready · L4, after the round title card |
| 3 | Countdown 28:2135 | Scorebug 96,54 + sponsor tab 112,138; bug Live 1638,54; Countdown 720 at 600,180. No strips | Chart | AUTO round_start −3s · L5; scorebug already armed underneath |
| 4 | Live round · events 28:2425 | Scorebug + sponsor tab; bug Live; Alert Lead change 550,170; Widget/Leaderboard 494×416 at 1330,300; L3 Trade alert 96,848; Strip/Stack y996 | Chart | LIVE: L2 scorebug + ticker, L3 trade + leaderboard, L5 lead change |
| 5 | Live round · head-to-head 28:2909 | Scorebug + sponsor tab; bug Live; Poll (0.8×: 608×264) at 1216,220; L3 Caller (0.85×) at 96,560; Race bar 1200×150 at 360,816; Strip/Stack y996 | Camera (trader) | race bar + poll + caller ID over the trader camera |
| 6 | Round results 28:3098 | Full-frame dark scrim over program; Alert Time at 550,54; Round results 1640×720 at 140,250; bug Live. Scorebug and strips off | Chart (under scrim) | ROUND END: TIME alert → results (L4, 8 s) |
| 7 | Bracket update 28:3371 | Scrim; Bracket 1640×860 at 140,110 ("THURSDAY OPEN · BRACKET", "8 TRADERS · 3 ROUNDS · LIVE", champion slot TBD "DECIDED IN THE FINAL"); bug Live. Scorebug/strips off | Camera (under scrim) | ROUND END · AUTO · L4; winners advance along lit connectors |
| 8 | Break 28:3528 | "BREAK · BACK IN" Mono ~26 amber at 96,110; LED 351.5×98.8 at 96,150; Trade of the round (0.92×: 1104×405) at 96,330; Widget/Leaderboard at 1330,160; Up next 760×150 at 96,816 (amber accent, kicker "UP NEXT · THE FINAL" amber, head "Chen vs Ada", LED right); bug **Break** 1638,54; Strip/Activity y984 + Strip/Partners y1024. No scorebug | None: dark gradient with amber glow top-left (like scene 1) | BREAK · TIMED · L4 |
| 9 | Champion 28:3770 | Champion full frame (glow, confetti, seal, "THURSDAY OPEN · CHAMPION", "BELT HOLDER" volt, name, stats row SESSION P&L / RECORD / WIN RATE / BEST TRADE). No bug | Camera | FINAL · AUTO session_end · L4; held until the outro sting |

Widget/Leaderboard (18:1468, in scenes 4 & 8) — 494×416: bg ink950 border ink700 r14 p16 gap8. Header: "Leaderboard" Geist SB 15 paper + LIVE badge (short bg r4 px6 py3, dot 6 paper, Mono 10 paper +0.8). Rows 460w px14 py10 r10 gap14: rank Mono 14 (01 amber; 02–03 paper; 04+ ink300; you volt) · avatar 24 · name Geist SB 13 paper over "11 FILLS · 72% WIN" Mono 9 ink500 +0.72 · trophy 20 (row 1 only) · sparkline 60×12 (long/short) · P&L pill ink950 r4 px6 py2 Mono 12 long/short. Row bg: #1 rgba(240,174,60,.08); you rgba(215,240,74,.08) + border rgba(215,240,74,.5); others ink900.

## B7 motion storyboards 31:3881 (frames at 1/6 scale)
- Countdown 3·2·1·TRADE: 0 ms "3" enters at 120%, opacity 0 (ease/punch) → 180 ms settles 100% (duration/punch) · ring drains linearly over duration/tick · 1000 ms "2", ring at ⅔ · 2000 ms "1" turns amber (ring amber) · 3000 ms TRADE + ray burst (ease/punch) · whole piece exits at 3.6 s.
- Stinger · the lock (700 ms, brand transition): 0 ms the two Clasp halves off-screen L/R (ease/enter) → 200 ms halves closing → 320 ms lock + full-frame volt flash, the cut happens here (ease/punch) → 460 ms flash wipes right (ease/exit) → 700 ms next scene revealed.
- Versus · slam: 0 ms scrim fades in (ease/enter) → 120 ms left card slides in from its side → 180 ms right card (+60 stagger) → 480 ms VS mark punches in (ease/punch), then the details band rises → hold 5000 (hold/versus) → exit 240.
- Lower third · in/out: 0 ms accent bar draws (ease/enter) → 140 ms panel wipes open to 40% → 420 ms panel open, text lines stagger up 60 ms (duration/stagger) → hold 6000 → +240 ms exit left (ease/exit).
- Alert · pop: 0 ms enters at −40 px, opacity 0 (ease/punch) → 240 ms lands, glow blooms → hold 4000 → +240 ms exits up (ease/exit) → +600 ms next alert in queue.

## DIFF (Figma vs v5 code)

### L1 bug (.ovbug, ed-overlays cardsHTML, ed-comp)
- Style matches (bg .6, r40, pads, mark 40, Unbounded 16, Mono 10, colours live=short / replay=amber / break=ink300).
- POSITION WRONG: `.edov .ovz.zbug{right:24px;top:54px}` → Figma right 96 (x1638). Compositor draws it at 1636,24 w260 h60 r30 — should be 1638,54, 186×60.
- STATE LOGIC: `bugState = UI.live ? (playing?'LIVE':'HELD') : ended?'REPLAY' : onBreak?'BREAK' : 'STANDBY'` → BREAK is unreachable while live, so scene 8's Break bug never shows; HELD/STANDBY are code-only states (fine, but not in Figma). Name/status gap 2px not set (b is display:block, no gap).
- Missing: Live dot pulse animation.

### L2 scorebug (.ovsb)
- Matches layout, sizes, fonts, colours, round label "SEMI-FINAL · R2", top two rows. Shadow colour rgba(11,12,14,.45) vs rgba(0,0,0,.45) (negligible).
- Missing: slide-off when an L4 moment is up (B0 rule; scenes 6/7/8 have no scorebug). Code keeps zsb on under mo.
- Compositor draws the clock as Mono 30 text, not the LED.

### Sponsor tab (.ovtab)
- Style matches. POSITION WRONG: `margin-left:96px` inside .zsb (already at left 96) → x192; Figma x112 (margin-left 16). Width should hug to 232×38.

### L3 lower thirds (ovLower / .ovl3)
- Common: bg .95 vs Figma .94; icon→text gap 22 (margin 22 + tx padding 22) vs Figma gap 20 with pl22 on the row. Otherwise skeleton matches (accent 8, pr36 py18, value block ink950 border-l px28, Mono 11/Bold 36).
- Trader: kicker `#rank BY SCORE · RECORD w–l` vs Figma `#1 SEED  ·  RECORD 11–3` (seed, not live rank); sub `N% win rate · N fills · max DD x%` vs `72% win rate · avg 1.4R · 11 fills` (avg R missing; order differs).
- Trade alert: matches (tone by side, icon box, kicker `TRADE · clock`, sub, RISK value paper).
- Host: matches.
- Caller: DIFFERENT DATA. Code = the AI call-reader (`CALLER.cur.agent`, sub `SIDE SYM @ px · code`); Figma = a guest/audience caller on the line (head = handle "@tradesbytemi", sub = "Asks: <question>", trigger voice_join). Needs a caller-handle + question source.
- Stat: kicker `WIN RATE · THIS SESSION` vs Figma `WIN RATE · THIS ROUND` (value should be this round's). Head/sub/RANK match.
- Market: sub `Regime: <regime> · strength N%` vs `Regime: balanced auction · volatility low` (volatility band missing); head should read `JUP/USDC · Spot` (title-case kind).
- Code-only kinds proof, copy, racebar, poll, upnext live on L3 too (not in B1; OK).
- POSITION: `.zl3{left:96;bottom:208}` → card bottom at 872; Figma bottom edge 966 (top 848 for 118 h) → bottom ≈114. `lt` position top:460 vs Figma caller at y560. Size S=0.8 zoom; Figma scene 5 uses 0.85.
- Missing: 6 s auto-dismiss in the manual path (ed-auto has HOLD.l3 6000; PED/cryptex TAKE never expires); replace = 240 exit then 420 enter (code crossfades in place).
- Compositor L3 is a generic 800×114 card with one text layout (no icon/avatar/value block).

### L5 alerts (ovAlert / .ovalert, PED.TONES)
- Tone/icon/kicker per type all match (lead amber trophy, fill long arrowUp, stop short arrowDown, combo violet chart, out short close, torn signal eye, time volt pause); layout matches (icon block px24 ink950 icon 40, Mono 13, Unbounded 34/48, value ink800 Bold 34).
- Border: code `2px solid var(--a)` full tone; Figma tone @ .7. min-height 104 vs 101.
- Tapped out head: code `X is tapped out` vs Figma `Fatima is eliminated`.
- Time value: code `fmtLeft(0)` "00:00" (ed-auto C18 also '00:00') vs Figma "25:00" (the round's length).
- PED fallback queue (ed-producer.js TONES) priorities differ from B0: out P1→P0, time P2→P0, stop P3→P2, torn P4 (B0 has no L5 priority; pipeline puts card reveal on L3). Hold 6000 → 4000 (combo 3000, out 5000, time 8000 incl. results). No 600 ms gap between alerts. Big fill threshold pnl ≥ 300 → ≥ 500. (ed-auto.js already follows B0: HOLD.alert 4000, P0/P1/P2/P3/P4, 600 ms gap, ≥500.)
- Placement: fixed `.zal{top:170}`; scene 6 puts TIME at y54 when the scorebug is off.
- Motion: code `scale(.8)`→1 with ease-punch; Figma drops from −40 px, opacity 0 → 240 ms ease/punch with glow bloom, exits UP 240 ease/exit. Translate-Y enter/exit and glow bloom missing.
- Compositor: alert icon block drawn 96 wide (Figma 88), no border/glow.

### Countdown (BX.countdown)
- Pipeline puts it on L5 (P0, 4 s); code runs it as an L4 moment (`mo`) → it hides L3 and, per the L4 rule, should also take L2 off — but scene 3 keeps scorebug + bug up under the countdown. Needs to live on L5 (or be exempt from the L4 hide).
- Missing motion: digit punch 120%→100% in 180 ms from opacity 0; ring draining linearly across each 1000 ms tick (code jumps between fixed ⅔ / ⅓ fractions with no transition); ray burst animation; exit at 3.6 s.

### B6 strips
- Activity tape: label block matches; ITEM GRAMMAR DIFFERENT — code crawls the call tape (`clock ↑ LONG SYM px agent who × n passed outcome`); Figma lists trader actions per card: `Trader ↓ SHORTED/↑ LONGED/× PASSED card-id $size × lev`.
- Strip/Markets (44 h, volt MARKETS label, 18 px venue marks, 1×16 dividers): MISSING.
- Strip/Partners (56 h, logos + 3 PARTNER LOGO slots + "MARKET DATA BY PARTNER VENUES"): MISSING; should replace markets pre-show and in breaks (scenes 1 and 8).
- Partner markets: matches (volt label, mark 26, name 16, sym 11, price 14, change 12, border-r, PRESENTED BY block). Sponsor slot text lacks letter-spacing .88 + uppercase.
- Stack order (tape over partner markets at bottom) matches. Compositor partner strip draws names + symbols only (no prices/change, no sponsor block).

### Widget/Leaderboard (scenes 4, 8) vs .ovlb
- Code .ovlb is a different design: ink900 .95 bg p14, subtitle "RANKED BY EARNDUEL SCORE · RISK-ADJUSTED", column header row, score ring + MAX DD columns, footer note. Figma: ink950 p16, no subtitle/columns, rows 460×(py10) r10 gap14 with sub "N FILLS · N% WIN", trophy on #1, 60×12 sparkline, P&L pill; #1 amber .08, "you" volt .08 + volt .5 border, others ink900; rank colours 01 amber / 02–03 paper / 04+ ink300 / you volt. Position 1330,300 matches (right 96).

### Program feed (L0)
- Chart: code stage gradient matches (#121417→#0A0B0D); program seat chart is the real chart (fine).
- Camera placeholder: compositor silhouette is head r90 at H·0.36 + body ellipse 330×260 radii at H·1.02; Figma head Ø300 centre (960,410), body 760×600 at (580,620). CSS .hostsil is an SVG at 40% width (unchecked vs Figma).

### Scenes (B5) — no scene system in code
- Missing entirely: one-tap scene presets; each needs (feed source, layers on, positions, scale). Nothing in ed-producer/ed-auto maps to "Scene N".
- Scene 1 Starting soon: no starting-soon card (Mark 200 + EARNDUEL 150 + "SHOW · STARTING IN" + big LED + schedule rows + partners strip) exists.
- Scene 2: versus kicker code `STAGE · HEAD TO HEAD` vs `SEMI-FINAL · BOUT 2`; pill code `… TOP k OF n ADVANCE BY SCORE` vs `25:00 · 1 CARD EVERY 90 S · WINNER ADVANCES`; bug should be off.
- Scene 3: see countdown (layer).
- Scene 5: poll and caller are placed at fixed L3 zone; Figma needs poll top-right (1216,220 @0.8) + caller left-third (96,560 @0.85) + race bar bottom-centre (360,816) simultaneously — code's single lower zone can show only one L3 at a time.
- Scenes 6/7: need full-frame scrim over program, scorebug + strips off, TIME alert at y54.
- Scene 8 Break: no break card ("BREAK · BACK IN" amber + LED 351×99 at 96,150), no non-program gradient background; TOR must be 0.92× at 96,330 alongside the leaderboard (1330,160) and Up next (96,816); bug must show BREAK; strips = Activity + Partners. Up next differs: code volt accent + kicker `UP NEXT · IN mm:ss` + title = segment name + sub `A vs B · n → k`; Figma amber accent + amber kicker `UP NEXT · THE FINAL` + head `Chen vs Ada` + LED.
- Scene 9: bug should be off.

### Motion (B7)
- Tokens: ed-kit ease-enter/exit/punch are exact; duration-l 420 = in, duration-m 240 = out. No tokens for stagger 60, tick 1000, punch 180 (code duration-s is 160).
- Generic `.ovz` = fade + translate (L3 translateX −32, L2 translateY −12, L4 scale .94, L5 scale .8), enter duration-l ease-enter, exit duration-m ease-exit. Missing: L3 accent-draw → panel wipe → 60 ms text stagger → exit left; L5 −40 px drop + glow bloom → exit up; versus card slides from own side + 60 ms stagger + VS punch at 480 + band rise; countdown punch/drain/rays/exit 3.6 s.
- Stinger "the lock" (700 ms Clasp halves + volt flash wipe, L5 HOTKEY; show-open and outro stings): MISSING.
