# V5 build spec notes (from Figma get_design_context) — file 0y5FgDAx9wrAQNGT4j7PGC
Figma assets cannot be downloaded (figma.com blocked in shell, WebFetch robots). Use handbook mark SVG (#ed-mark symbol) + handbook IC icon paths (20x20, stroke 1.6). Rebuild small shapes (ellipse, arcs, LED segments, tick) in SVG/CSS.

## Trader V2.1 desktop 68:2703 (1920x1200)
- HUD bar 68:2704 at 0,0 1292x71: ink950 bg, border-b ink700. Left cell: avatar 24 volt r12 "YU" Unbounded SemiBold 9 ink950; below "YOU #5" GeistMono Medium 9 paper tracking .72 upper; px28. Then 6 StatCells w200, border-l ink700, px16 py14 gap6: label 10px ink300 tracking .8 upper (GeistMono Medium); value 17px paper (profit → market/long) GeistMono Medium lh1.3. Cells: BALANCE, OPEN "1 · $0", P&L, FILLS "2 · 7.1 CT", AT RISK, RETURN / RISK.
- Stage 68:2705 at 16,83 1432x760: program feed fills; caption "THE STAGE IS YOU · CAMERA OFF" y40 centred; Brand bug 1222,24 186x60; Position banner 24,300 640x24; Hand (3 trade cards 216x306, gap 18) at 110,400; Trade ticket 1064,250 340x490; Camera box 24,90 172x110.
- Strip/Activity 0,855 1448x40; Show timeline 16,907 1432x106; Dock 406.5,1108 635x76 (8 toolbar items 72x58, gap 4, divider after 6th).
- Session header 1464,16 420x181: ink900 r14 p16 gap14. Title Geist SemiBold 15 paper -.15 + chevron14 + LIVE badge (market/short bg, r4, px6 py3, dot6, label GeistMono 10 paper .8 upper). Sub: GeistMono 9 ink500 .72 upper "BALANCED AUCTION · STRENGTH 1%". Field: "5" GeistMono Bold 22 paper -.44 + "/5  in the field" 10 ink500. Right: LED timer (digits 26.8x38, gap5, colon 8w with 4x4 signal squares glow 0 0 6 rgba(79,214,199,.55)) + "Round 2/3" 10 ink300. Air row: ink950 border ink700 r10 pl8 pr14 py8 gap10: pause btn ink800 r8 p8 icon20; Go live button ink800 r8 px18 py11 flex1 icon record + "Go live" Geist SemiBold 14 paper; "›››" GeistMono 16 market/short.
- Right column 1464,211 420 wide: Leader desk 420x379; "The room · by EarnDuel Score" label; 5 Standings rows V2 420x60, gap 10.
- Standings row V2: ink900 r10; header px12 py10 gap10: rank "01" GeistMono 13 ink300; avatar 40 ink800 r20 initials Unbounded SemiBold 13 paper; name Geist SemiBold 13 paper + verified tick 16; sub "11–3 · 312 COPYING" GeistMono 9 ink500 .72 upper; EarnDuel Score ring 28 (track ellipse + arc) number GeistMono 11 paper centred; maxDD "−6.2%" GeistMono 11 market/short over "MAX DD" 7px ink500; P&L pill ink950 r4 px6 py2 GeistMono 12 market/long; arrowRight 14.

## Trade ticket (exposed card, Short) 19:1594 / instance 68:2714 — 340x490
- ink900, border 1px rgba(240,68,90,.5) (long: market/long .5), r16, p18, gap16, column.
- Header: pair "JUP/USDC" Geist SemiBold 18 paper -.18; row gap6: side chip bg rgba(240,68,90,.16) r4 pl6 pr8 py3 gap4 [arrowDown 12] "SHORT" GeistMono 10 short .8 upper; venue mark 14 (signal r6 square w/ letter Unbounded SemiBold); "JUPITER · SPOT" GeistMono 9 ink500 .72.
  Right gap10: CONV box amber bg .12 border .4 r8 px8 py5: "55" GeistMono 14, "CONV" 8 .64; EXPIRES label 9 ink500 / "01:30" GeistMono 17 amber (right aligned); close: border ink700 r14 p4 icon14.
- Depth map: ink950 h150 r10 (our studio mini chart/heatmap: cells 11x11 gap2 r2; empty rgba(42,45,51,.55); amber .9; short .9; signal .5–.7; price bar amber 34x6 r3; lines short/ink500 1.5px); expand icon 16 at top-right.
- Levels row: 4 cols ENTRY/TAKE/STOP/HOLD label 9 ink500 .72 upper, value GeistMono 15 (entry paper, take long, stop short, hold paper).
- Voice note: ink950 border ink700 r24 p8 gap10: play circle 32 signal (icon 14 ink950); waveform 174x24 bars 2px gap2 r1 (played signal, rest ink500); "0:25" GeistMono 11 ink300; TX circle 32 border ink700 GeistMono 9 ink300.
- Risk slider 304x46: value chip signal r6 px8 py3 "RISK $500" GeistMono 11 ink950 .88 upper; baseline ink700 1px at y40; ticks every 8px (major every 40: h12, minor h6), filled part signal .9, rest ink500 .7; handle signal 3x20 r1.5.
- Buttons row gap10: PASS ink900 border ink700 r8 px18 py11 GeistMono 12 paper .96 upper flex1; SHORT $500 market/short bg r8 + arrowDown16 (long: market/long bg? text ink950?) flex1.

## Trade card (sealed) 68:2711 — 216(+)x306, ink900 border 1.5 signal r14
- header (x12 y10, 212 wide h18): venue mark 16 (amber 'P' Phoenix) + "PHOENIX" GeistMono 11 paper .88; right "PERP 1×" 10 ink300 .8.
- foil 216x212 r8 at y36: linear-gradient(135.5deg, rgb(31,66,66) 14%, rgb(36,41,61) 54%, rgb(71,56,107) 86%) + sheen linear-gradient(107deg, transparent 27%, rgba(255,255,255,.07) 38%, transparent 50%).
- "EXPIRES IN" GeistMono 10 amber .8 centred y120; "01:30" GeistMono Bold 36 paper -.72 y138.
- footer y258: "JUPITER 07" GeistMono 11 paper .88 / "RGM · COMMON" 10 ink500.
- reveal button y284 216x40 r8 gradient to-right #4fd6c7→#9eedd9, "TEAR TO REVEAL" GeistMono 12 ink950 .96 + arrowRight 16.

## Leader desk · contestant 67:1673 — 420 wide
- ink900 border rgba(240,174,60,.5) r16 p16 gap12.
- "Your copiers" Geist SemiBold 16 paper; tier chip amber bg .16 r4 px6 py2 GeistMono 9 amber "CONTENDER TIER".
- 3 stat boxes ink950 r8 px10 py8: label 8 ink500 .64; value GeistMono 16 (COPYING YOU paper; THEIR P&L long; GAP long "0.4 pt").
- Pending payout box amber bg .10 r10 px12 py10: "PENDING PAYOUT" 9 amber; "$294" GeistMono Bold 28 paper -.56; note Geist 11 ink300 "10% of your copiers’ realized profit · pays in 30 days · reverses if their result does".
- Capacity meter: labels 9 ink500 / "62% USED" signal; bar ink700 h6 r3, fill signal; note Geist 11 ink500 "Capped at 1.5% of this market’s liquidity so copiers can never move the price."
- "LADDER" 9 ink500; 3 segments h6 r3 (done amber, todo ink700) labels 9 (done paper, todo ink500) Cadet/Contender/Champion; note Geist 11 ink500 "You’re paid on what your copiers keep, not on your own account."

## Dock 68:2718 — 635x76: ink950 border ink700 r14 px12 py8 gap4
- Toolbar item w72 r8 pt10 pb8 px12 gap6 col: icon 20 (ink300 stroke), label Geist SemiBold 11 ink300 -.11. Active: bg rgba(79,214,200,.14), label signal, dot 6 at (56,6) signal. Divider ink700 1x36 after 6th.
- Items Trader: You(user) Tape(tape) Chart(chart) Table(eye) Ledger(ledger) Agents(layers) | Board(board) Contest(video).

## Brand bug 23:1397 (Live): bg rgba(11,12,14,.6) r40 pl10 pr16 py10 gap12: mark 40 + "EARNDUEL" Unbounded SemiBold 16 paper -.32 over [dot8 short] "LIVE" GeistMono 10 short .8.

## Strip/Activity 30:3591 h40: bg rgba(11,12,14,.92) border-t ink700. Left block ink800 px20 gap8: dot8 short + "LIVE TAPE" GeistMono 12 paper .96. Items gap20 pl16 GeistMono 12 lh1.3: trader ink300, action (↓ SHORTED short / ↑ LONGED long / × PASSED short), symbol ink300, size "$500 × 1" ink500; item px8 gap6.

## Standings row V2 · You: bg rgba(215,240,74,.08) border rgba(215,240,74,.5); avatar volt bg ink950 text.
