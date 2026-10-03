# Spectator V2 + Social V2 spec (from Figma get_design_context) — file 0y5FgDAx9wrAQNGT4j7PGC
Assets not downloadable (www.figma.com CONNECT 403 via proxy). Rebuild small shapes in SVG/CSS; use handbook mark/seal SVGs + IC icons.
Conventions: "GM" = Geist Mono Medium, "GMB" = Geist Mono Bold, "G" = Geist Regular, "GS" = Geist SemiBold, "UB" = Unbounded Bold, "US" = Unbounded SemiBold. Tracking values in px. lh: GM labels 1.4, GM numbers 1.3, G body 1.5, GS 1.3, Unbounded 1.1 (display 1.0). All upper-case GM labels have text-transform uppercase.
Mono label sizes → tracking: 12→.96, 11→.88, 10→.8, 9→.72, 8→.64, 7→.56 (i.e. 0.08em). GS/G headline tracking ≈ -0.01em; Unbounded -0.02em (display -0.03em).

## Shared atoms
- Avatar Sm 24: ink800 r12, initials US 9 paper -.18. Md 40: ink800 r20, US 13 paper -.26. Md·You: volt bg, initials ink950 ("YU").
- Verified tick 16: circular badge (signal/teal filled circle with dark check) — "record produced under EarnDuel contest rules with real money".
- EarnDuel Score ring 28: track ellipse (ink700 ring ~2px) + score arc (volt stroke ~2.5px, round cap, clockwise from 12 o'clock, length = score/100) ; number GM 11 paper centred (top 7). Score = risk-adjusted return per unit drawdown, 0–100, default rank everywhere.
- Badge Live: short bg r4 px6 py3 gap4: dot 6 paper circle + "LIVE" GM 10 paper .8.
- Button secondary: ink900 border ink700 r8 px18 py11, label GM 12 .96 upper ink300 (destructive variant label short, e.g. STOP). Height 41.
- Pill tag: r5 px7 py3, GM 10 .8 upper; tints: short rgba(240,68,90,.16)/short text; volt rgba(215,240,74,.16)/volt; signal rgba(79,214,200,.16)/signal.
- LED timer small (top bar): digits 12.06x17.1 gap 2.25, colon 3.6w with two 1.8px signal squares glow 0 0 2.7 rgba(79,214,199,.55). Shows "25:37" signal 7-segment.

## Top bar (desktop, shared by all 4 Spectator V2 desktop frames) 106:12113 — 0,0 1920x64
- ink950, border-b ink700, flex row items-center gap16 px24.
- Mark 36 (EarnDuel Mark Primary · Curl Clasp · Mono ink: lime disc badge) + "EARNDUEL" US 18 paper -.36.
- Nav (pl24, gap4): tabs px12 py7 r8, GS 14 -.14: inactive ink300 no bg; active bg ink800 text paper. Tabs: Watch · Copy · League · Rooms · Hall of champions (active tab = current frame).
- flex spacer.
- Session pill ink900 r10 px12 py6 gap10: "Thursday Open · Semi-final" GS 13 paper -.13 + Live badge + LED timer "25:37".
- Copy status chip (Copying state, see components) 192x38.
- Promo pill rgba(215,240,74,.12) r8 px10 py6: "$10 FIRST COPY ON US" GM 10 volt .8.
- Avatar Md You "YU" 40.
Interactions: nav tabs switch screens; session pill → Watch live show; copy chip → Copy screen / pause; promo → opens Copy sheet.

## Spectator V2 · Copy 106:12112 (1920x1160, bg ink950) — figshots/106-12112.png
### Header 106:12197 at 40,96 715x112, col gap8
- "Copy" UB 52 paper -1.56 lh1.
- "Your trader, your price. Everything you copy fills in the same order, at the same price, as the trader." G 16 ink300.
- Tags gap8: "918 COPYING NOW" (short tint) · "FIRST $10 ON US" (volt tint).
### Stat tiles 106:12205 at 40,250, 4 × 215x98 gap14
- tile ink900 r14 px18 py14 col gap4: label GM 10 ink500 .8; value GMB 30 -.6 lh1; sub G 12 ink300.
- THIS ROUND / "+$42" long / "3 copies · 1 skipped"
- ALL TIME / "+$318" long / "41 copies since June"
- MAX DRAWDOWN / "−3.1%" short / "your copy portfolio"
- ROUND LOSS CAP / "$0 / $150" paper / "auto-stops at the cap"   (loss used this round / cap)
### Active copies card 106:12222 at 40,390 902x296
- ink900 border ink700 r16 pt16 pb18 px18 col gap12.
- Head row space-between: "Active copies" GS 17 paper -.17 over "BASKET · 3 TRADERS · REBALANCED BY SCORE EACH ROUND" GM 9 ink500 .72; right Button "PAUSE ALL".
- Rows (864x61) ink950 r12 px12 py10 gap14 items-center: Avatar Md; name block w180 col gap3 [name GS 15 paper -.15 + verified 16 gap5] / sub GM 9 ink500 .72; Score 28; position pill flex1 r8 px10 py6 gap6 (G 13 paper + "SAME PRICE" signal tag) ; P&L GM 16; Button PAUSE (ink300); Button STOP (short text).
  1. CW "Chen" "40% OF BASKET · MAX DD −6.2%" score 82; pill bg rgba(240,68,90,.1) "Short JUP/USDC · entry 0.873" + SAME PRICE; "+$24" long.
  2. AO "Ada" "35% OF BASKET · MAX DD −4.1%" 78; pill rgba(61,220,132,.1) "Long PHX-PERP · entry 5,612" + SAME PRICE; "+$21" long.
  3. EB "Eli" "25% OF BASKET · MAX DD −3.0%" 71; pill rgba(92,96,107,.1) "No open position" (no tag); "−$3" short.
  Pill tint = side of trader's currently open position (short/long/none).
### Recent fills card 106:12297 at 40,700 902x363 (same card style)
- "Recent fills" GS 17 / "EVERY COPY FILLED IN THE SAME ORDER AS THE TRADER" GM 9 ink500.
- Rows border-t ink700 py10 gap12: title GS 14 paper -.14 / detail G 12 ink500; amount GM 15; optional Button "SHARE CARD" (ink300).
  - "Closed with Chen · Short JUP/USDC" / "0.873 → 0.850 · held 18 min · your price = Chen’s price" / "+$12" long / SHARE CARD
  - "Closed with Ada · Long SOL/USDC" / "146.10 → 148.22 · held 9 min" / "+$21" long / SHARE CARD
  - "Stopped with Chen · Long PHX-PERP" / "5,640 → 5,610 · stop hit, exited together" / "−$20" short (no button)
  - "Skipped · Short BTC-PERP" / "Copy capacity on that card was full, so it wasn’t copied" / "—" ink500
  SHARE CARD → opens share sheet (Social Share).
### Copy sheet V2 · Basket instance 106:12326 at 982,250 420x607 (see component section)
### Who to copy 106:12385 at 1440,250 440x435
- card ink900 border ink700 r16 pt16 pb18 px18 gap12. "Who to copy" GS 17 / "RANKED BY EARNDUEL SCORE, NOT P&L" GM 9 ink500.
- 4 Standings row V2 scaled 0.918 (404x55): see SPEC.md Standings row V2 (rank GM ~12 ink300, avatar 36.7, name GS 12, sub GM 8.3, score 25.7, MAX DD GM 10 short + 6.4 label, P&L pill ink950 r4 GM 11 long, arrowRight 13):
  01 CW Chen "11–3 · 312 COPYING" 82 −6.2% +$2,166 · 02 AO Ada "11–4 · 204 COPYING" 78 −4.1% +$1,531 · 03 EB Eli "9–5 · 96 COPYING" 71 −3.0% +$677 · 04 KA Kemi "8–5 · 44 COPYING" 64 −5.8% +$410.
  Row click → trader profile / opens Copy sheet (this trade) for that trader.
- Champion promo 106:12482: bg rgba(215,240,74,.08) border rgba(215,240,74,.4) r12 p12 gap12: Handshake 3 Seal · fill 52 (lime seal w/ handshake) + "Copy a champion" GS 14 paper / "Past belt holders are permanent traders you can copy any day." G 12 ink300 w260. → Hall of champions.

## Copy sheet V2 · mode=Basket 66:1368 (420 wide, h≈607)
- ink900 border ink700 r18 p18 col gap14.
- "Copy a basket" GS 18 paper -.18.
- "Spread your copy across the top of the room by score. One trader’s bad card won’t sink you." G 13 ink300 w384.
- 3 trader rows ink950 r10 px10 py8 gap10: Avatar Sm 24; col gap1 [name GS 13 paper -.13 / "MAX DD −x%" GM 8 ink500 .64]; Score 28; weight GM 14 paper.
  CW Chen MAX DD −6.2% 82 40% · AO Ada MAX DD −4.1% 78 35% · EB Eli MAX DD −3.0% 71 25%.
- "Per-trader cap 40%. Rebalanced by score at each round." G 11 ink500.
- 2 boxes gap8 flex1 ink950 r10 px12 py10 gap3: "PER CARD" GM 9 ink500 .72 / "$60" GMB 22 paper -.44 ; "ROUND LOSS CAP" / "$150" GMB 22 amber.
- Toggle row gap10: "Copy new trades only (recommended if you join mid-round)" G 13 paper flex1 + toggle 36x20 (ON: signal track r10, ink950/paper knob 16 at right).
- Proof strip: bg rgba(79,214,200,.1) border rgba(79,214,200,.5) r10 px12 py10 gap10: icon circle signal r16 p7 with layers icon 16 (ink950 stroke); col gap2: "Same order. Same price." GS 14 paper -.14 / "Each trade pools with that trader’s own order: same price in, same price out." G 12 ink300 w300.
- Hold-to-confirm button 384x52: bg rgba(215,240,74,.16) border rgba(215,240,74,.7) r12, progress fill rect volt from left (width 0 at rest; grows while held), label centred "HOLD TO START BASKET · CAP $150" GM 12 paper .96 (x65 y16.5).
  Interaction: press-and-hold ~1–1.5s fills volt bar L→R; release early resets; full → basket starts (chip turns Copying, toast).

## Spectator V2 · League 106:12499 (1920x1160, ink950) — figshots/106-12499.png — top bar as above, active tab "League"
### Header 106:12584 at 40,96 601x112 col gap8
- "League" UB 52 paper -1.56; "The copier league: ranked on risk-adjusted copy returns, so diversified copiers win." G 16 ink300.
- Tags gap8: "SEASON 3 · WEEK 6 OF 12" (signal tint) · "TOP 40% WIN A PRIZE" (volt tint) · "FREE TO ENTER" (bg rgba(243,243,238,.16), paper text).
### Season progress bar 106:12594 at 40,270 1100x8: ink700 r4, fill signal 550w (week 6/12 = 50%).
### Standings card 106:12596 at 40,300 1100x565
- ink900 border ink700 r16 pt16 pb18 px18 col gap12.
- Head: "Standings" GS 17 paper / "COPIERS · SQUADS · TRADERS" GM 9 ink500. Right segmented tabs gap4: tab px12 py6 r7 GS 12 -.12; active bg ink700 paper ("Copiers"), inactive ink500 ("Squads", "Traders"). Switches table dataset.
- Column header px12 GM 9 ink500 .72 upper: # w50 · COPIER w330 · SCORE w90 · RETURN w120 · MAX DD w120 · TRADERS COPIED w150 · BADGE w180.
- Rows px12 py8 r10 h48 items-center; values GM 14: rank (01 amber, others ink300); copier cell gap8 h32 [Avatar Sm 24 + handle GS 14 paper -.14 + verified 16]; Score ring 28; return long; maxDD short; traders copied paper; badge tag.
  01 row bg rgba(240,174,60,.06): TM @tradesbytemi 91 +18.4% −2.1% 5 [STREAK 30 signal tag]
  02 KO @kofi.o 87 +15.2% −2.8% 4 [DIVERSIFIER signal]
  03 AB @abeni 84 +12.9% −1.9% 6 [ROOKIE OF THE WEEK signal]
  04 NA @nkechi.a 82 +11.0% −3.3% 5 (no badge)
  05 DM @dayo.m 80 +10.4% −2.2% 3
  06 SL @seyi.l 79 +9.8% −3.9% 4
  gap row: "· · ·" GM 13 ink500 (h33)
  14 You row bg rgba(215,240,74,.08) border rgba(215,240,74,.5) r10: rank ink300; Avatar Sm You (volt, "YU" ink950); "You" (no tick); 74 +7.2% −3.1% 3 [CLIMBED 3 volt tag].
### Your season 106:12742 at 1180,300 700x174 (card style)
- "Your season" GS 17 / "RANK 14 · UP 3 THIS WEEK" GM 9 ink500.
- 4 boxes gap10 flex1 ink950 r10 px12 py10 gap2: label GM 9 ink500 / value GMB 22 -.44: SCORE "74" volt · RETURN "+7.2%" long · STREAK "12 days" paper · PRIZE LINE "#40" ink300.
- "You’re inside the prize line. Hold a diversified basket for 6 more weeks to keep it." G 13 ink300.
### Challenges 106:12761 at 1180,560 700x337
- "Challenges" / "ALWAYS ON · REWARD CONSISTENCY, NOT VARIANCE".
- 3 items ink950 r10 pt10 pb12 px12 gap6: row space-between [title GS 14 paper | pct GM 13 colour]; bar ink700 h6 r3 w640 fill colour; caption G 12 ink500.
  - "30-day copy streak" 40% signal (fill 256) "12 / 30 days copying without breaking your cap"
  - "Copy 5 traders" 60% violet (384) "3 / 5 in your basket"
  - "Stay above your stop" 100% long (640) "100% of rounds this season"
### Squads 106:12787 at 1180,900 700x304 (overflows frame bottom 1160 — clipped in design)
- "Squads" / "TEAMS RECRUIT; INDIVIDUALS DON’T".
- rows ink950 r10 px12 py8 gap12: rank GM 13 (01 amber else ink300); col gap1 [name GS 14 paper / members GM 9 ink500 .72 upper]; Score 28.
  01 "Lagos Longs" "8 members" 88 · 02 "Campus · Unilag Traders" "12 members" 85 · 03 (bg rgba(215,240,74,.08)) "Ikoyi Desk (office league)" "6 members · YOUR SQUAD" (sub in volt) 81.
- Button primary volt r8 px18 py11: "INVITE FRIENDS · $10 EACH" GM 12 ink950 .96 (→ share/invite sheet).

## Spectator V2 · Rooms 107:12454 (1920x1160, ink950) — figshots/107-12454.png — top bar, active tab "Rooms"
Screens: figshots/107-12556-rooms-grid.png, 107-12752-room-card-live.png
### Header 107:12539 at 40,96 684x112 col gap8
- "Rooms" UB 52 paper -1.56; "Every live contest, upcoming show and ticker room. Verified traders only; everyone can watch." G 16 ink300.
- Tags: "2 LIVE" solid short bg, ink950 text (r5 px7 py3 GM 10 .8) · "5 UPCOMING" bg rgba(162,166,176,.16) ink300.
### Filter segmented 107:12547 at 40,250 423x41: ink900 r10 p4 gap4; tab px14 py8 r7 GS 13 -.13; active bg ink700 paper "Live now"; inactive ink500 "Upcoming", "Ticker rooms", "Private leagues".
### Room grid 107:12556 at 40,310 1360x748: 3 cols × 2 rows, cards 440 wide, col gap 20, row gap ~22 (row 2 y=384).
Room card: ink900 r16 pt12 pb14 px12 col gap10; border 1px ink700 (LIVE cards: rgba(240,68,90,.6)).
- Thumb 416x234 ink950 r10 overflow hidden = Program feed:
  - "chart" variant: radial bg + faint grid (lines every 20.8px, 0.2px, ~ink700 low alpha) + ~70 mini candles (pitch 5.42, wick 0.43w, body 3.03w; long green / short red) trending up-left→right across the middle (y≈75–125).
  - "camera" variant: radial-gradient(ellipse at centre, #292B30 0%, #1B1C20 50%, #0D0D0F 100%) + silhouette: head circle 65 at (175.5,56) and shoulders ellipse 165x130 at (125.7,134) fill ink700-ish (#2A2D33).
  - Upcoming cards: feed opacity .35.
  - Top-left chip at 10,10 r6 px8 py4 GM 10 .8 upper: LIVE → bg short, text paper "● LIVE"; upcoming → bg rgba(11,12,14,.85) paper text with time ("IN 14 H", "SAT 10:00", "SUN 14:00", "THU 09:35").
- Title row space-between: col gap2 [title GS 16 paper -.16 / sub G 12 ink300]; avatar stack of Avatar Sm 24 with 2px ink900 border, overlap −8px.
- Footer row space-between: meta GM 9 ink500 .72 upper; button.
Cards (feed · chip · title · sub · avatars · meta · button):
  1 107:12557 chart · LIVE · "Thursday Open" · "Semi-final · round 2 of 3" · CW AO EB GM · "2,418 watching · 918 copying" · WATCH (primary volt, ink950 text) → Watch screen.
  2 107:12752 camera · LIVE · "Campus Cup · Lagos" · "Quarter-final · 8 → 4" · KA TM NA DM · "612 watching · 140 copying" · WATCH.
  3 107:12777 chart (dim) · IN 14 H · "Friday Futures" · "CHE futures · 8 traders" · SL KO AB YU · "1,204 reminded" · REMIND ME (secondary) → toggles reminder (count +1, label → "REMINDED").
  4 107:12972 camera (dim) · SAT 10:00 · "Ikoyi Desk · office league" · "Private · 6 members" · YU DM SL (3) · "Your squad" · OPEN (secondary).
  5 107:12995 chart (dim) · SUN 14:00 · "Weekend Perps Sprint" · "Phoenix perps · 16 traders" · CW KA EB NA · "3,880 reminded" · REMIND ME.
  6 107:13190 camera (dim) · THU 09:35 · "Thursday Open #15" · "Next week · qualifiers open" · single "?" avatar · "Qualify to take a seat" · ENTER QUALIFIERS (gradient to-right #4FD6C7→#9EEDD9 r8 px18 py11 gap8, GM 12 ink950 .96 + arrowRight 16 ink950).
### Ticker rooms 107:13211 at 1440,250 440x518 (card ink900 border ink700 r16 pt16 pb18 px18 gap12)
- "Ticker rooms" GS 17 paper; "VERIFIED POSITIONS · LIVE CHAT PER MARKET" GM 9 ink500.
- Rows ink950 r10 px12 py10 gap6: head gap8 [Venue mark 24 + pair GS 14 paper + spacer + "N in room" GM 9 ink500]; long/short bar 380x6 r3 bg short, fill long width=pct; caption GM 9 .72 upper "X% of verified traders long" coloured long if >50 else short.
  Venue mark 24: r6 square; Jupiter signal "J", Phoenix amber "P", Che violet "C"; letter US 13 ink950 centred.
  JUP/USDC (J) 1.2k in room 29% (fill 110.2, caption short) · SOL/USDC (J) 860 · 64% (243.2, long) · PHX-PERP (P) 540 · 55% (209, long) · CHE-FUT (C) 210 · 41% (155.8, short) · BTC-PERP (P) 2.1k · 58% (220.4, long).
  Row click → opens ticker room (chat per market).

## Spectator V2 · Hall of champions 107:13269 (1920x1160, ink950) — top bar, active tab "Hall of champions"
Screens: figshots/107-13269.png (full), 107-13362-champion-hero.png, 107-13411-battle-card.png
### Header 107:13354 at 40,96 739x112 col gap8
- "Hall of champions" UB 52 paper -1.56; "Every belt holder, forever. Champions become permanent traders you can copy, any day, at their price." G 16 ink300.
- Tags: "14 CHAMPIONS" volt tint · "COPYABLE ANY DAY" signal tint.
### Belt-holder hero 107:13362 at 40,250 1840x300
- ink900, border 1.5px rgba(215,240,74,.5), r20, overflow hidden, absolute layout.
- Glow: ellipse 700x700 at (1198.5,−201.5) — soft volt radial glow (≈ radial-gradient(circle, rgba(215,240,74,.18) 0%, transparent 70%), blurred; screenshot shows olive haze on the right third).
- Handshake 3 Seal · fill 220x220 at (38.5,38.5): volt ring seal with two clasped fists (volt fist w/ "E" cutout + paper fist).
- (298.5,50.5) "CURRENT BELT HOLDER · THURSDAY OPEN #14" GM 13 volt 1.04 upper.
- (294.5,74.5) "Chen Wu" UB 64 paper -1.92 lh1.
- Proof strip (scale 1.5) at (298.5,168.5) 594x70.5: ink950 r10, 5 equal cells, border-r 1.5 ink700 (not last), pl15 pr9 py12 gap4.5; label GM 12 ink500 .96 upper; value GM 19.5 lh1.3:
  RETURN "+18.4%" long · MAX DD "−6.2%" short · RECORD "11–3" paper · RISK "2 / 5" paper · GAP "0.4 pt" long.
- Stats (998.5,68.5) gap32: col gap4 label GM 11 ink300 .88 / value GMB 34 -.68: SESSION P&L "+$4,812" long · RECORD "3–0" paper · COPYING HIM "1,204" paper.
- Buttons (998.5,188.5) gap10: primary volt "COPY THE CHAMPION · FROM $10" (→ Copy sheet "this trader", min $10); secondary "WATCH THE FINAL" (→ Watch).
### Past champions row 107:13410 at 40,590, 5 columns 334.4 wide, gap 20 (x = 0, 354.4, 708.8, 1063.2, 1417.6); each col: Battle card 334.4x510.4 + buttons row (y 520.4) gap8: COPY (volt primary 68w) + WATCH FINAL (secondary). Bottom (~1151) overflows frame 1160 slightly.
Battle card (champion variant, scale 1.32 of 253x387 base):
- ink900, border 2.64 volt, r22, shadow 0 0 42.24px rgba(214,240,74,.35), overflow hidden.
- portrait 309.76x264 at (9.68,9.68) r14 linear-gradient(to bottom, rgba(215,240,74,.45), #121316).
- Initials UB 132 paper opacity .9 -3.96, centred, top 66.
- date chip (22,22) bg rgba(11,12,14,.7) r6 px7 py3.5 GM 10.56 volt .84 upper; record chip right (252.6,22) same bg, GM 11.44 paper.
- Name US 33.44 paper -.67 at (18.5,287.8); contest GM 12.32 ink300 at (20.2,331.8).
- Stats box (9.68,361.7) 309.76x52.8 ink950 r10, 3 cells pl12.3 py8.8 gap3.5: label GM 8.8 ink500 .7 / value GM 14.96 paper: WIN "72%" · AVG "1.4R" · BEST "+$2.1K".
- Footer band volt, h79.2 at y428.6 full width, px21: "ADVANCES" GM 10.56 ink950 .84 | "BELT HOLDER" US 17.6 ink950 -.35 (space-between).
Cards: 1 AO "Ada Obi" "Thursday Open #13" 01 OCT 3–0 · 2 EB "Eli Bello" "Thursday Open #12" 24 SEP 2–1 · 3 KA "Kemi Ade" "Campus Cup S1" 20 SEP 3–0 · 4 GM "Gus Mensah" "Thursday Open #11" 17 SEP 2–1 · 5 TM "Temi O." "Weekend Perps" 14 SEP 3–0. (All show WIN 72% / AVG 1.4R / BEST +$2.1K — placeholder data.)

## Spectator V2 · mobile portrait 82:6587 (390x844, bg ink950; device frame r~40) — figshots/82-6587.png
- Status bar: "9:41" (40,15) GS ~15 paper; three rounded rects at right (290,18 16x11; 312,18 16x11; 334,18 24x11) paper-ish (signal/wifi/battery placeholders, r3). Home indicator 134x5 r3 paper at (128,834).
### Stream 82:6592 at 0,48 390x219
- Program feed (chart variant) 390x219.4 (see Rooms: grid + candles).
- Scorebug 82:6767 at (19.5,11) rendered 97.9x17.1 = 0.203 scale of natural ≈482x84: bg rgba(18,19,22,.94) r14 shadow 0 10 30 rgba(0,0,0,.45); [volt block p16 with Mark 52] [col px18 py12 gap6: "SEMI-FINAL · R2" GM 11 signal .88; LED clock digits 26.8x38 gap5 "25:37"] [divider ink700 1x60] [col pl16 pr18 py12 gap8: rows gap10: rank GM 12 (01 amber / 02 ink300), Avatar Sm, name GS 14 paper w64, P&L GM 14 long: "01 CW Chen +$2,166", "02 AO Ada +$1,531"].
  In HTML: build at natural size and transform: scale(.203) origin top-left.
- Replay/clip pills 82:6930 at (268,10) gap6: "⟲ 30 s" bg rgba(18,19,22,.85) r14 px10 py6 GS 11 paper -.11 (rewind 30s); "✂ Clip" volt bg ink950 text (make a clip → share).
- Audience chip 82:6935 at (10,168): bg rgba(11,12,14,.8) r6 px8 py4 "2,418 · 918 COPYING" GM 9 paper .72 (watchers · copiers).
- Strip/Stack 82:6844 at (0,200.3) 390x18.7 = 0.203 scale of 1920x92: Strip/Activity (see SPEC.md; items: Chen ↓ SHORTED jupiter-07 $500 × 1 · Ada ↑ LONGED jupiter-07 $500 × 1 · Gus × PASSED jupiter-07 · Eli ↑ LONGED … · Ben × PASSED · Dara ↓ SHORTED … · Kemi ↑ LONGED … · Chen × PASSED) + Strip/Partner markets h52 bg rgba(18,19,22,.97): "PARTNERS" volt block px20 GM 12 ink950 .96; items px22 gap10 border-r ink700 [venue mark 26, venue GS 16 paper, pair GM 11 ink300 .88, price GM 14 paper, change GM 12]: Jupiter JUP/USDC 0.8730 ▼ 1.2% (short) · Phoenix PHX-PERP 5,641.00 ▲ 0.6% (long) · Che CHE-FUT 12.84 ▼ 0.3% (short) · Jupiter SOL/USDC 148.22 ▲ 2.4% (long); right block ink800 pl20 pr24 gap12: "PRESENTED BY" GM 10 ink500 .8 + dashed ink500 r6 px18 py6 "SPONSOR LOGO" GM 11 ink300.
### Session row 82:6937 at 16,277 358x48: ink900 r14 pl12 pr10 py8 gap8: col [ "Thursday Open" GS 14 paper / "SEMI-FINAL · ROUND 2/3" GM 9 ink500 ] + Copy status chip (Copying) 192x38.
### Tabs 82:6948 at 16,335 358x38: ink900 r10 p4 gap4, 4 equal tabs py7 r7 GS 12 centered: active bg ink700 paper "Room"; inactive ink500 "Signals", "Chat", "League". (Design bug: the active "Room" tab has width 0 so it renders empty — build it as a normal equal-width tab.) Tabs swap the panel below (Room = standings; Signals = signal cards; Chat = room chat; League = copier league).
### Standings list 82:6957 at 16,383 358 wide: 5 Standings row V2 at 0.8136 scale (natural 440x60 → 358x48.8), gap 6 (54.8 pitch). Natural row: ink900 r10 px12 py10 gap10: rank GM 13 ink300; avatar 40 ink800 US 13; col gap2 [name GS 13 + tick 16 gap5 / sub GM 9 ink500]; Score 28; col items-end [maxDD GM 11 short / "MAX DD" GM 7 ink500 .56]; P&L pill ink950 r4 px6 py2 GM 12 long; arrowRight 14 ink500.
  01 CW Chen 11–3 · 312 COPYING 82 −6.2% +$2,166 · 02 AO Ada 11–4 · 204 COPYING 78 −4.1% +$1,531 · 03 EB Eli 9–5 · 96 COPYING 71 −3.0% +$677 · 04 KA Kemi 8–5 · 44 COPYING 64 −5.8% +$410 · 05 GM Gus 8–6 · 41 COPYING 58 −11% +$384.
  Row tap → Copy sheet (this trade) for that trader.
### Basket CTA 82:7073 at 16,694 358x55: volt r14 px14 py12 gap10, text ink950: "Copy the top 3 as a basket" GS 14 -.14 / "SAME PRICE AS THEM · FROM $10 · FIRST $10 ON US" GM 8 .64 upper; "→" GS 18. Tap → Copy sheet V2 · Basket.
### Tab bar 82:7078 at 0,761 390x83: ink900 border-t ink700 pt4 px8 space-between; 5 Toolbar items 72x58 (pt10 pb8 px12 gap6 r8; icon 20 ink300; label GS 11 ink300 -.11):
  Feed (layers icon; unread dot 6 signal at 56,6) · Watch ACTIVE (bg rgba(79,214,200,.14), video/camera icon signal, label signal) · Copy (auto: two circular arrows) · League (trophy) · You (user).

## Spectator V2 · mobile landscape 82:7123 (844x390, bg ink950, device r~40) — figshots/82-7123.png
- Home indicator 134x5 at (355,380).
### Stream 82:7124 at 47,10 656x369 (r~14, overflow hidden)
- Program feed chart variant full-bleed 656x369 (grid + candles across the middle).
- Scorebug at (32.8,18.45) rendered 165.5x28.7 (= 0.343 scale of natural; see portrait).
- Signal card 82:7706 at (12,64) rendered 260.4x72 (scaled): natural = ink900 border rgba(79,214,200,.5) r14 px14 py12 gap10 opacity .96: head gap10 [Avatar Md "AO"; col gap3: "Ada tore her card: PHX-PERP LONG" GS 14 paper / "followers see it 2 s early · capacity 18% used" GM 9 signal .72 upper]; buttons gap8 flex1: "COPY AT HER PRICE" long bg ink950 text + arrowUp 16 (→ copy this trade at her fill price); "RESEARCH" secondary (→ research card).
- Lower third V2 / Copy CTA 82:7462 at (32.8,290.4) rendered 209.4x39 (= 0.342 scale): natural bg rgba(18,19,22,.95) r14; left bar short 8w; col pl22 pr24 py16 gap6: "COPY AT HIS PRICE · SAME ORDER, SAME PRICE" GM 11 short .88; "Chen shorts JUP/USDC" US 32 paper -.64; "From $10 · first $10 on us · capacity 62% used" GM 14 ink300; right block ink950 p12 with QR placeholder 90x90 paper r16 (3.6px ink950 modules r2; three finder squares 25.2 r8 at TL/TR/BL with paper 18 r5 and ink 10.8 r3 inside; centre paper 20 r12 + Mark 15.8). QR = scan-to-copy on phone (encodes copy URL).
- Strip/Stack at (0,337.6) rendered 656x31.4 (0.342 scale of 1920x92) — same as portrait.
### Action rail 82:7720 at 715,18 46x345, col gap10: items col gap4 items-center: circle 46 r23 with icon 20 + label GM 8 ink300 .64 upper.
  COPY (bg short, icon auto = two curved arrows, paper stroke) · CLIP (bg volt, layers icon ink950) · REPLAY (ink800, auto icon paper) · CHAT (ink800, voice/waveform icon) · ROOM (ink800, trophy icon).
  COPY → copy sheet; CLIP → make clip/share sheet; REPLAY → rewind 30s; CHAT → chat overlay; ROOM → room standings overlay.

## Signal card (S2 component, natural 420 wide) — used in Feed at 0.8524 scale (358w), in landscape overlay scaled
- ink900, border 1px <tone> at .5 alpha, r14, px14 py12, col gap10.
- Head gap10 items-center: Avatar Md 40; col gap3: title GS 14 paper -.14 (w300); sub GM 9 .72 upper coloured by tone.
- Buttons row gap8, 2 × flex1, r8 px18 py11, GM 12 .96 upper centred (icon 16 gap8 where present).
Variants (tone → border / sub colour / primary button):
  1 Tore card (signal): "Ada tore her card: PHX-PERP LONG" / "followers see it 2 s early · capacity 18% used" (signal) / [long bg, ink950 "COPY AT HER PRICE" + arrowUp] [secondary "RESEARCH"].
  2 Trade opened (short): "Chen shorted JUP/USDC · $500" / "now · score 82 · 312 copying" (ink300) / [short bg, paper "COPY AT HIS PRICE" + arrowDown] [secondary "FORWARD"].
  3 Closed w/ profit (long): "Chen closed JUP short · +$120" / "your copy: +$12 (+24%) · same exit price" (long) / [volt bg ink950 "SHARE CARD"] [secondary "DETAILS"].
  4 Drawdown warning (amber): "Gus is down 11% this round" / "your copy is capped at a $150 loss · $62 used" (amber) / [secondary "KEEP"] [secondary w/ paper text "STOP COPY"].
  Actions: COPY AT … → Copy sheet "this trade" prefilled (side/pair/entry); RESEARCH → research card; FORWARD → share sheet (forward signal); SHARE CARD → Share screen; DETAILS → fill detail; KEEP dismisses; STOP COPY → stops copying that trader (chip → Stopped).

## Social V2 · Feed (mobile) 69:3550 (390x844, ink950) — figshots/69-3550.png
- Status bar as portrait. Home indicator.
- Header 69:3555 at 16,52 358x40 gap8 items-center: Mark 30; "EARNDUEL" US 16 paper -.32; spacer; Copy status chip at 0.8 scale (154.6x30.4: avatar 19.2, GM 8 label, GM 9.6 amount, pause 9.6, border .8).
- Stream 69:3588 at 16,100 358x201 r~12 overflow hidden: Program feed chart variant; Scorebug at (17.9,10.1) rendered 90.1x15.7 (≈0.187 scale); Strip/Stack at (0,183.8) 358x17.2 (0.186 scale); live pill 69:3926 at (169,8) bg rgba(11,12,14,.8) r6 px8 py4 gap6: dot 6 short + "LIVE · SEMI-FINAL · 2,418" GM 9 paper .72. Tap → Watch.
- Trader rail 69:3929 at 16,316 336x73: 5 items 56 wide, pitch 70 (gap 14), col gap4 items-center: 56x56 = Score ring Lg (56: track ellipse ink700 + volt arc ~4px stroke, length=score%) with Avatar Md 40 centred at (8,8); caption GM 9 ink300 .72 upper "Chen · 82", "Ada · 78", "Eli · 71", "Kemi · 64", "Gus · 58". Horizontal scroll; tap → trader / copy sheet.
- Feed 69:3980 at 16,404 358 wide col gap10: 4 Signal cards (0.8524 scale → 358x99.2) in order: Tore card (Ada), Trade opened (Chen short), Closed profit (Chen), Drawdown warning (Gus). List scrolls under tab bar (4th card clipped).
- Tab bar as portrait but ACTIVE = Feed (bg rgba(79,214,200,.14), layers icon signal, label signal; dot 6 signal at 56,6 still shown); Watch uses video icon ink300.

## Proof strip 66:1135 (natural 396 wide; used at 342 in mobile header, ×1.5 in HoC hero, ×0.9286 in sheet)
- ink950 r10, 5 equal cells flex1, border-r 1px ink700 (last none), pl10 pr6 py8 gap3; label GM 8 ink500 .64 upper; value GM 13 lh1.3.
- RETURN "+18.4%" long · MAX DD "−6.2%" short · RECORD "11–3" paper · RISK "2 / 5" paper · GAP "0.4 pt" long.
- Rule: drawdown always sits next to return. GAP = trader return − median copier return (target < 1 pt/month).

## Copy sheet V2 · mode=This trade (natural 420; in 69:4078 rendered at 0.9286 → 390 wide). Natural values below.
- ink900 border 1 ink700, radius top 22(→ ~23.7 natural)/bottom 18, p18, col gap14. Bottom-sheet grabber: 40x5 ink500 r3 centred 8px below top edge.
- Head gap10: avatar 40 ink800 "CW" US 13; col gap3 [ "Copy Chen" GS 16 paper -.16 + verified 16 gap5 / "#1 BY SCORE · 312 COPYING" GM 9 ink500 .72 ]; Score ring 28 "82".
- Proof strip full width (as above).
- Next-trade row: ink950 border 1 rgba(240,68,90,.4) r10 px12 py10 gap8: side chip rgba(240,68,90,.16) r4 px6 py2 "↓ SHORT" GM 9 short .72; col gap2 [ "JUP/USDC · next fill" GS 13 paper / "stop 0.89 · take 0.85 · Chen risks $500" GM 10 ink500 ]. (Long variant: long tint/border, "↑ LONG".)
- Proof callout: rgba(79,214,200,.1) border rgba(79,214,200,.5) r10 px12 py10 gap10: signal circle r16 p7 + layers icon 16 ink950; "Same order. Same price." GS 14 paper / "Your money joins Chen’s order as one pooled fill, and exits with his. He can’t fill before you." G 12 ink300 w300.
- First-copy pill: rgba(215,240,74,.12) r8 px10 py6 gap8: "FIRST COPY" GM 9 volt .72 + "$10 of this is on us" G 13 paper. (Shown only for first copy.)
- Risk slider (amber variant) 384x59: value chip amber r6 px10 py4 "$50" GM 14 ink950 1.12 upper at x≈16.6 top 0; baseline ink700 1.28px at y51.2; ticks width 1.28 every 10.24px: major every 5th h15.4 (top 35.8), minor h7.7 (top 43.5); ticks left of handle rgba(240,174,60,.9), rest rgba(92,96,107,.7); handle amber 3.84x25.6 r1.5 at x≈44 top 30.7. Drag sets copy amount (min $10); chip follows handle.
- Outcome boxes gap8 flex1 r8 px10 py8 gap2: rgba(240,68,90,.1) "−$50" GM 16 short / "IF THE STOP IS HIT" GM 9 ink500 .72; rgba(61,220,132,.1) "+$75" GM 16 long / "IF IT TAKES". (= amount × stop/take distance.)
- Copy capacity meter 66:1151: row space-between GM 9 .72 upper "COPY CAPACITY ON THIS CARD" ink500 | "62% USED" signal; bar ink700 h6 r3, fill signal 62%; note G 11 ink500 "Capped at 1.5% of this market’s liquidity so copiers can never move the price." States: <80% signal; ≥80% amber ("ALMOST FULL"); 100% short "FULL" → CTA disabled, fill says "Skipped" (see Recent fills).
- Hold button 384x52: rgba(240,68,90,.16) border rgba(240,68,90,.7) r12; fill rect short grows L→R while held; label centred "HOLD TO COPY SHORT · $50" GM 12 paper .96. (Long: long tints, "HOLD TO COPY LONG · $X"; basket: volt tints "HOLD TO START BASKET · CAP $150".)
- Disclaimer "Min $10. Not financial advice. Past rounds don’t predict future results." G 11 ink500.

## Social V2 · Copy (mobile) 69:4078 (390x844) — figshots/69-4078.png
- Device: ink950 bg, border 2 ink700, r44. Status bar: "9:41" GS 15 paper at (38,13); 3 rects rgba(243,243,238,.9) r3 at (288,16 16x11),(310,16 16x11),(332,16 24x11).
- Background = trader profile: Avatar Lg 64 ink800 r32 "CW" US 20 at (22,62); "Chen Wu" US 24 paper -.48 at (98,68) + verified 16 at (236,76); "#1 SEED · 11–3 · 312 COPYING" GM 10 ink300 .8 at (100,104); Score ring Lg 64 at (304,58): track + volt arc, "82" GM 22 paper centred top12.5, "SCORE" GM 7 ink500 .56 top40; Proof strip 342 wide at (22,144).
- Scrim rgba(11,12,14,.55) full screen.
- Copy sheet V2 (This trade) bottom sheet at y≈241 to bottom, 390 wide (scale .9286) + grabber 40x5 ink500 r3 at (173,249).
- Interaction: drag grabber down / tap scrim → dismiss; hold CTA → copy placed → sheet closes, Copy wave toast + chip → Copying.

## Share card · closed copy (S2 component; natural 360x450; in 69:4223 rendered 330x412.5 = 0.9167). Values below are as-rendered (330 wide); divide by .9167 for natural.
- ink950, border .92 ink700, r22, overflow hidden, absolute layout.
- Top accent bar full width h5.5: linear-gradient(to right, #4FD6C7 0%, #8F7DF7 50%, #D6F04A 100%) (signal → violet → volt).
- Mark 33 at (19.3,21.1) + "EARNDUEL" US 13.75 paper -.28 at (59.6,29.3).
- "CLOSED WITH CHEN" GM 10.08 signal .81 upper at (21.1,76.1).
- "+$12" UB 66 long -1.98 lh1 at (17.4,94.4).
- "+24% on $50 · same price as Chen" GM 12.83 paper at (21.1,178.8).
- Trade box (21.1,211.8) 286x58.7 ink900 r10: "SHORT JUP/USDC" GM 9.17 short .73 upper at (11,9.2); "0.873 → 0.850 · held 18 min" GM 12.83 paper at (11,27.5).
- Trader row y≈290: Avatar 22 ink800 "CW" US 8.25; "Chen Wu" GS 11.92 paper at (50.4,294.3); verified 14.7 at (106.3,296.1); Score ring 25.7 "82" at right (281.4,288.8).
- QR 68.75 paper r16 at (21.1,336.4) (modules 2.75 ink950 r2; finders 19.25 r8; centre Mark 12.1 on paper 15.4 r12) + "Your trader, your price." GS 13.75 paper at (101.8,343.8) + "SCAN TO COPY CHEN · $10 ON US" GM 9.17 volt .73 at (101.8,367.6).
- Variants implied: loss version (value short colour, label "STOPPED WITH …"); QR encodes referral/copy link.

## Social V2 · Share (mobile) 69:4223 (390x844) — figshots/69-4223.png
- Device frame as Copy mobile (border 2 ink700 r44, status bar, home indicator rgba(243,243,238,.8) 134x5 at (126,832)).
- Toast at (83,56): bg rgba(61,220,132,.14) border rgba(61,220,132,.6) r12 pl12 pr14 py10: "Copy closed with Chen · +$12" GS 14 paper -.14. (= Copy wave toast / close notification.)
- Share card at (28,110) 330x412.5.
- Share targets row at (22,544.5) gap14: 4 × col gap6 items-center: circle 64 ink800 r32 with icon 24 (paper/ink300 stroke) + label G 12 ink300: Story (video icon), Chats (voice waveform), Post (layers), Link (arrowRight). Tap → native share to that target (Story = 9:16 image; Link = copy URL).
- Challenge box at (22,650.5) 342 wide: rgba(215,240,74,.1) border rgba(215,240,74,.5) r12 px14 py12 gap4: "CHALLENGE A FRIEND" GM 10 volt .8 / "They get $10 to copy Chen at his price. You both land in the copier league." G 13 paper w314. Tap → invite flow.
- Tab bar at y759 (as portrait) ACTIVE = Copy (bg rgba(79,214,200,.14), auto icon signal, label signal); Feed dot shown.

## S1 · V2 components (proof & copy) 66:1116 (board 1136x2075) — figshots/66-1116.png
- Board header: "SOCIAL V2 · COMPONENTS" GM label + "Proof & copy" display.
- Verified tick 66:1121 (16). EarnDuel Score 66:1133 variants Size=Sm 66:1124 (28: GM 11 number) / Size=Lg 66:1128 (64: number GM 22 at top12.5, "SCORE" GM 7 ink500 .56 at top40). Board note: "EarnDuel Score = risk-adjusted return (return ÷ max drawdown, scaled 0–100). It is the default rank on stream and in the app; raw P&L stays as a column, never the sort."
- Proof strip 66:1135 (396x47) — see above. Copy capacity meter 66:1151 (396x48) — see above (natural: labels GM 9 .72, bar h6 r3 fill 245.52 = 62%, note G 11 ink500 w396).
- Standings row V2 66:1256: State=Collapsed 66:1158 (440x60; see SPEC.md / portrait section) · State=Expanded 66:1182 (440x514) below.
- Copy sheet V2 66:1430: Mode=This trade 66:1257 (420x643) · Mode=Basket 66:1368 (420x607) — both specified above.

### Standings row V2 · Expanded 66:1182 (440 wide) — figshots/66-1182-standings-expanded.png
- ink900, border 1.5px rgba(79,214,200,.6), r12. Header same as collapsed but rank amber "01" and trailing icon chevronDown 14 (collapsed: arrowRight). Tap header toggles expand/collapse.
- Body px12 pb12 col gap10:
  - Live thumb 416x200 ink950 r10 overflow hidden: Program feed camera variant; chip (10,10) bg rgba(11,12,14,.75) r6 px8 py4 gap6 [dot 6 short] "LIVE · CHEN" GM 9 paper .72; expand button (380,162) bg rgba(11,12,14,.75) r8 p6 icon expand 14 (four corner brackets) → opens Watch on that trader's camera.
  - Proof strip full width.
  - Open position box rgba(240,68,90,.1) r8 px10 py8 gap3: "OPEN POSITION" GM 9 ink500 .72 / "Short JUP/USDC · entry 0.873 · +$120 now" GS 13 paper / "card expires in 01:30 · copiers entered at the same price" GM 10 ink300. (long position → long tint.)
  - Copy capacity meter.
  - Buttons gap8 flex1: FOLLOW (gradient to-right #4FD6C7→#9EEDD9, ink950 label + arrowRight 16) → follow = get signal cards 2s early, no money; COPY · FROM $10 (short bg, paper label + arrowDown 16; long bg/ink950 + arrowUp for long positions) → opens Copy sheet (This trade).

## S2 · V2 components (content, signal, status) 67:1251 (board 1508x1427)
- Signal 67:1313 variants Type=Trade 67:1256 · Closed 67:1271 · Drawdown 67:1284 · Card 67:1297 (each 420x117) — see Signal card section above (Card = "tore her card" signal tone; Trade = short/long tone by side).
- Share card · closed copy 67:1314 (360x450) — above.
- Research card · dealt card 67:1618 (420x438) — fully specified in v5/spec-components.md ("Research card · dealt card") and spec-spectator.md 68:2330; not repeated.
- Leader desk · contestant 67:1673 (420x379) — in SPEC.md.
- Your copy portfolio + copier league 67:1711 and Room chat · verified 67:1778 below.

### Your copy portfolio + copier league 67:1711 (420x484) — figshots/67-1711-portfolio-league.png
- ink900 border ink700 r16 p16 col gap12.
- Head space-between: "Your copies" GS 16 paper -.16 | tag rgba(79,214,200,.16) r4 px6 py2 "BASKET · 3 TRADERS" GM 9 signal .72.
- 3 stat boxes gap8 flex1 ink950 r8 px10 py8 gap2: label GM 8 ink500 .64 / value GM 15: THIS ROUND "+$42" long · MAX DD "−3.1%" short · CAP USED "$0 / $150" paper.
- Trader rows py5 gap10: Avatar Sm; "Chen · 40%" G 13 paper flex1; P&L GM 13: CW Chen · 40% +$24 long · AO Ada · 35% +$21 long · EB Eli · 25% −$3 short.
- Divider ink700 1px (388w).
- "Copier league" GS 15 paper -.15 | "SEASON 3 · BY SCORE" GM 9 ink500.
- League rows px8 py6 r8 gap10: rank GM 12 (01 amber; else ink300); Avatar Sm; handle G 13 paper flex1; Score ring 28. 01 TM @tradesbytemi 91 · 02 KO @kofi.o 87 · 14 You row (bg rgba(215,240,74,.08) border rgba(215,240,74,.5); Avatar You volt "YU"; "You"; 74).
- Note G 11 ink500 "Ranked on risk-adjusted copy returns, so diversified copiers win." Tap league → League page.

### Room chat · verified 67:1778 (420x348) — figshots/67-1778-room-chat.png (supersedes eyeballed version in spec-components.md)
- ink900 border ink700 r16 p16 col gap12.
- Head space-between: "Ringside" GS 16 paper -.16 | "2,418 WATCHING" GM 9 ink500 .72.
- Messages gap10 items-start: Avatar Sm 24; col gap4 flex1: [handle GS 12 paper -.12 + verified 16 gap5 (verified users only)] / body G 13 ink300 lh1.5 w330 / optional position tag rgba(61,220,132,.16) r4 px6 py2 GM 9 long .72 upper.
  @tradesbytemi ✓ "Chen’s been short every JUP card tonight. Copying with a basket." [COPYING CHEN · +$18] · @kofi.o ✓ "Gus at −11% DD. Out of my basket." · @abeni (no tick) "first time here, the $10 copy is actually nice".
- Composer ink950 border ink700 r10 pl12 pr8 py8 gap8: placeholder "Say something · attach your position" G 13 ink500 flex1 + layers icon 16 ink300 (tap = attach your live position as tag).
- Footnote G 11 ink500 w388 "Verified tick = linked account with real money. Positions attached to messages are pulled from the account, not typed."

## App C1 · Copy sheet 61:3214 — prop State (5 variants, each 420 wide) — figshots/61-2941…61-3180-*.png
Common: ink900 r18 p18 col gap14; border 1px (Setup/Ended ink700; Copying rgba(61,220,132,.6); Paused rgba(240,174,60,.6)).
Header gap10: Avatar Md "CW"; col gap4 [title GS 16 paper -.16 (+ state tag r4 px6 py2 GM 9 ink950 .72: LIVE long bg / PAUSED amber bg / ENDED ink300 bg, gap6) / "#1 · 72% WIN · 1,204 FOLLOW · 312 COPY" GM 9 ink500 .72]; close button border ink700 r14 p5 icon close 14 (X) → dismiss.
Setup segmented control: ink950 r10 p4 gap4, 2 tabs flex1 py8 r7 GS 13: active bg ink700 paper; inactive ink500. "This trade" | "Auto-copy this round".

1. State=Setup · this trade 61:2941 (420x597)
   - "COPYING" GM 9 ink500 label.
   - Trade row ink950 border rgba(240,68,90,.4) r10 px12 py10 gap10: chip rgba(240,68,90,.16) r4 pl6 pr8 py3 gap4 [arrowDown 11 short] "SHORT" GM 9 short; col gap2 [ "JUP/USDC @ 0.873" GS 13 paper / "stop 0.89 · take 0.85 · Chen risks $500" GM 10 ink500 ].
   - Risk mode row gap8: "YOUR RISK" GM 9 ink500 flex1 + toggle chips r4 px6 py2 GM 9: active "FIXED $" paper bg ink950 text; inactive "MATCH % OF BALANCE" rgba(162,166,176,.16) ink300.
   - Risk slider 384x58.9 (amber; exact geometry in Copy sheet V2 section): value chip "$50".
   - Outcome row gap8: "−$50"/"IF THE STOP IS HIT" (short .1 tint) · "+$75"/"IF IT TAKES" (long .1) · "1.5R"/"REWARD:RISK" (border ink700, paper, shrink) — GM 16 values, GM 9 labels.
   - Toggle row: "Skip if the price moved more than 0.5%" G 13 paper + toggle ON (signal).
   - Info box ink800 r8 px10 py8 gap8: eye icon 14 + "Copies fill ~1–2 s after Chen. Your price may differ slightly; the fill shows your exact price." G 12 ink300 w340.
   - Hold button 52h short tints (.16 bg/.7 border) r12, label "HOLD TO COPY SHORT · $50" GM 12 paper .96 centred; fill rect short grows while held.
   - "Not financial advice. Past rounds don’t predict future results." G 11 ink500.
2. State=Setup · auto-copy 61:3040 (420x599)
   - Tabs: "Auto-copy this round" active.
   - "EVERY CARD CHEN TAKES UNTIL THE BELL · 12:04 LEFT" GM 9 ink500 (countdown to round end).
   - 2 boxes gap8 flex1 ink950 r10 px12 py10 gap4: PER TRADE "$50" GMB 24 paper -.48 (border rgba(42,45,51,.6)); ROUND LOSS CAP "$150" GMB 24 amber (border rgba(240,174,60,.6) = focused/required). Tap to edit.
   - "Loss cap is required. Default = 3 × per-trade risk." G 11 ink500.
   - Toggle rows gap10: "Mirror Chen’s exits (stop and take)" G 13 ink300 + settings icon 12 (sliders) + toggle ON-locked (track ink500, knob paper = on but not user-changeable/default); "Stop if Chen is tapped out" same; "Skip if the price moved more than 0.5%" G 13 paper + toggle ON (signal track, knob ink950/paper right).
   - Max loss box rgba(240,68,90,.1) r8 px10 py8: "−$150" GM 16 short / "MOST YOU CAN LOSE THIS ROUND" GM 9 ink500.
   - Info box ink800: eye + "Each copy fills ~1–2 s after Chen. You can pause or stop at any time."
   - Hold button volt variant: bg rgba(215,240,74,.16) border rgba(215,240,74,.7); progress fill volt (shown mid-hold at 238/420 ≈ 57%); label "HOLD TO AUTO-COPY · CAP $150" GM 12 ink950 (label ink950 over fill; paper over unfilled part in a real build — use clip/mix).
   - Disclaimer as above.
3. State=Copying 61:3099 (420x515), border long .6
   - Title "Copying Chen" + LIVE tag (long bg).
   - 2 boxes ink950 r10 px12 py10 gap2: "YOUR COPY" / "+$18" GMB 26 long -.52 / "$50 risk" GM 10 ink500 · "CHEN" / "+$120" GMB 26 long / "$500 risk".
   - "OPEN COPY" GM 9 ink500; row ink950 border short .4 r10 px12 py10 gap10: SHORT chip + "JUP/USDC @ 0.873" GS 13 / "your fill 0.8732 · slippage 0.02% · 00:41 ago" GM 10 ink500.
   - "ROUND LOSS CAP · $0 OF $150 USED" GM 9 ink500; bar ink700 h6 r3 fill amber (min 4px).
   - "COPIED FILLS" GM 9 ink500; rows py6 space-between G 13 paper | GM 13: "Short JUP/USDC · open" +$18 long · "Long SOL/USDC · closed with Chen" +$24 long.
   - Buttons flex1 gap8: PAUSE (secondary) → state Paused; STOP COPYING (ink900 bg, border short 1px, short text) → exits at market → Ended.
   - "Stopping exits your open copy at market." G 11 ink500.
4. State=Paused 61:3147 (420x292), border amber .6
   - Title + PAUSED tag (amber bg).
   - Notice rgba(240,173,61,.14) border rgba(240,173,61,.6) r8 px10 py8 gap8: eye 14 + "Skipped Chen’s last card: the price moved 0.7% before your copy could fill (your limit is 0.5%). Copying resumes on his next card." G 12 paper w340.
   - Boxes: YOUR COPY "+$42" GMB 24 long · SKIPPED "1 card" GMB 24 amber.
   - Buttons: RESUME NOW (gradient #4FD6C7→#9EEDD9, ink950 + arrowRight 16) → Copying; STOP COPYING (secondary ink300).
5. State=Ended 61:3180 (420x440), border ink700
   - Title + ENDED tag (ink300 bg).
   - "ROUND OVER · COPY RECEIPT" GM 9 ink500; "+$42" UB 48 long -1.44 lh1; "net on $150 max risk · 3 copied, 1 skipped" GM 12 ink300.
   - Receipt rows border-b ink700 py6 space-between G 13 paper | GM 13: "Long SOL/USDC" +$24 long · "Short JUP/USDC" +$38 long · "Long PHX-PERP · stopped" −$20 short · "Short BTC-PERP · skipped (0.7%)" — ink500.
   - Buttons: SHARE RECEIPT (secondary) → Share screen; FOLLOW INTO THE FINAL (volt primary) → follow Chen next round (chip → Following).

## Copy status chip 61:3240 (3 states) & Copy wave toast 61:3241 — see v5/spec-components.md (verbatim values). Summary:
- Chip: pill r20 1px border pl8 pr12 py6 gap8, h38: Avatar Sm "CW" + label GM 10 .8 upper + amount GM 12 + icon 12. Copying (long .12/.6, "COPYING CHEN", +$18 long, pause icon) · Paused (amber .12/.6, "PAUSED · CHEN", +$42, play icon) · Following (signal .12/.6, "FOLLOWING CHEN", no amount, eye icon). Tap pause/play toggles Copying↔Paused; tap chip opens Copy sheet in matching state.
- Toast: rgba(18,19,22,.96) border 1.5 rgba(240,68,90,.6) r14 pl12 pr18 py12 gap12: 4 stacked Avatar Sm (AB, KO, TM, "+") ring 2px ink900 overlap −10; "COPY WAVE" GM 9 short / "312 viewers copied Chen’s short" GS 14 paper; Button short "COPY" + arrowDown 16 → Copy sheet (This trade).

## Flows / interactions summary
- Entry points to copy: Standings row (tap → expand; COPY · FROM $10), Signal card "COPY AT HIS/HER PRICE", Copy wave toast COPY, landscape action rail COPY, lower-third QR, HoC "COPY THE CHAMPION"/"COPY", mobile "Copy the top 3 as a basket", promo "$10 FIRST COPY ON US". All open Copy sheet: V2 This trade (single trade) or V2 Basket (top-3 by score); C1 sheet adds Auto-copy tab.
- Sheet lifecycle (C1): Setup (this trade | auto-copy) → hold CTA (press-and-hold ~1.2s, volt/short fill L→R, release cancels) → Copying (chip Copying, toast) → Pause ⇄ Resume (Paused also entered automatically on slippage skip) → Stop or round end → Ended receipt → Share receipt / Follow into the final.
- Guards: min $10; first $10 free (promo pill); round loss cap required (default 3× per-trade), auto-stop at cap; skip if price moved > 0.5%; capacity cap 1.5% of market liquidity (full → skipped fill).
- Share: SHARE CARD (Recent fills, Signal Closed, Ended) → Social Share screen (share card + Story/Chats/Post/Link + Challenge a friend).
- Navigation desktop: top nav Watch/Copy/League/Rooms/Hall of champions. Mobile tab bar Feed/Watch/Copy/League/You. Portrait Watch sub-tabs Room/Signals/Chat/League.

## Gaps / notes
- No Figma asset downloads (proxy 403 on www.figma.com) — mark, handshake seal, verified tick, icons (layers, auto, trophy, user, video, voice, eye, settings, close, pause, play, expand, chevronDown, arrows) and score arcs must be redrawn (use handbook SVGs/IC icons). Score arc: volt stroke on ink700 track, proportional to score.
- Screenshots saved in scratchpad/figshots/ (copied from MCP inline renders; direct URL download blocked): 106-12112 (Copy), 106-12499 (League), 107-12454 (Rooms), 107-13269, 82-6587, 82-7123, 69-3550, 69-4078, 69-4223, 66-1116, 66-1182…, 67-1711, 67-1778, 61-2941…61-3180, room grid/card.
- League squads card (y900 h304) and HoC battle-card buttons slightly overflow the 1160 frame bottom in the design.
- Portrait "Room" tab has 0 width in design (bug). Signal card in landscape is scaled non-uniformly.
- Research card, Leader desk: see spec-components.md / SPEC.md.
