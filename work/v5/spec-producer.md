# Producer V4.2 spec (Figma 0y5FgDAx9wrAQNGT4j7PGC)

Conventions: fonts = Unbounded (display), Geist (UI), Geist Mono (data). "mono-label" = Geist Mono 500, uppercase, letter-spacing 0.08em, line-height 1.4. Geist SemiBold titles use letter-spacing -0.01em, lh 1.3. Body Geist 400 lh 1.5. Tokens by name (ink/950 etc.). Panels = ink/900 bg, radius 14, padding 14, flex column gap 8 unless stated.

## 1. Frame: Producer V4.2 · overlays in the nav (simple) — 118:16143, 1920x1200, bg ink/950

Top-level regions (x,y,w,h):
| Region | node | x | y | w | h | contents |
|---|---|---|---|---|---|---|
| HUD bar (known) | 118:16144 | 0 | 0 | 1292 | 71 | money bar |
| PROGRAM header row | 118:16145 | 16 | 85 | 335 | 18 | PROGRAM · ON AIR pill · spec text |
| Program monitor | 118:16150 | 16 | 113 | 1120 | 630 | feed + on-air overlays, 2px market/short tally |
| On air now panel | 118:17518 | 1152 | 85 | 280 | 292 | 5 layer rows with ✕ |
| Show timeline (known) | 118:16200 | 16 | 761 | 1432 | 106 | |
| Session header (known) | 118:16202 | 1464 | 16 | 420 | 181 | |
| Right-rail tabs | 118:16251 | 1464 | 213 | 424 | 35 | Social/Integrity/Sponsors/Seats/Motion/Clips |
| Social pulse | 118:16264 (inst of 72:4965) | 1464 | 261 | 424 | 256 | |
| Integrity monitor | 118:16265 (inst of 72:5001) | 1464 | 527 | 424 | 265 | |
| Alert queue · L5 | 118:16218 | 1464 | 802 | 424 | 272 | |
| Partners grid (HIDDEN) | 118:16203 | 1464 | 213 | 424 | 500 | "Partners" + "4 in · 5 out · 1 caller", 10 Seat tiles 134x112, 3-col grid gap 8 — this is the Seats tab content, hidden in V4.2 |
| Sources bar (vision mixer) | 118:16292 | 16 | 891 | 1313 | 153 | camera tiles, layout, TAKE |
| Cryptex picker · L3 (floating popover, overlaps sources bar) | 122:16109 (inst of 122:16064) | 157 | 848 | 620 | 248 | |
| Dock · overlays + production | 118:17543 | 237 | 1108 | 974 | 76 | bottom nav |

Right-rail stack: tabs 213 → Social 261 → Integrity 527 → Alert queue 802 (gaps ~10-13). NOTE the Social + Integrity panels are both visible stacked even though only "Social" tab is active (screenshot confirms). Sponsor inventory panel 72:5037 is NOT placed in this frame.

## 2. PROGRAM header row (118:16145)
flex, align center, gap 10.
- "PROGRAM": Geist Mono 500 12px, ls 0.96px, uppercase, paper.
- Pill "● ON AIR": bg market/short, radius 4, padding 2px 6px; Geist Mono 500 10px ls 0.8px uppercase, color ink/950.
- "1920×1080 · 60 fps · 00:44:12": Geist Mono 500 11px lh 1.3, ink/500.

## 3. Program monitor (118:16150) 1120x630
- Container: bg ink/950, border 2px solid market/short (tally), radius 10, overflow hidden, position relative. All overlays absolutely positioned (coords below are relative to monitor inner box; they are drawn at 0.5833 scale = 1120/1920, i.e. a scaled 1920x1080 program).
- Program feed (chart backdrop): linear-gradient(to bottom, #121417, #0a0b0d). Grid: 1px (0.583) lines rgba(42,45,51,0.35) every 56px both directions (20 vertical, 12 horizontal). Candlestick chart: ~70 candles, pitch ~14.58px starting x≈46.7, body w 8.17, wick w 1.17; up candles body rgba(61,220,132,0.55), wick rgba(61,220,132,0.5); down body rgba(240,68,90,0.55), wick rgba(240,68,90,0.5). Trend rises left→right from y≈330 to y≈130 (ends near top right under leaderboard). Good candidate for a single inline SVG / canvas.
- Overlay placements (x,y,w,h within monitor): Scorebug 56,31.5,282x49 · Brand bug 955.5,31.5,108.5x35 · Alert 320.8,99.2,478x60 · Leaderboard V2 on-air 777,175,287x222 · Lower third V2/Copy CTA 56,500,357x67 · Camera box 963.7,502.8,100x64 · PGM tag 945,560,165x20 · Strip/Stack 0,581,1120x54 (bottom, full width).
- PGM tag: bg market/short, radius 4, padding 3px 8px; "PGM · CAM CHEN + CHART" Geist Mono 500 10px ls 0.8px uppercase paper.
- Camera box (Widget/Camera box) as placed: 100x64, bg ink/900, border 0.583 ink/700, radius 12, column centered gap 4.7; avatar 23.3 circle bg brand/volt, "YU" Unbounded 600 7.6px ink/950; "You" Geist 600 7px paper. (Native = x1.714: 172x110, radius ~20, avatar 40, text 13/12.)

## 4. On-air overlays (native 1920x1080 program scale; in the Producer monitor multiply by 0.5833)

Shared: EarnDuel mark = "EarnDuel/Mark/Primary · Curl Clasp · Mono ink" (95:1672): lime disc badge with black "E" fist and lime-tinted opponent hand, ink seam + keyline; self-contained SVG. Avatar Sm = 24px circle (radius 12) bg ink/800, initials Unbounded 600 9px ls -0.18 paper. Avatar Lg = 64px circle, initials Unbounded 600 20px.

### 4a. Scorebug 23:1120 (placed 282x49 @0.5833 → native ~484x84)
- Container: bg rgba(18,19,22,0.94), radius 14, overflow hidden, flex row align center, box-shadow 0 10px 30px rgba(0,0,0,0.45).
- Cell 1 (stretch full height): bg brand/volt, padding 16, EarnDuel mark 52x52.
- Cell 2: column gap 6, padding 12px 18px. "SEMI-FINAL · R2" Geist Mono 500 11px ls 0.88 uppercase brand/signal. LED timer below: flex gap 5; digits 26.8x38 each (7-seg LED SVGs in brand/signal with glow), colon 8x38 = two 4x4 squares radius 1 bg brand/signal, box-shadow 0 0 6px rgba(79,214,199,0.55), at top 11 and 24. Shows "25:37".
- Divider: 1x60 ink/700.
- Cell 3: column gap 8, padding 12px 18px 12px 16px. Two rows (flex gap 10 align center): rank "01" Geist Mono 500 12px event/amber (row 2 "02" ink/300) · Avatar Sm "CW"/"AO" · name Geist 600 14px paper width 64 ("Chen"/"Ada") · P&L Geist Mono 500 14px market/long ("+$2,166" / "+$1,531").

### 4b. Sponsor tab (under scorebug) 62:16660
- Hangs under scorebug: bg rgba(11,12,14,0.9), border 1px ink/700, radius 0 0 10px 10px, padding 6px 14px, flex gap 10 center.
- "PRESENTED BY" Geist Mono 500 10px ls 0.8 uppercase ink/500. Logo slot: border 1px dashed ink/500, radius 5, padding 4px 14px, "SPONSOR LOGO" Geist Mono 500 10px ls 0.8 ink/300.

### 4c. Brand bug 23:1484 (variants Live / Replay / Break)
- Pill: bg rgba(11,12,14,0.6), radius 40, padding 10px 16px 10px 10px, flex gap 12 center.
- EarnDuel mark 40x40. Right column gap 2: "EARNDUEL" Unbounded 600 16px lh 1.1 ls -0.32 paper; row gap 6: 8px dot + state label Geist Mono 500 10px ls 0.8 uppercase.
- Live: "LIVE" market/short (dot market/short). Replay: "REPLAY" event/amber. Break: "BREAK" ink/300.

### 4d. Lower third 23:1323 (variant prop type)
- Container: bg rgba(18,19,22,0.94), radius 14, overflow hidden, flex row center.
- Accent bar left: 8px wide full height. Colors: Trader brand/volt · Trade alert market/short · Host brand/signal · Market brand/signal · Caller event/violet · Stat event/amber.
- Body: flex gap 20 center, padding 18px 36px 18px 22px. Text column gap 6: kicker Geist Mono 500 12px ls 0.96 uppercase; headline Unbounded 600 32px lh 1.1 ls -0.64 paper (36px/-0.72 for Trader & Host); sub Geist Mono 500 14px lh 1.3 ink/300.
- Right value cell (Trader, Trade alert, Stat, Market): bg ink/950, border-left 1px ink/700, padding 0 28px, column gap 6 align end, justify center, full height. Label Geist Mono 500 11px ls 0.88 uppercase ink/500; value Geist Mono 700 36px lh 1 ls -0.72.
Variants:
- Trader: Avatar Lg "CW" · kicker "#1 SEED  ·  RECORD 11–3" (brand/volt, preserve double spaces) · "Chen Wu" · "72% win rate · avg 1.4R · 11 fills" · right "P&L" / "+$2,166" market/long.
- Trade alert: icon box bg rgba(240,68,90,0.16) padding 14 radius 12 with 32px arrow-down icon (market/short) · kicker "TRADE  ·  10:14:32" market/short · "Chen shorts JUP/USDC" · "@ 0.873 · stop 0.89 · take 0.85 · 833 contracts" · right "RISK" / "$500" paper.
- Host: icon circle bg brand/volt padding 12 radius 40 with EarnDuel mark 40 · kicker "HOST" brand/signal · "Nzube" (36px) · "EarnDuel · Thursday Open" · no right cell.
- Caller: circle bg rgba(142,124,248,0.2) padding 16 radius 40 with 32px voice/waveform icon (violet) · "ON THE LINE  ·  CALLER" event/violet · "@tradesbytemi" · "Asks: is Gus over-leveraged on this short?" · no right cell.
- Stat: no icon; big "72%" Unbounded 700 64px lh 1 ls -1.92 event/amber · kicker "WIN RATE · THIS ROUND" event/amber · headline "Chen has won 8 of 11 cards" Geist 600 26px ls -0.26 paper · "Field average: 41%" · right "RANK" / "#1" event/amber.
- Market: icon box bg rgba(79,214,200,0.16) padding 14 radius 12 with 32px chart icon (signal) · "MARKET SET  ·  ROUND 2" brand/signal · "JUP/USDC · Spot" · "Regime: balanced auction · volatility low" · right "LAST" / "0.873" brand/signal.

### 4e. Lower third V2 / Proof 72:4595
- Container bg rgba(18,19,22,0.95), radius 14, overflow hidden, flex row center. Left accent 8px brand/volt full height.
- Body: flex gap 18 center, padding 16px 24px 16px 22px.
  - EarnDuel Score Lg 64x64: ring track (ellipse SVG, ink/700-ish) + score arc (brand/volt, proportional); centered "82" Geist Mono 500 22px paper (top 12.5); "SCORE" Geist Mono 500 7px ls 0.56 uppercase ink/500 (top 40).
  - Column gap 6: row gap 8 = "Chen Wu" Unbounded 600 32px ls -0.64 paper + Verified tick 16px (tick badge SVG; "record produced under EarnDuel contest rules with real money"); "VERIFIED · #1 BY SCORE · 312 COPYING" Geist Mono 500 11px ls 0.88 uppercase brand/volt.
- Proof strip (66:1135) w 440: bg ink/950, radius 10, flex row, 5 equal cells (flex 1), each column gap 3, padding 8px 6px 8px 10px, border-right 1px ink/700 (last none). Label Geist Mono 500 8px ls 0.64 uppercase ink/500; value Geist Mono 500 13px lh 1.3.
  Cells: RETURN "+18.4%" market/long · MAX DD "−6.2%" market/short · RECORD "11–3" paper · RISK "2 / 5" paper · GAP "0.4 pt" market/long.
- Trailing spacer 20px.

### 4f. Lower third V2 / Copy CTA 72:4627 (the one on air in V4.2; placed 357x67 → native 612x114)
- Container bg rgba(18,19,22,0.95), radius 14, overflow hidden. Left accent 8px market/short.
- Text column gap 6, padding 16px 24px 16px 22px, nowrap: "COPY AT HIS PRICE · SAME ORDER, SAME PRICE" Geist Mono 500 11px ls 0.88 uppercase market/short; "Chen shorts JUP/USDC" Unbounded 600 32px lh 1.1 ls -0.64 paper; "From $10 · first $10 on us · capacity 62% used" Geist Mono 500 14px lh 1.3 ink/300.
- Right cell: bg ink/950, padding 12, full height; QR placeholder 90x90 bg paper radius 16 — placeholder QR pattern: 3.6px ink/950 modules (radius 2), three finder squares 25.2 (ink/950 r8 › paper 18 r5 › ink/950 10.8 r3) at TL/TR/BL, center paper square 20 r12 holding EarnDuel mark 15.8. Implement with a real QR image (description: "encodes the seat claim URL + serial").

### 4g. Alert 23:1393 (native width 820; placed @0.5833 = 478)
- Container: bg rgba(18,19,22,0.96), border 2px solid <accent @0.7>, radius 18, overflow hidden, box-shadow 0 0 40px 0 <accent @0.35>, flex row center.
- Icon cell: bg <accent>, padding 0 24px, full height, 40px icon (ink/950 glyph).
- Text column flex 1, gap 6, padding 18px 24px: kicker Geist Mono 500 13px ls 1.04 uppercase <accent>; headline Unbounded 600 34px lh 1.1 ls -0.68 paper (Time: 48px ls -0.96).
- Value cell: bg ink/800, padding 0 28px, full height, align end/center; value Geist Mono 700 34px lh 1 ls -0.68.
Variants (accent · icon · kicker · headline · value/value-color):
- Lead change: event/amber rgba(240,174,60,·) · trophy · "NEW LEADER" · "Chen takes #1" · "+$2,166" market/long
- Big fill: market/long rgba(61,220,132,·) · arrow-up · "BIG FILL" · "Ada banks the take" · "+$750" market/long
- Stop hit: market/short rgba(240,68,90,·) · arrow-down · "STOPPED OUT" · "Ben’s stop is hit" · "−$500" market/short
- Combo: event/violet rgba(142,124,248,·) · chart · "3× COMBO" · "Gus is on a run" · "+$1,120" market/long
- Tapped out: market/short · close (×) · "TAPPED OUT" · "Fatima is eliminated" · "−$503" market/short
- Card torn (variant name "Card revealed"): brand/signal rgba(79,214,200,·) · eye · "CARD TORN" · "JUP/USDC · SHORT" · "01:30" brand/signal
- Time: brand/volt rgba(215,240,74,·) · pause · "TIME" · "Round 2 is over" (48px) · "25:00" brand/volt

### 4h. Widget / Leaderboard V2 · by score (on-air) 72:4483 (native w 492; placed at 0.5833 = 287)
- Container: bg rgba(18,19,22,0.95), border 1px ink/700, radius 14, padding 14, column gap 6.
- Header row space-between: left column gap 2: "Leaderboard" Geist 600 15px ls -0.15 paper; "RANKED BY EARNDUEL SCORE · RISK-ADJUSTED" Geist Mono 500 8px ls 0.64 uppercase ink/500. Right Badge LIVE: bg market/short, radius 4, padding 3px 6px, gap 4, 6px dot (paper) + "LIVE" Geist Mono 500 10px ls 0.8 paper.
- Column headers row padding 0 8, Geist Mono 500 8px ls 0.64 uppercase ink/500; widths: "#" 30 · "TRADER" 190 · "SCORE" 60 · "MAX DD" 70 · "P&L" 100.
- Rows: padding 6px 8px, radius 8, flex center. Row 1 bg rgba(240,174,60,0.08); rows 2-6 bg ink/950. Rank Geist Mono 500 13px (01 event/amber, others ink/300) w30; trader cell w190 h28 gap 8: Avatar Sm + name Geist 600 13px ls -0.13 paper + Verified tick 16; score cell w60: EarnDuel Score Sm 28px ring (number Geist Mono 500 11px paper centered); Max DD Geist Mono 500 12px market/short w70; P&L Geist Mono 500 13px market/long right-aligned w100.
- Data: 01 CW Chen 82 −6.2% +$2,166 · 02 AO Ada 78 −4.1% +$1,531 · 03 YU Nomvula 76 −3.4% +$300 · 04 EB Eli 71 −3.0% +$677 · 05 KA Kemi 64 −5.8% +$410 · 06 GM Gus 58 −11% +$384.
- Footer: "Sorted by score, not P&L: a big win with a deep drawdown doesn’t top the board." Geist 400 11px lh 1.5 ink/500, w 460.
- Score ring look (screenshot): thin circular track with lime/amber arc proportional to score, number centered.

### 4i. Strip/Stack 30:3723 (full-width bottom stack; native 1920 wide, placed at 1120 → ×1.714 to get native)
Stack = Strip/Activity (top) + Strip/Partner markets (below), flex column.
- Strip/Activity (native h 40; placed 23.3): bg rgba(11,12,14,0.92), border-top 1px ink/700, flex center. Label cell bg ink/800, padding 0 20, "LIVE TAPE" Geist Mono 500 12px ls 0.96 uppercase paper (known component "strip/activity ticker" — see existing spec). Ticker items gap 20, each: name ink/300 · action (↓ SHORTED market/short / ↑ LONGED market/long / × PASSED market/short) · "jupiter-07" ink/300 · "$500 × 1" ink/500; Geist Mono 500 12px.
- Strip/Partner markets 62:16620 (native h 52; placed 30.3): bg rgba(18,19,22,0.97), flex center.
  - Label cell bg brand/volt padding 0 20: "PARTNERS" Geist Mono 500 12px ls 0.96 uppercase ink/950.
  - Items (flex 1 row): each padding 0 22, gap 10, border-right 1px ink/700, full height: Venue mark 26px (rounded 6 square; Jupiter brand/signal "J", Phoenix event/amber "P", Che event/violet "C"; letter Unbounded 600 13px ink/950) · venue name Geist 600 16px paper · pair Geist Mono 500 11px ls 0.88 uppercase ink/300 · price Geist Mono 500 14px paper · change Geist Mono 500 12px.
    Data: Jupiter JUP/USDC 0.8730 "▼ 1.2%" short · Phoenix PHX-PERP 5,641.00 "▲ 0.6%" long · Che CHE-FUT 12.84 "▼ 0.3%" short · Jupiter SOL/USDC 148.22 "▲ 2.4%" long.
  - Right "presented by (headline sponsor)" cell: bg ink/800, padding 0 24 0 20, gap 12: "PRESENTED BY" Geist Mono 500 10px ls 0.8 ink/500 + dashed logo slot (1px dashed ink/500, radius 6, padding 6px 18px) "SPONSOR LOGO" Geist Mono 500 11px ink/300.
- Strip/Partners 30:3696 (alt strip, not on air in V4.2): 1920x56, bg rgba(18,19,22,0.96). Label cell bg ink/800 padding 0 20 "PARTNERS" Geist Mono 500 12px ls 0.96 ink/300. Items row gap 48 padding-left 32: Venue mark 28 + name Geist 600 18px ls -0.18 paper (Jupiter, Phoenix, Che); then 3× dashed slots (1px dashed ink/500, radius 8, padding 8px 22px) "PARTNER LOGO" Geist Mono 500 11px ls 0.88 ink/500. Right-aligned (flex 1, pr 32) "MARKET DATA BY PARTNER VENUES" Geist Mono 500 10px ls 0.8 ink/500.

### 4j. Camera PIP box + tag — see §3 (Widget/Camera box, "PGM · CAM CHEN + CHART" tag sits just above box bottom-right).

## 5. On air now panel (118:17518) 280x292
- bg ink/900, radius 14, padding 14, column gap 8.
- Header: flex gap 8 center: "On air now" Geist 600 15px ls -0.15 paper + 8px dot market/short.
- Rows (5x, 252x36): bg ink/950, radius 8, padding 8px 10px, flex gap 8 center.
  - layer tag Geist Mono 500 9px ls 0.72 uppercase ink/500 ("L1","L2","L3").
  - label Geist 400 13px lh 1.5 paper, flex 1.
  - "✕" Geist 600 13px ink/300 (button; removes graphic).
  Rows: L1 "Bug" · L2 "Scorebug + tape" · L3 "Lower third · Trade alert" · L3 "Leaderboard" · L3 "Camera box".
- Footer: "Tap ✕ to take a graphic out." Geist 400 11px ink/500.

## 6. Right rail tabs (118:16251) 424x35
- Segmented control: bg ink/900, radius 10, padding 4, flex gap 4. Tabs flex 1 (66x27), radius 7, padding 7px 6px, centered; Geist 600 10px ls -0.1 lh 1.3.
- Active (Social): bg ink/700, text paper. Inactive: no bg, text ink/500.
- Labels: Social · Integrity · Sponsors · Seats · Motion · Clips.

## 7. Alert queue · L5 (118:16218) 424x272
- Panel bg ink/900, radius 14, padding 14, column gap 8.
- Header space-between: "Alert queue · L5" Geist 600 15px ls -0.15 paper; pill "AUTO" bg rgba(61,220,132,0.16), radius 4, padding 2px 6px, Geist Mono 500 10px ls 0.8 uppercase market/long.
- Rows 396x36: radius 8, padding 8px 10px, flex gap 10 center. Priority chip (radius 4, padding 2px 6px, Geist Mono 500 10px ls 0.8 uppercase ink/950 text) · label Geist 400 13px paper flex 1 · status pill (radius 4 padding 2px 6px Geist Mono 500 10px ls 0.8 uppercase).
  1. bg rgba(240,68,90,0.1) · chip "P1" bg event/amber · "Lead change · Chen takes #1" · status "ON AIR" bg market/short text ink/950.
  2. bg ink/950 · "P3" bg market/long · "Big fill · Ada +$750" · "NEXT" bg rgba(79,214,200,0.16) text brand/signal.
  3. bg ink/950 · "P4" bg event/violet · "Combo · Gus 3×" · "QUEUED" bg rgba(162,166,176,0.16) text ink/300.
  4. bg ink/950 · "L3" bg market/short · "Trade alert · Chen shorts JUP" · "QUEUED" (same as 3).
- Buttons row: flex gap 8, 3 equal (flex 1), radius 8, padding 11px 18px, Geist Mono 500 12px ls 0.96 uppercase centered.
  - "SKIP", "HOLD QUEUE": bg ink/900, border 1px ink/700, text ink/300.
  - "FIRE NEXT": bg brand/volt, text ink/950 (no border, 2px shorter: 39 vs 41).

## 8. Sources bar (vision mixer) 104:10798 → instance 118:16292, 1313x153
- Container: bg ink/900, border 1px ink/700, radius 14, padding 12, flex row gap 10 align center.
- Label column gap 4: "SOURCES" Geist Mono 500 11px ls 0.88 uppercase paper; "BY SCORE" Geist Mono 500 9px ls 0.72 ink/500.
- Camera tile 148x104: bg ink/950, radius 8, overflow hidden, border 1px ink/700 (normal) | 3px market/short (PGM) | 3px market/long (PVW).
  - Feed thumb 148x83: radial-gradient(ellipse at center, rgba(41,43,48,1) 0%, rgba(27,28,32,1) 50%, rgba(13,13,15,1) 100%) + a person silhouette (head circle 23px at 62,20; shoulders ellipse 58x46 at 45,48; ink greys).
  - Score ring 28px top-right (inset 6/6): EarnDuel Score Sm with number Geist Mono 500 11px paper.
  - Tally chip top-left (inset 6/6) for PGM/PVW: bg market/short ("PGM") or market/long ("PVW"), radius 4, padding 2px 5px, Geist Mono 500 9px ls 0.72 uppercase ink/950.
  - Name bar bottom h22: bg rgba(11,12,14,0.85), padding 3px 6px, gap 6: name Geist 600 11px ls -0.11 paper · flex spacer · P&L Geist Mono 500 10px market/long.
  - Tiles by score: Chen 82 +$2,166 PGM · Ada 78 +$1,531 PVW · Eli 71 +$677 · Kemi 64 +$410 · Gus 58 +$384.
- "Chart" tile 110x104: border 1px ink/700, feed = linear-gradient(to bottom, #121417, #0a0b0d) + faint grid rgba(42,45,51,0.35) + mini candle line; label "Chart" Geist 600 11px paper at left 7 top 83.
- "Caller" tile 110x104: bg rgba(142,124,248,0.16), border 1px ink/700; glyph "〰" Geist 600 30px lh 1.1 event/violet centered-ish (left 35 top 25); label "Caller" Geist 600 11px paper bottom-left.
- Layout column (195 wide) gap 8:
  - "LAYOUT" Geist Mono 500 9px ls 0.72 uppercase ink/500.
  - 4 options, gap 6, each column gap 3 centered: icon box 44x26 bg ink/950 radius 4 border 1px ink/700; label Geist Mono 500 8px ls 0.64 uppercase ink/500. Selected (DUEL): border 2px brand/signal, label brand/signal.
    Icon glyphs (rects radius 1 inside box): SINGLE one 38x20 rgba(92,96,107,0.8); DUEL two 18x20 halves rgba(240,68,90,0.8) | rgba(61,220,132,0.8); PIP 38x20 rgba(42,45,51,0.8) + small 13x8 rgba(243,243,238,0.8) bottom-right; QUAD four 18x9 rgba(92,96,107,0.8).
    Labels: SINGLE · DUEL · PIP · QUAD.
  - Buttons row gap 8: "AUTO · LOCK" bg ink/800 border 1px ink/700 radius 8 padding 10px 16px Geist Mono 500 12px ls 0.96 uppercase paper; "TAKE" bg market/short radius 8 padding 10px 16px same type, paper.
  - Hint: "Click = preview · Take = cut to air" Geist Mono 500 8px ls 0.64 uppercase ink/500.

## 9. Cryptex picker · L3 (122:16064; instance 122:16109 at 157,848 — floats over sources bar, above dock)
- 620x248, bg ink/900, border 1px rgba(79,214,200,0.5), radius 18, overflow hidden, box-shadow 0 14px 32px rgba(0,0,0,0.6). Absolutely laid out:
- Title "L3 · LOWER THIRDS" Geist Mono 500 10px ls 0.8 uppercase brand/signal at (17,13).
- Preview box (17,39) 170x96: bg ink/950, border 1px ink/700, radius 10, overflow hidden. Inside: camera feed (radial gradient same as source tiles + silhouette) and a miniature Trade-alert lower third at (7,73) scaled 0.12 (tiny red-accent pill). Build as the real Lower third scaled via transform: scale(0.12), origin top-left.
- Caption (17,141): "PREVIEW · M · BOTTOM-LEFT" Geist Mono 500 8px ls 0.64 uppercase ink/500.
- Drums area (x 199–609, y 45–195):
  - Column headers at y 37: "GRAPHIC" (x215) · "SIZE" (x401) · "POSITION" (x487); Geist Mono 500 8px ls 0.64 uppercase ink/500.
  - Column dividers: 1x150 ink/700 at x375 and x461, y45.
  - Selection band: (205,101) 396x36, bg ink/700, border 1px rgba(79,214,200,0.6), radius 9 — spans all three drums.
  - Drum items, vertical wheel, centred row = selected. Item rows at y ≈ 51.5 (±2), 79.5 (±1), 108.5 (selected), 138.5 (±1), 169.5 (±2):
    - Selected: Geist 600 16px ls -0.16 paper.
    - ±1: Geist 400 13px ink/300 opacity 0.5.
    - ±2: Geist 400 11px ink/300 opacity 0.22.
    - GRAPHIC: Host / Trader / **Trade alert** / Caller / Stat.
    - SIZE: S / **M** / L (no ±2).
    - POSITION: **Bottom-left** / Bottom-centre / Left third (nothing above selected).
  - Fades: top (199,45) 410x34 linear-gradient(to bottom, #121316, rgba(18,19,22,0)); bottom (199,159) 410x34 linear-gradient(to bottom, rgba(18,19,22,0), #121316).
- Hint (17,213): "Scroll or drag a drum · click the band or press Take" Geist Mono 500 9px ls 0.72 uppercase ink/500.
- Buttons at y199: "TAKE OUT" (x428) bg ink/800, border 1px ink/700, radius 9, padding 9px 14px, Geist Mono 500 12px ls 0.96 uppercase ink/300. "TAKE" (x533) bg market/short, radius 9, padding 9px 18px, same type in paper.

## 10. Producer bottom nav — Dock · overlays + production (118:17543) 974x76 at (237,1108)
- Container: bg ink/950, border 1px ink/700, radius 14, padding 8px 12px, flex row gap 4 center.
- Toolbar item: column gap 6 center, padding 10px 12px 8px, radius 8, position relative. Icon 20px (ink/300 line icons), label Geist 600 11px ls -0.11 lh 1.3. Status dot: 6px circle absolutely at left 56 / top 6 (fixed from item's left edge).
- States: default text ink/300, no bg. "active" (currently selected layer) bg rgba(79,214,200,0.14), text + icon brand/signal. "on" (engaged/live toggle) bg rgba(61,220,132,0.14), text + icon market/long, dot market/long. Dot on a layer with a graphic currently on air: brand/signal dot (L1, L2, L3).
- Items (width): L1 Bug 72 (layers icon, dot) · L2 Scorebug 97 (shape icon, dot) · L3 Lower thirds 125 (ACTIVE, lower-third icon, dot) · L4 Moments 90 (trophy, no dot) · L5 Alerts 83 (ON, regime/gauge icon, green dot) · divider 1x36 ink/700 · Camera 72 (video) · Mic 72 (mic) · Screen 72 (monitor) · Record 72 (record circle) · Auto 72 (ON, auto/cycle icon, green dot) · Settings 76 (sliders).

## 11. Right-rail panels
### Social pulse 72:4965 (instance 118:16264) 424 wide
- bg ink/900, border 1px ink/700, radius 14, padding 14, column gap 10.
- Header space-between: "Social pulse" Geist 600 14px ls -0.14 paper; pill "LIVE" bg market/short, radius 4, padding 2px 6px, Geist Mono 500 9px ls 0.72 uppercase ink/950.
- Stat row: 4 equal tiles gap 6; tile bg ink/950 radius 8 padding 6px 8px column gap 2; label Geist Mono 500 7px ls 0.56 uppercase ink/500; value Geist Mono 500 14px paper. WATCHING 2,418 · COPYING 918 · SHARES/MIN 34 · NEW TODAY 612.
- Item rows: bg ink/950 radius 8 padding 6px 8px flex gap 8 center; left column (gap 1): title Geist 400 12px paper, meta Geist Mono 500 8px ls 0.64 uppercase ink/500; right pill Geist Mono 500 9px ls 0.72 radius 4 padding 2px 6px.
  - "Copy wave · Chen short" / "312 in 60 s" / "READY TO AIR" bg market/short text ink/950.
  - "Most copied tonight" / "Chen · 312" / "F7" bg rgba(79,214,200,0.16) text brand/signal.
  - "Share card trending" / "Ada +$41 · 88 shares" / "F8" bg rgba(142,124,248,0.16) text event/violet.
### Integrity monitor 72:5001 (instance 118:16265)
- bg ink/900, border 1px rgba(240,174,60,0.5) (amber alert border), radius 14, padding 14, column gap 10.
- Header: "Integrity" Geist 600 14px paper; pill "PRODUCER ONLY" bg rgba(240,174,60,0.16) text event/amber Geist Mono 500 9px.
- Column heads Geist Mono 500 8px ls 0.64 uppercase ink/500: TRADER w120 · CAPACITY w130 · GAP w70 · FLAGS w70.
- Rows padding 4px 0: name Geist 600 12px paper w120 · capacity bar 120x6 bg ink/700 radius 3 overflow hidden with fill (h6) · 10px spacer · gap Geist Mono 500 12px w70 · flags Geist Mono 500 12px.
  - Chen: fill 62% (74.4px) brand/signal · "0.4 pt" market/long · "—" ink/500.
  - Ada: fill 34% (40.8px) brand/signal · "0.7 pt" market/long · "—" ink/500.
  - Gus: fill 93% (111.6px) event/amber · "3.6 pt" market/short · "1" market/short.
- Alert box: bg rgba(240,68,90,0.1), radius 8, padding 8px 10px, flex gap 8 center: text "Gus: gap 3.6 pt and one exit flag. Copy capacity auto-reduced to 50%." Geist 400 12px paper flex 1; Button "REVIEW" bg ink/900 border 1px ink/700 radius 8 padding 11px 18px Geist Mono 500 12px ls 0.96 ink/300.
- Footer: "Aggregates only. The producer never sees an individual copier’s position." Geist 400 11px ink/500.
### Sponsor inventory 72:5037 (Sponsors tab content; not placed in V4.2 frame)
- Same shell as Social pulse (ink/700 border). Header "Sponsor inventory" + pill "REVENUE" bg rgba(215,240,74,0.16) text brand/volt.
- Rows (same item-row style):
  - "Presented-by tab (scorebug)" / "Headline sponsor · 1.9M imp" / "ON AIR" bg market/short text ink/950.
  - "Partner strip · rotation" / "Jupiter · Phoenix · Che · 4 partners" / "ON AIR".
  - "Copy CTA lower third" / "“Copy at his price” by Jupiter · —" / "NEXT" bg rgba(79,214,200,0.16) brand/signal.
  - "Break slate" / "Open slot · —" / "UNSOLD" bg rgba(162,166,176,0.16) ink/300.
### Seats tab (hidden "Partners grid" 118:16203 — only Seats content present in the frame)
- Header row gap 8: "Partners" Geist 600 15px paper + "4 in · 5 out · 1 caller" Geist Mono 500 11px ink/500.
- Grid 3 cols, gap 8, tiles 134x112 (Seat tile native ~180x150, scaled 0.745). Seat tile: linear-gradient(to bottom, #2b2b30, #121316), radius 12, overflow hidden; top-left badge bg ink/950 radius 4 padding 3px 6px "HOST" Geist Mono 500 10px ls 0.8 paper; center 40px icon (screen); bottom-left name "Stage" Geist 600 12px paper; bottom-right 14px mic icon. (10 tiles.)
### Motion tab / Clips tab: no panel instances exist in the V4.2 frame. The Motion panel component (§12) is the intended Motion content. No Clips panel found.

## 12. Motion
### Motion preset 74:1191 (component set; variants Slide/Rise/Punch/Lock/Tear/Cut) — card 220x200
- bg ink/900, border 1px ink/700, radius 14, overflow hidden, position relative.
- Diagram (9,9) 200x130: bg ink/950 radius 10 (dark well).
- Name (13,147) Geist 600 15px ls -0.15 paper. Timing (right, top 149, x145 for most; Tear x106, Cut x112) Geist Mono 500 11px lh 1.3 colored. Usage (13,169) Geist Mono 500 8px ls 0.64 uppercase ink/500.
- Variants (name · timing in/out ms · color · usage · diagram):
  - Slide · "420 / 240" · brand/signal · "L3 lower thirds, sidebars" · a dark bar (ink/700) with a 4px signal vertical accent near its left, sliding horizontally.
  - Rise · "360 / 200" · event/violet · "L2 strips, scorebug, tickers" · two stacked ink/700 bars with dashed up-arrow between.
  - Punch · "240 / 200" · event/amber · "L5 alerts, countdown digits" · dashed outline box 132x62 (bg rgba(243,243,238,0.08), 1px dashed ink/500, r6) containing an ink/700 108x46 bar with a 24px amber block on its left.
  - Lock · "520 / 280" · brand/volt · "L4 versus, title cards, stingers" · volt ring with EarnDuel "E" mark center, dashed arrows converging from left and right.
  - Tear · "180 + 420 + 420" · market/short · "Card reveals" · ink/700 card with a zigzag tear line across middle, a red (market/short @~0.6) torn corner flying off top-right.
  - Cut · "fade 120 / 120" · ink/300 · "Reduced motion, emergencies" · plain ink/700 rect 100x46 centered.
### Motion panel 74:1192 (Producer/Motion panel) — 460 wide popover
- bg ink/900, border 1px rgba(79,214,200,0.5), radius 16, padding 16, column gap 14, filter drop-shadow(0 16px 20px rgba(0,0,0,0.5)).
- Header: column gap 2 — "Motion" Geist 600 16px ls -0.16 paper; "LOWER THIRD · TRADE ALERT" Geist Mono 500 9px ls 0.72 uppercase ink/500. Right pill "L3" bg rgba(142,124,248,0.16) text event/violet Geist Mono 500 9px.
- Section labels (Geist Mono 500 9px ls 0.72 uppercase ink/500): "SHOW STYLE · SETS THE MOTION VARIABLE MODE FOR THE WHOLE SHOW", "IN", "OUT", "TIMING AT STANDARD", "APPLY TO".
- Show-style segmented: bg ink/950, radius 10, padding 4, gap 4; 3 equal segments radius 7 padding 6px 0, column gap 1 centered: name Geist 600 12px + multiplier Geist Mono 500 8px ls 0.64. Selected "Standard" bg ink/700, name paper, "×1.0" brand/signal. Others ink/500: "Snappy" "×0.75", "Cinematic" "×1.4".
- IN chips (flex gap 6, equal): radius 8 padding 8px 0, Geist 600 12px. Selected: bg rgba(79,214,200,0.14), border 1px brand/signal, text brand/signal. Unselected: bg ink/950, border 1px ink/700, text ink/300. IN: **Slide** · Rise · Punch · Lock · Cut. OUT: **Mirror** · Fade · Drop · Wipe.
- Timing bar 428x44: segments h14 radius 4 at top 0: IN 55.9px rgba(79,214,200,0.8); HOLD from x59.9 w304.2 ink/700; OUT from x368.1 w55.9 rgba(240,68,90,0.8). Labels under each (top 20) Geist Mono 500 8px ls 0.64 uppercase ink/300: "IN 420 ms" · "HOLD 6 s" · "OUT 240 ms" (OUT label right-aligned under its bar in screenshot).
- Note: "ease/enter in · ease/exit out · hold auto-dismisses, or waits for the cue" Geist 400 11px ink/500.
- APPLY TO segmented (gap 6, equal, radius 8, padding 7px 0, Geist 400 12px): "This graphic" bg ink/700 paper (selected) · "All L3" bg ink/950 ink/500 · "Whole show" bg ink/950 ink/500.
- Toggle row gap 10: "Reduced motion (all presets → Cut)" Geist 400 13px paper flex 1; switch 36x20 (off: track ink/700, white/paper 16px knob left).
- Buttons gap 8 equal, radius 8, padding 11px 18px, Geist Mono 500 12px ls 0.96 uppercase: "PREVIEW ON PVW" bg ink/900 border 1px ink/700 text ink/300 · "SAVE TO GRAPHIC" bg brand/volt text ink/950.

## 13. Frame: Producer V4 · mobile portrait (83:8238) 390x844, bg ink/950 (phone frame, dark)

Top-level regions (x,y,w,h):
| Region | node | x | y | w | h | contents |
|---|---|---|---|---|---|---|
| iOS status bar | 83:8239–42 | 0 | 15 | 390 | ~20 | "9:41" (x40) + 3 status glyph rects at x290/312/334 |
| Producer pill | 83:8243 | 16 | 50 | 358 | 48 | title, ON AIR, program time, LED timer, Go-live button |
| Program monitor | 83:8253 | 16 | 108 | 358 | 201 | same composition as desktop at scale 358/1920 = 0.1865 (2px market/short tally border, radius ~10) |
| Stage progress | 83:8261 | 16 | 319 | 358 | 4 | segmented show timeline |
| Graphics deck | 83:8270 | 16 | 333 | 358 | 178 | "GRAPHICS DECK" + 2x2 cards |
| Alert queue | 83:8304 | 16 | 521 | 358 | 159 | 2 rows + FIRE NEXT |
| Preset chips | 83:8322 | 16 | 690 | 482 (overflows → horizontal scroll) | 32 | 5 numbered chips |
| Tab bar | 83:8343 | 0 | 761 | 390 | 83 | 5 toolbar items |
| Home indicator | 83:8349 | 128 | 834 | 134 | 5 | rounded bar (paper-ish) |

- Producer pill: bg ink/900, radius 14, padding 8px 8px 8px 12px, flex gap 8 center. Left column flex 1 gap 2: row gap 6 = "Thursday Open" Geist 600 14px ls -0.14 paper + pill "● ON AIR" bg market/short radius 4 padding 2px 6px Geist Mono 500 9px ls 0.72 ink/950; below "PROGRAM · 00:44:12" Geist Mono 500 9px ls 0.72 uppercase ink/500. LED timer (half-size: digits 13.4x19, gap 2.5, colon 4x19 with 2px dots at top 5.5 / 12, glow 0 0 3px rgba(79,214,199,0.55)) showing "25:37". Go live button 36x36 circle: bg rgba(240,68,90,0.16), border 1px market/short, radius 18, 18px record icon (market/short ring+dot).
- Program monitor overlays at mobile scale: Scorebug (17.9,10.1) 90x15.7 · Brand bug (304.6,10.1) 35.5x11.2 · Alert (102.6,31.7) 153x18.6 · Leaderboard V2 (248,55.9) 92x71 · Lower third V2/Copy CTA (17.9,159.6) 114x21 · Strip/Stack (0,185.3) 358x17. (No camera box / PGM tag on mobile.) Easiest: render the desktop 1920x1080 program DOM and transform: scale(0.1865).
- Stage progress (358x4, absolutely placed bars h4 radius 2): 0–15.9 rgba(142,124,248,0.6) (PRE) · 17.9–123.3 rgba(79,214,200,0.45) (QF) · 125.3–141.2 ink/700 (break) · 143.2–248.6 rgba(79,214,200,0.8) (SF, current) · 250.6–266.5 ink/700 · 268.5–338.1 rgba(79,214,200,0.3) (Final) · 340.1–356 rgba(240,174,60,0.8) (Result). Playhead 2x10 market/short at x193.3, y −3.
- Graphics deck: label "GRAPHICS DECK" (Geist Mono 500 ~10px ls 0.8 uppercase ink/300). Grid 2 cols gap 8, rows gap 8; card 175x76: dark card (bg ink/900, radius ~10, border 1px ink/700) with a thumbnail area (top ~54px) and a 22px footer row: key chip (e.g. "F1": bg paper? screenshot shows small outlined/paper chip radius 4, Geist Mono 500 9px), name Geist 400 12px paper flex 1, status pill Geist Mono 500 8px uppercase radius 4 padding 2px 6px.
  - F1 "Countdown" · status "ARMED" (amber tint bg rgba(240,174,60,0.16), text event/amber); card border event/amber 1-2px (armed/selected). Thumb: big "3" in a ring (Countdown component 52x52, Unbounded, paper on ink with signal ring).
  - F2 "Versus" · "READY" (bg rgba(162,166,176,0.16) text ink/300). Thumb: Versus/1v1 (CW vs GM tiles with volt "VS").
  - F3 "Round title" · "READY". Thumb: "SEMI-FINAL" Unbounded title card with volt EarnDuel mark.
  - F4 "Research" · "ON CARD" (neutral pill). Thumb: "Round results" — "Chen & Ada advance" mini table.
- Alert queue (mobile): bg ink/900, radius 12, padding 10, column gap 6. Header: "Alert queue" Geist 600 13px ls -0.13 paper; pill "⚠ INTEGRITY · GUS" bg rgba(240,174,60,0.16) text event/amber Geist Mono 500 9px ls 0.72. Rows radius 8 padding 6px 8px gap 8: chip Geist Mono 500 9px (P1 bg event/amber; P3 bg market/long; ink/950 text), label Geist 400 12px paper, status Geist Mono 500 8px ls 0.64. Row 1 bg rgba(240,68,90,0.1) "Lead change · Chen" "ON AIR" (bg market/short, ink/950). Row 2 bg ink/950 "Big fill · Ada +$750" "NEXT" (bg rgba(79,214,200,0.16), brand/signal). Button full width h44 bg brand/volt radius 8 "FIRE NEXT" Geist Mono 500 12px ls 0.96 ink/950.
- Preset chips: flex gap 8, horizontal scroll. Chip: bg ink/900, border 1px ink/700, radius 16, padding 6px 10px 6px 8px, gap 6; number badge bg paper radius 4 padding 2px 6px Geist Mono 500 9px ink/950; label Geist 400 12px ink/300. Selected (2 Trade alert): bg rgba(240,68,90,0.14), border 1px market/short, label market/short. Chips: 1 Trader · 2 Trade alert · 3 Research · 4 Proof · 5 Copy CTA.
- Tab bar (390x83, bg ink/950 with top hairline ink/700 — inferred): 5 Toolbar items 72x58 at x 8 / 83.5 / 159 / 234.5 / 310, y5 (same Toolbar item component as desktop dock: icon 20, label Geist 600 11px). Items: Program (ACTIVE: bg rgba(79,214,200,0.14), icon+label brand/signal, 6px signal dot top-right) · Deck (grid icon) · Social (lines icon) · Clips (person icon) · Tools (sliders icon) — inactive ink/300. (Tab bar details inferred from screenshot + Toolbar item component; get_design_context rate-limited before this node.)

## 14. Frame: Producer V4 · mobile landscape (83:9476) — NOT EXTRACTED
Figma MCP hit the plan's tool-call limit before this frame could be read (no metadata, no screenshot). Needs a follow-up pass once the limit resets.

## Screenshots (local PNGs)
- Producer V4.2 full frame 118:16143 (1400x875): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553718472-gsupxa.png
- Motion preset set 74:1191 (1400x235): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553990856-5xbfuc.png
- Motion panel 74:1192 (540x667): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553992859-26e71w.png
- Producer V4 mobile portrait 83:8238 (390x844): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554021288-5n4don.png
- Mobile landscape 83:9476: none (rate limit).
