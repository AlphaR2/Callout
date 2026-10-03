# Spectator V2.1 spec (from Figma get_design_context) — file 0y5FgDAx9wrAQNGT4j7PGC
Figma asset/screenshot URLs are blocked (proxy 403). Section renders copied from MCP tool results into scratchpad/figshots/ (115-14071-topbar, 115-14094-stream, 115-14197-nowcard, 115-14237-rail-room, 115-14254-row-expanded, 115-14418-rail-signals, 115-14486-rail-chat, 115-14538-rail-mycopies, 68-2330-research-card, 68-2428-copies-league .png). No full-frame PNG.
Rebuild icons/mark in SVG: handbook #ed-mark + IC icons (arrowDown/Up/Right, chevronDown, pause, expand, layers). Line-heights: GeistMono labels 1.4, GeistMono values 1.3, Geist SemiBold 1.3, Geist Regular body 1.5, Unbounded 1.1.
Text styles shorthand: "mono9L" = GeistMono Medium 9 tracking .72 UPPER lh1.4 (8→.64, 10→.8, 11→.88, 12→.96, i.e. tracking = .08em). Geist SemiBold tracking = -.01em. Unbounded tracking = -.02em.

## Rules — note 115:14138 (Geist Regular 15 ink300)
"V2.1: one viewport. Right rail is a single tabbed companion (Room · Signals · Chat · My copies); the research card becomes a “Now on the card” bar under the stream; League lives on its own page. Nothing below the fold."

## Frame 115:14070 — 1920x1080, bg ink950. Grid: top bar 0,0 1920x64 · Stream 16,80 1408x792 · Now-on-card 16,886 1408x102 · Right rail 1436,80 472x984 (ends y1064; 16 bottom margin). Column gap 12 (1424→1436). Stream→bar gap 14.

## Top bar 115:14071 — 1920x64
- ink950, border-b 1px ink700, flex row items-center px24 gap16.
- Mark 36x36 (EarnDuel mark: lime disc badge, black E fist) at 24,13.5.
- "EARNDUEL" Unbounded SemiBold 18 paper -.36 (76,21.5).
- Nav 115:14074 at 213: pl24, gap4. Items r8 px12 py7, Geist SemiBold 14 -.14. Active "Watch": bg ink800, paper. Others transparent, ink300: "Copy" "League" "Rooms" "Hall of champions". (widths 67/59/73/70/142, h32)
- Spacer flex1.
- Event pill 115:14086 (1142,15.5 318x32): ink900 r10 px12 py6 gap10 items-center: "Thursday Open · Semi-final" Geist SemiBold 13 paper -.13; LIVE badge (short bg r4 px6 py3 gap4: dot 6 paper circle + "LIVE" GeistMono Medium 10 paper .8 upper); LED timer small 61x17.1: 4 seven-seg digits 12.06x17.1, gap 2.25, colon 3.6w w/ two 1.8px signal squares r1 glow 0 0 2.7 rgba(79,214,199,.55) at y4.95/10.8. Digits signal (lit segs) — shows "25:37" (round clock).
- Copy status chip 115:14090 (1476,12.5 192x38): bg rgba(61,220,132,.12) border 1 rgba(61,220,132,.6) r20 pl8 pr12 py6 gap8: avatar Sm 24 ink800 "CW" (Unbounded SemiBold 9 paper); "COPYING CHEN" GeistMono 10 long .8 upper; "+$18" GeistMono 12 long (viewer's live copy P&L on Chen); pause icon 12 (two vertical bars, long stroke) = pause copying.
- Promo tag 115:14091 (1684,18.5 156x26): bg rgba(215,240,74,.12) r8 px10 py6 "$10 FIRST COPY ON US" GeistMono 10 volt .8.
- You avatar Md 40 volt r20 "YU" Unbounded SemiBold 13 ink950 (1856,11.5).

## Stream 115:14094 — 16,80 1408x792, ink950 r14 overflow hidden. Overlays authored at 0.7333 scale (1408/1920): all overlay sizes below are literal px.
### Program feed 115:14095 (0,0 1408x792)
- bg linear-gradient(to bottom, #121417, #0a0b0d).
- Grid: 1px (0.733) lines rgba(42,45,51,.35) every 70.4px both axes (20 verticals x=0..1337.6, 12 horizontals y=0..774.4).
- Candles: 71 candles, x step 18.333 from wick x=63.07 (body x = wick-4.4); wick 1.467w, body 10.267w (min h 2.2). Long wick rgba(61,220,132,.5) body rgba(61,220,132,.55); short wick rgba(240,68,90,.5) body .55. Price path: starts ~y410 (x60), steady rise to ~y345 (x350), ~y320 (x550), peak ~y255 (x870), dip ~y295 (x1010), ~y265 (x1330). Wick heights 8–38, bodies 2–14. ~65% long. Procedurally generate with seeded random walk trending up.
### Scorebug 115:14096 (70.4,39.6 354x61.6)
- bg rgba(18,19,22,.94) r14 shadow 0 7.33 22 rgba(0,0,0,.45) overflow hidden, row.
- Left: volt block full height p11.73, mark 38x38.
- Clock col px13.2 py8.8 gap4.4: "SEMI-FINAL · R2" GeistMono 8.07 signal .65 upper; LED clock digits 19.65x27.87 gap3.67, colon 5.87w squares 2.93 glow 4.4 → "25:37" signal.
- Divider ink700 0.733x44.
- Leaders col pl11.73 pr13.2 py8.8 gap5.87, 2 rows gap7.33: rank GeistMono 8.8 ("01" amber, "02" ink300); avatar 17.6 ink800 initials Unbounded 6.6 paper; name Geist SemiBold 10.27 paper w46.9; P&L GeistMono 10.27 long. Rows: 01 CW Chen +$2,166 · 02 AO Ada +$1,531 (top-2 of room by score, contest P&L).
### Sponsor tab 115:14097 (82.4,101.2 171x27.6) under scorebug
- bg rgba(11,12,14,.9) border .733 ink700, bottom radii 7.33 only, px10.27 py4.4 gap7.33: "PRESENTED BY" GeistMono 7.33 ink500 .59; dashed slot border .733 dashed ink500 r5 px10.27 py2.93 "SPONSOR LOGO" 7.33 ink300.
### Brand bug 115:14098 (1201.4,39.6 136x44)
- bg rgba(11,12,14,.6) r40 pl7.33 pr11.73 py7.33 gap8.8: mark 29.3; col gap1.47: "EARNDUEL" Unbounded SemiBold 11.73 paper -.23; row gap4.4: dot 5.87 short + "LIVE" GeistMono 7.33 short .59.
### Copy wave toast 115:14101 (957,103.6 427x66) — component "Copy wave toast"
- bg rgba(18,19,22,.96) border 1.5 rgba(240,68,90,.6) r14 pl12 pr18 py12 gap12 items-center.
- Avatar stack: 4x 24 avatars ink800, border 2 ink900, overlap -10: "AB" "KO" "TM" "+".
- Col gap2: "COPY WAVE" GeistMono 9 short .72; "312 viewers copied Chen’s short" Geist SemiBold 14 paper -.14.
- Button short bg r8 px18 py11 gap8: "COPY" GeistMono 12 paper .96 + arrowDown 16 paper → one-tap copy of Chen's short.
### Audience chip 115:14102 (1153,179.6 231x27): bg rgba(11,12,14,.75) r8 pl10 pr12 py6 "2,418 WATCHING · 918 COPYING" GeistMono 11 paper .88 (viewers, viewers with active copies).
### Lower third 115:14100 (70.4,620.7 537x86.2)
- bg rgba(18,19,22,.94) r14 overflow hidden row: left stripe short 5.87w full height.
- Main px: pl16.13 pr26.4 py13.2 gap14.67: icon tile rgba(240,68,90,.16) r12 p10.27 arrowDown 23.5 short; col gap4.4: "TRADE  ·  10:14:32" GeistMono 8.8 short .7 (pre, double spaces); "Chen shorts JUP/USDC" Unbounded SemiBold 23.47 paper -.47; "@ 0.873 · stop 0.89 · take 0.85 · 833 contracts" GeistMono 10.27 ink300.
- Right cell ink950 border-l .733 ink700 px20.5 col items-end center gap4.4: "RISK" GeistMono 8.07 ink500 .65; "$500" GeistMono Bold 26.4 paper -.53 lh1.
### Viewer controls 115:14104 (1155,629.5 229x35) gap8
- "⟲  Replay 30 s" pill bg rgba(18,19,22,.85) r20 px14 py9 Geist SemiBold 13 paper -.13 (w123).
- "✂  Clip this" pill bg volt r20 px14 py9 Geist SemiBold 13 ink950 (w98). (glyphs literal; may swap for icons.)
### Invite hint 115:14109 (1011,672.5 373x26): bg rgba(11,12,14,.85) r8 px10 py6 "Your clip carries your invite link · $10 for friends" GeistMono 10 volt .8 UPPER.
### Strip/Stack 115:14099 (0,724.53 1408x67.47) = Strip/Activity (h29.33) over Strip/Partner markets (h38.13)
- Activity: bg rgba(11,12,14,.92) border-t .733 ink700. Left block ink800 px14.67 gap5.87: dot 5.87 short + "LIVE TAPE" GeistMono 8.8 paper .7. Items pl11.73 gap14.67, each px5.87 gap4.4 GeistMono Medium 8.8 lh1.3: trader ink300 · action · "jupiter-07" ink300 · size "$500 × 1" ink500 (empty for PASSED). Actions: "↓ SHORTED" short, "↑ LONGED" long, "× PASSED" short. Sequence: Chen ↓SHORTED $500×1 · Ada ↑LONGED $500×1 · Gus ×PASSED · Eli ↑LONGED $500×1 · Ben ×PASSED · Dara ↓SHORTED $500×1 · Kemi ↑LONGED $500×1 · Chen ×PASSED (scrolling ticker).
- Partner markets: bg rgba(18,19,22,.97). "PARTNERS" block volt px14.67 GeistMono 8.8 ink950 .7. Items (flex1 row, each border-r .733 ink700 px16.13 gap7.33, full h): venue mark 19.07 (r6 square, letter Unbounded SemiBold 9.53 ink950) + name Geist SemiBold 11.73 paper + symbol GeistMono 8.07 ink300 .65 + price GeistMono 10.27 paper + change GeistMono 8.8:
  J signal "Jupiter" JUP/USDC 0.8730 "▼ 1.2%" short · P amber "Phoenix" PHX-PERP 5,641.00 "▲ 0.6%" long · C violet "Che" CHE-FUT 12.84 "▼ 0.3%" short · J signal "Jupiter" SOL/USDC 148.22 "▲ 2.4%" long.
  Right: headline sponsor ink800 pl14.67 pr17.6 gap8.8: "PRESENTED BY" 7.33 ink500 + dashed slot (border .733 dashed ink500 r6 px13.2 py4.4) "SPONSOR LOGO" 8.07 ink300.

## Now on the card 115:14197 — 16,886 1408x102
- ink900 border 1 ink700 r14 px18 py14 gap22 row items-center overflow hidden.
- Col A 115:14198 (w194) gap4: "NOW ON THE CARD" mono9 volt; row gap8: venue mark 24 (signal r6, "J" Unbounded SemiBold 13 ink950) + "JUP/USDC" Geist SemiBold 18 paper -.18 + chip rgba(162,166,176,.16) r4 px6 py2 "CARD #14" mono9 ink300; "EXPIRES 01:30" GeistMono 12 amber (card countdown).
- Col B 115:14208 w300 gap6: "WHERE THE ROOM IS" mono9 ink500; bar 300x8 r4 bg rgba(61,220,132,.6) (long share) with short fill #f0445a 213px (=71%) from left; "71% short · 5 of 6 traders · $41k pooled" GeistMono 11 short (room sentiment on this card: % of pooled $ short, traders who acted, total $).
- Col C 115:14213 gap6: "ON THIS CARD" mono9 ink500; avatar stack 24 ink800 border 2 ink900 overlap -8: CW AO GM (traders holding positions on this card).
- Col D 115:14222 flex1 gap4: "IN ONE LINE" mono9 ink500; "The two highest-scored traders are short from 0.873; the only long has the room’s deepest drawdown." Geist Regular 13 paper lh1.5 w380 (wraps 2 lines; figma clips at 265 col — let it take flex width); "Verified positions · not advice" GeistMono 8 ink500 .64 upper.
- Buttons 115:14226 gap8: [COPY CHEN ↓] short bg r8 px18 py11 gap8 GeistMono 12 paper .96 + arrowDown16 (133w) · [FOLLOW ALL 3 →] gradient to-right #4fd6c7→#9eedd9 r8 text ink950 + arrowRight16 (157w) · [OPEN RESEARCH] ink900 border ink700 r8 text ink300 (144w) → opens Research card (see 68:2330 below) as popover/drawer.

## Right rail · Room 115:14237 — 1436,80 472x984
- ink950 border 1 ink700 r16 px4 py12 col gap12 overflow hidden. (Other rail frames use p12 and 488w; V2.1 uses px4 so rows are 464 wide.)
- Tabs 115:14238 (462x41): ink900 r10 p4 gap4, 4 equal flex1 tabs r7 py8 center gap6, Geist SemiBold 13 -.13. Active: bg ink700 text paper. Inactive: transparent text ink500. Count badges r4 px6 py2 GeistMono 8 ink950 .64: Signals "3" bg short; Chat "12" bg signal. Active tab hides its own badge (see other rail tabs). Tabs: Room | Signals 3 | Chat 12 | My copies.
- Header 115:14251 pl4 gap2: "The room · by EarnDuel Score" Geist SemiBold 14 paper; "RISK-ADJUSTED · DRAWDOWN SHOWN" mono9 ink500.
- Standings rows (component Standings row V2), gap12, w464: row1 expanded 514h (y111), rows 2–5 collapsed 60h (y637, 709, 781, 853).

### Standings row V2 · Collapsed (60h)
- ink900 r10; header px12 py10 gap10 items-center:
  rank GeistMono 13 ink300 ("01" in amber when rank 1/expanded) · avatar Md 40 ink800 r20 initials Unbounded SemiBold 13 paper · col flex1 gap2: [name Geist SemiBold 13 paper + verified tick 16 gap5] / sub mono9 ink500 "W–L · N COPYING" · Score ring 28 · maxDD col items-end gap1: value GeistMono 11 short, "MAX DD" GeistMono 7 ink500 .56 · P&L pill ink950 r4 px6 py2 GeistMono 12 long · arrowRight 14 ink500 (→ expand / open trader).
- Data:
  01 CW Chen ✓ "11–3 · 312 COPYING" score 82 DD −6.2% P&L +$2,166 (expanded)
  02 AO Ada ✓ "11–4 · 204 COPYING" 78 −4.1% +$1,531
  03 EB Eli ✓ "9–5 · 96 COPYING" 71 −3.0% +$677
  04 KA Kemi ✓ "8–5 · 44 COPYING" 64 −5.8% +$410
  05 GM Gus ✓ "8–6 · 41 COPYING" 58 −11% +$384
  (W–L = card wins–losses this contest; COPYING = live copiers; P&L = contest P&L.)
### Standings row V2 · Expanded (selected) 115:14254 — 464x514
- ink900 border 1.5 rgba(79,214,200,.6) r12. Header same as collapsed but rank amber and trailing icon chevronDown 14 (collapse).
- Body px12 pb12 gap10 col:
  - Cam tile 416(fill)x200 ink950 r10 overflow hidden: program feed = radial-gradient(ellipse at center, #292b30 0, #1b1c20 50%, #0d0d0f 100%); silhouette placeholder: head circle 65 at (175.5,56.3) + shoulders ellipse 164.7x130 at (125.7,134.3), both ~#2a2d33 fill. Tag at 10,10: bg rgba(11,12,14,.75) r6 px8 py4 gap6: dot6 short + "LIVE · CHEN" mono9 paper. Expand btn at 380,162: rgba(11,12,14,.75) r8 p6 icon expand 14 paper (4 corner brackets) → fullscreen trader cam.
  - Proof strip (component): ink950 r10, 5 equal cells border-r 1 ink700 (last none) pl10 pr6 py8 gap3: label GeistMono 8 ink500 .64 / value GeistMono 13. RETURN +18.4% long · MAX DD −6.2% short · RECORD 11–3 paper · RISK 2 / 5 paper · GAP 0.4 pt long. (GAP = trader return − median copier return.)
  - Open position box: bg rgba(240,68,90,.1) r8 px10 py8 gap3: "OPEN POSITION" mono9 ink500; "Short JUP/USDC · entry 0.873 · +$120 now" Geist SemiBold 13 paper; "card expires in 01:30 · copiers entered at the same price" GeistMono 10 ink300.
  - Copy capacity meter (component): gap6: row space-between mono9: "COPY CAPACITY ON THIS CARD" ink500 / "62% USED" signal; bar full-width h6 r3 ink700, fill signal 62%; note Geist 11 ink500 "Capped at 1.5% of this market’s liquidity so copiers can never move the price."
  - Buttons gap8 flex1 each r8 py11 center gap8: [FOLLOW →] gradient #4fd6c7→#9eedd9 text ink950 GeistMono 12 .96 + arrowRight16 · [COPY · FROM $10 ↓] short bg text paper + arrowDown16. (Copy button colour follows trader's side: short→short, long→long w/ ink950 text.)

### Score ring (EarnDuel Score, Sm 28)
- Track circle 28 (stroke ~2.5 ink700), arc volt from 12 o'clock clockwise ∝ score/100 (Figma reuses one arc asset; build proportional). Number GeistMono Medium 11 paper centred. Description: "Risk-adjusted: return per unit of drawdown (Calmar-style), 0–100. Default rank everywhere."
### Verified tick 16: signal filled circle (scalloped badge) with ink950 check. Meaning: record produced under contest rules with real money.

## Other rail tabs 115:14417 (each 488x984, ink950 border ink700 r16 p12 gap12; same tab bar; active tab bg ink700 paper, its badge removed)

### Signals 115:14418 (active Signals; Chat badge 12 remains)
- Header pl4 gap2: "Signals" Geist SemiBold 14 paper; "FROM THE 3 TRADERS YOU FOLLOW · ALSO SHOWN AS TOASTS" mono9 ink500.
- Signal card (component; authored at 1.105 scale — use: ink900 border 1 {tone} .5 r14 px14 py12 gap10): row gap10: avatar 40 ink800 initials Unbounded 13; col gap3: title Geist SemiBold 14 paper; sub GeistMono 9 .72 upper {tone colour}. Buttons row gap8, two flex1 r8 py11 GeistMono 12 .96 upper:
  1. border signal: AO "Ada tore her card: PHX-PERP LONG" / "followers see it 2 s early · capacity 18% used" signal. [COPY AT HER PRICE ↑] long bg ink950 text + arrowUp · [RESEARCH] ghost (ink900 border ink700 text ink300).
  2. border short: CW "Chen shorted JUP/USDC · $500" / "now · score 82 · 312 copying" ink300. [COPY AT HIS PRICE ↓] short bg paper text · [FORWARD] ghost.
  3. border long: CW "Chen closed JUP short · +$120" / "your copy: +$12 (+24%) · same exit price" long. [SHARE CARD] volt bg ink950 text · [DETAILS] ghost.
  4. border amber: GM "Gus is down 11% this round" / "your copy is capped at a $150 loss · $62 used" amber. [KEEP] ghost ink300 · [STOP COPY] ghost with paper text.
  Card height ~117 at 1x (129 in 1.105 render); gap 12.

### Chat 115:14486 (active Chat; Signals badge 3 remains)
- "Room chat · verified" card: ink900 border 1 ink700 r16 p16 gap12 (1x values).
  - Row space-between: "Ringside" Geist SemiBold 16 paper / "2,418 WATCHING" mono9 ink500.
  - Chat message (component): row gap10 items-start: avatar Sm 24 ink800; col gap4: [handle Geist SemiBold 12 paper + verified tick 16 gap5]; body Geist Regular 13 ink300 lh1.5; optional position chip rgba(61,220,132,.16) r4 px6 py2 GeistMono 9 long .72.
    @tradesbytemi ✓ "Chen’s been short every JUP card tonight. Copying with a basket." chip "COPYING CHEN · +$18"
    @kofi.o ✓ "Gus at −11% DD. Out of my basket."
    @abeni (no tick) "first time here, the $10 copy is actually nice"
  - Composer: ink950 border ink700 r10 pl12 pr8 py8 gap8: placeholder "Say something · attach your position" Geist 13 ink500 flex1; layers icon 16 ink300 (attach position).
  - Footnote Geist 11 ink500: "Verified tick = linked account with real money. Positions attached to messages are pulled from the account, not typed."

### My copies 115:14538 (active My copies)
- "Your copy portfolio" card ink900 border ink700 r16 p16 gap12:
  - Row: "Your copies" Geist SemiBold 16 paper / chip rgba(79,214,200,.16) r4 px6 py2 "BASKET · 3 TRADERS" mono9 signal.
  - 3 stat boxes gap8 flex1 ink950 r8 px10 py8 gap2: label GeistMono 8 ink500 .64 / value GeistMono 15: THIS ROUND +$42 long · MAX DD −3.1% short · CAP USED "$0 / $150" paper.
  - Allocation rows py5 gap10: avatar 24 + "Chen · 40%" Geist 13 paper flex1 + "+$24" GeistMono 13 long; "Ada · 35%" +$21 long; EB "Eli · 25%" "−$3" short.
- League teaser 115:14615: ink900 r10 px12 py10 gap8: "Copier league · you’re #14 of 2,310 · score 74 · inside the prize line" Geist 12 ink300 flex1; [OPEN LEAGUE →] ghost button (ink900 border ink700 r8 px18 py11 GeistMono 12 ink300) → League page (separate page in V2.1).

## Referenced from V2 68:1592 (not visible in V2.1)
### Research card · dealt card 68:2330 (420x438) — target of OPEN RESEARCH / RESEARCH
- ink900 border ink700 r16 p16 gap12.
- Row gap8: "JUP/USDC" Geist SemiBold 18 paper; chip "CARD #14" (as above); spacer; "01:30" GeistMono 14 amber.
- "VERIFIED DATA · UPDATED 10:14:32" mono9 ink500.
- "Where the room is" Geist SemiBold 13 paper; bar h10 r5 bg rgba(61,220,132,.6) fill short 71%; row space-between GeistMono 11: "71% short · 5 of 6 traders · $41k pooled" short / "29% long" long.
- Table: header GeistMono 8 ink500 .64 pb6 cols w150/60/60/60/58: ON THIS CARD, SIDE, SCORE, MAX DD, COPIERS. Rows border-t ink700 py7, 12px: name Geist Regular paper; side GeistMono (SHORT short / LONG long); score volt; DD short; copiers paper.
  Chen · 11–3 SHORT 82 −6.2% 312 · Ada · 11–4 SHORT 78 −4.1% 204 · Gus · 8–6 LONG 58 −11% 41.
- In-one-line box ink950 r8 px10 py8 gap4: "IN ONE LINE" GeistMono 8 ink500; "The two highest-scored traders are short from 0.873; the only long is also the room’s deepest drawdown." Geist 12 paper; "Generated from verified positions on this card. Not advice. Sources on tap." Geist 10 ink500.
- Buttons flex1 gap8 px6 py11: COPY CHEN ↓ (short) · FOLLOW ALL 3 → (gradient) · SHARE (ghost).
### Copier league (V2 portfolio card lower half 68:2428) — for League page
- Divider ink700 1px; row "Copier league" Geist SemiBold 15 paper / "SEASON 3 · BY SCORE" mono9 ink500.
- Rows r8 px8 py6 gap10: rank GeistMono 12 (01 amber, others ink300), avatar 24, handle Geist 13 paper flex1, score ring 28: 01 TM @tradesbytemi 91 · 02 KO @kofi.o 87 · You row bg rgba(215,240,74,.08) border 1 rgba(215,240,74,.5): "14" + volt avatar "YU" ink950 + "You" + 74.
- Note Geist 11 ink500 "Ranked on risk-adjusted copy returns, so diversified copiers win."
### V2 right column had tabs Room · Chat · League (3 tabs) and header "The room · ranked by EarnDuel Score" / "RISK-ADJUSTED · DRAWDOWN SHOWN · 6 LIVE" — superseded by V2.1.

## Component inventory
Avatar (Sm 24 r12 / Md 40 r20; tone Other ink800+paper, You volt+ink950; stacked variant border 2 in parent bg, overlap -8/-10) · Badge LIVE · LED timer (7-seg signal digits + glowing colon) · Copy status chip · Nav tab · Venue mark (r6 square: Jupiter signal J, Phoenix amber P, Che violet C) · Scorebug · Sponsor tab · Brand bug · Copy wave toast · Lower third · Viewer pills · Strip/Activity ticker · Strip/Partner markets · Now-on-the-card bar · Sentiment bar (short fill over long .6 track) · Button (short / long / gradient-signal / volt / ghost; r8 px18 py11 GeistMono 12 .96 upper + 16 icon) · Rail tab bar (segmented, counts) · Standings row V2 (collapsed / expanded-selected) · EarnDuel Score ring · Verified tick · P&L pill · Proof strip · Copy capacity meter · Open position box · Trader cam tile · Signal card (tone border) · Chat message + composer · Copy portfolio card + stat box · League teaser · Research card.

## Interactions
- Top nav: Watch (current) / Copy / League / Rooms / Hall of champions → pages. Copy status chip pause → pause copying Chen; click chip → My copies tab. Avatar → account.
- Rail tabs switch panel in place (Room default). Badges show unread counts (Signals 3, Chat 12); clear on open.
- Standings row click → expand (one at a time; chevronDown collapses, arrowRight on collapsed). Expanded: expand icon → fullscreen cam; FOLLOW → follow trader (gets signals 2 s early); COPY · FROM $10 → copy flow (min $10).
- Copy wave toast COPY → copy Chen's current position; toast auto-dismisses. Signals also appear as toasts.
- Replay 30 s → rewind stream 30 s; Clip this → create clip w/ invite link.
- Now-on-card: COPY CHEN (top scorer's side), FOLLOW ALL 3 (all traders on card), OPEN RESEARCH → research card popover. Timers (01:30 card expiry, 25:37 round clock) tick live.
- Signal buttons: copy at trader price, research, forward, share card, details, keep / stop copy.
- Chat composer: type + attach position (layers icon). OPEN LEAGUE → League page.
- Tape ticker scrolls horizontally; partner strip static.
