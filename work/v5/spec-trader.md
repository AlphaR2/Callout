# Trader spec (Figma 0y5FgDAx9wrAQNGT4j7PGC)

Conventions: all coords are absolute px inside the parent (left/top). "mono-label" = Geist Mono Medium, uppercase, line-height 1.4, tracking = 0.08em (e.g. 10px→0.8px, 9px→0.72px, 11px→0.88px, 12px→0.96px). Text boxes "centered w240 at x118.5" = full-width centered text (text-align:center across card).

## 1. Trade card (component set 15:1806) — 7 variants, each 240x340
Shared shell: bg ink/900; border 1.5px solid (colour per variant); radius 14px; position:relative; children absolute (coords measured from border-box outer edge; content starts at 12.5 because of 1.5 border + 11 inset).

VenueMark sub-component (29:24xx): square, radius 6 (scaled), fill = venue colour; single letter centred, Unbounded SemiBold 13px (at 24px size), lh 1.1, tracking -0.26px, ink/950.
 - Phoenix: event/amber bg, "P".  Jupiter: brand/signal bg, "J".

### 1a. State=Sealed (15:1156)
- border brand/signal.
- header 12.5,10.5 212x18, flex space-between center:
  - left: VenueMark 16px (Phoenix, amber "P") + gap 6 + "PHOENIX" mono 11px paper, tracking .88
  - right: "PERP 1×" mono 10px ink/300 tracking .8
- foil 10.5,36.5 216x212 radius 8: linear-gradient(135.5deg, rgb(31,66,66) 14.286%, rgb(36,41,61) 53.571%, rgb(71,56,107) 85.714%)
- sheen same box on top: linear-gradient(107deg, rgba(255,255,255,0) 26.923%, rgba(255,255,255,0.07) 38.462%, rgba(255,255,255,0) 50%)
- "EXPIRES IN" centred top 120.5, mono 10px event/amber tracking .8
- "01:30" centred top 138.5, Geist Mono Bold 36px lh 1 tracking -0.72px paper
- footer 12.5,258.5 212x16 space-between: "JUPITER 07" mono 11px paper .88 | "RGM · COMMON" mono 10px ink/500 .8
- reveal button 10.5,284.5 216x40 radius 8, padding 11/18, bg linear-gradient(to right, #4FD6C7, #9EEDD9); centred row gap 8: "TEAR TO REVEAL" mono 12px ink/950 tracking .96 + arrow-right icon 16px (ink/950 stroke arrow →)

### 1b. State=Tearing (15:1173) — top half = exposed-short content, bottom half still foil with rip
- border brand/signal.
- pair row 12.5,12.5 212x40 space-between, align start:
  - left col gap 4:
    - row gap 8: "JUP/USDC" Geist SemiBold 16px lh1.3 tracking -0.16 paper + side pill: bg rgba(240,68,90,0.16) radius 4 padding 2/6, "SHORT" mono 10px market/short .8
    - row gap 6: VenueMark 14px (Jupiter, signal "J") + "JUPITER · SPOT" mono 9px ink/500 .72
  - right col align end gap 2: "EXPIRES" mono 9px ink/500 .72 ; "01:30" Geist Mono Medium 15px lh1.3 event/amber (no uppercase tracking)
- depth map 12.5,62.5 212x104 bg ink/950 radius 8 overflow hidden. Grid of cells 11x10 radius 2, 12 cols x 7 rows, col step 13 (x=18..161), row step 12 (y=10..82).
  colours: d=rgba(42,45,51,0.6) (empty), S=rgba(240,68,90,0.9), A=rgba(240,174,60,0.9), tN=rgba(79,214,200,N)
  row0: d×12 | row1: d×12
  row2: S S A S t.52 t.57 t.62 d d t.74 t.53 d
  row3: A S S A t.49 t.49 d t.72 d t.70 t.54 d
  row4: A S A A d d t.53 d d t.51 t.62 t.61
  row5: d×12 | row6: d×12
  price marker: event/amber 22x5 radius 2 at 176,50 (right of grid).
- levels 12.5,178.5 212x34 space-between, 4 cols gap 3: label mono 9px ink/500 .72 / value Geist Mono Medium 13px lh1.3 paper
  ENTRY 0.873 | TAKE 0.85 | STOP 0.89 | HOLD 60m
- risk row 12.5,224.5 gap 10: chip bg brand/signal radius 10 padding 3/7 "RISK $500" mono 10px ink/950 .8 ; then line 120x2 ink/700
- actions 10.5,284.5 216x40 gap 8, two flex:1 buttons radius 8 padding 11/18:
  - PASS: bg ink/900, 1px border ink/700, "PASS" mono 12px paper .96
  - SHORT: bg market/short, "SHORT $500" mono 12px paper .96 + arrow-down icon 16 (paper)
- OVERLAYS (the rip, see §2): "foil (remaining)" SVG at -1.5,138.9 240x199.6 covers lower card; "torn edge" SVG at -1.5,139.9 240x20.3; torn flap SVG 120x37.2 rotated -20.05deg, bounding box at 148.5,-48.65 125.5x76.1 (sticks out above top-right corner).
  - over foil: "TEAR TO REVEAL" centred top 248.5 mono 10px brand/signal .8; "01:12" centred top 268.5 Geist Mono Bold 28px lh1 tracking -0.56 paper

### 1c. State=Exposed Short (15:1299)
Identical to the Tearing top content with NO overlays (no foil/torn edge/flap/"TEAR TO REVEAL"/"01:12"):
- border 1.5px market/short.
- pair row, depth map (same 12x7 grid & colours, same price marker), levels, risk chip, actions (PASS + SHORT $500 on market/short, paper text, arrow-down icon) — all exactly as §1b.

### 1d. State=Exposed Long (15:1420)
Same as Exposed Short except:
- border 1.5px market/long.
- side pill bg rgba(61,220,132,0.16), text "LONG" market/long.
- primary button bg market/long, text "LONG $500" in ink/950 (dark text!), icon arrow-up 16 (ink/950).
- depth-map grid identical (same cells/colours, same amber price marker).

### 1e. State=Filled (15:1541)
= Exposed Long layout (border 1.5px market/long, LONG pill, LONG $500 button) with:
- ALL content groups (pair row, depth map, levels, risk, actions) at opacity 0.45.
- Stamp (full opacity) centred-ish: rotated -12deg; its rotated bounding box at left 57.33, top 127.75, 122.3x61.5 (≈ stamp centre at card x118.5, y158.5).
  stamp box: bg rgba(11,12,14,0.8); border 2px solid market/long; radius 6; padding 6px 14px; text "FILLED" Unbounded SemiBold 20px lh1.1 tracking -0.4px market/long.

### 1f. State=Passed (15:1664)
= Exposed Short content (SHORT pill, SHORT $500 on market/short) with:
- border 1.5px ink/700 (neutral; confirmed from render).
- content groups at opacity 0.35 (pair row, depth map, levels, risk, actions).
- stamp -12deg: bg rgba(11,12,14,0.8), border 2px ink/300, radius 6, padding 6/14, "PASSED" Unbounded SemiBold 20px lh1.1 tracking -0.4 ink/300. Rotated bbox ≈135x64 centred on card x≈120, y≈158.

### 1g. State=Expired (15:1787)
= Sealed layout with:
- border 1.5px ink/700.
- foil layer opacity 0.35 (sheen full); header+footer unchanged (PHOENIX paper, PERP 1× ink/300, JUPITER 07 paper, RGM · COMMON ink/500).
- "EXPIRES IN" colour ink/500 (not amber); timer "00:00" Geist Mono Bold 36 ink/500.
- reveal button same gradient but opacity 0.30.
- stamp -12deg: bg rgba(11,12,14,0.8), border 2px market/short, radius 6, padding 6/14, "EXPIRED" Unbounded SemiBold 20 lh1.1 tracking -0.4 market/short; rotated bbox 141.9x65.7 at left 47.55 top 125.67 (overlaps the timer).

Stamp rule of thumb: all stamps rotate(-12deg), centred horizontally on the card, vertical centre ≈ y158 (over the levels/depth-map seam).
Variant summary border: Sealed=signal, Tearing=signal, Short=market/short, Long=market/long, Filled=market/long, Passed=ink/700, Expired=ink/700.

## 2. Tearing card instance 68:2712 (in desktop hand) — how the rip is drawn
- Instance of State=Tearing scaled to 216x306 (factor 0.9 of 240x340; all internal px ×0.9: pair row 12.6,12.6 190.8x36; depth map 12.6,57.6 190.8x93.6; levels y162; risk y203.4 (chip 67.6x18.4, line 108x1.8); actions 10.8,257.4 194.4x36; fonts ×0.9 e.g. 16→14.4, 9→8.1, 36/28 timers→ 01:12 ≈25px).
- Layer stack (bottom→top): card bg/border → exposed content (pair row, depth map, levels, risk, actions) → "foil (remaining)" vector → "torn edge" vector → "TEAR TO REVEAL"/"01:12" text → "torn flap" vector.
- foil (remaining): vector 216x179.6 at 0,126.4 (covers everything below y≈126 → hides levels/risk/actions). Fill = same foil gradient as Sealed (teal-green rgb(31,66,66) top-left → rgb(36,41,61) → violet rgb(71,56,107) bottom-right), bottom corners follow card radius; top edge is a jagged zig-zag.
- torn edge: vector 216x18.3 at 0,127.3 — jagged saw-tooth stroke along the foil's top, colour brand/signal (teal, ~1.5px), irregular teeth (~8–14 teeth, amplitude ~10–18px, random widths). Visually the zig-zag dips down to ~y145 and peaks ~y127.
  CSS approach: foil div with clip-path: polygon(...) jagged top (e.g. points every ~16px alternating y 0/14px) + an SVG polyline on top in brand/signal 1.5px; or use an inline SVG for both.
- torn flap: vector ≈113x68.5 bbox at x135, y-5.4 (overhangs card's top-right corner and past right edge to x≈248). It's a 120x37.2 (×0.9) jagged strip rotated -20.05deg; fill is foil dark teal/green (approx rgb(31,66,66)→rgb(36,41,61)) with a brand/signal thin edge on the torn side; reads as a peeled-back strip of foil curling up off the top-right.
- Text on foil: "TEAR TO REVEAL" y225 (mono ~9px brand/signal, centred); "01:12" y243 (Geist Mono Bold ~25px paper, centred).

## 3. Consent sheet (19:2329)
### State=Default (19:2057) — 760x318
- container: bg ink/900; 1px border ink/700; radius 16; padding 16 20 20 20; flex column gap 18; width 760.
- Row 1 (full width, space-between, center):
  - left group gap 10: "CONFIRM" mono 11px ink/500 .88 | side pill bg rgba(240,68,90,0.16) radius 4 padding 3 8 3 6 gap 4: arrow-down icon 12px (market/short) + "SHORT" mono 10px market/short .8 | "JUP/USDC @ 0.873" Geist SemiBold 14px lh1.3 tracking -0.14 paper | "JUPITER · SPOT" mono 10px ink/500 .8
  - right group gap 12: [gap 6: "EXPIRES" mono 9px ink/500 .72 + "01:12" Geist Mono Medium 14px lh1.3 event/amber] + ghost button "CLOSE" (bg ink/900, 1px ink/700, radius 8, padding 11/18, mono 12px ink/300 .96)
- Row 2: risk slider 720x62 (AMBER tone variant):
  - value chip at left 9.4, top 0: bg event/amber, radius 6, padding 3/8, "$500" mono 11px ink/950 .88
  - baseline: 720x1 ink/700 at top 40
  - ticks 1px wide every 8px from x0..x720 (91 ticks); major every 40px: h12 at top 28; minor h6 at top 34. Filled ticks (x ≤ handle, i.e. x0–32) rgba(240,174,60,0.9); the rest rgba(92,96,107,0.7).
  - handle: 3x20 event/amber radius 1.5 at left 30.9 top 24
  - scale labels top 48, mono 9px ink/500 .72: "$50" @0, "$2,050" @102, "$4,050" @222, "$6,050" @342, "$8,050" @462, "$10,050" @578.5, "ALL $11,200" @653 (this one paper)
- Row 3 outcome chips gap 10:
  - bg rgba(240,68,90,0.1) radius 8 padding 6/10 gap 6: "−$500" Geist Mono Medium 18px lh1.3 market/short + "if the stop is hit" Geist Regular 13px lh1.5 ink/300
  - bg rgba(61,220,132,0.1) same box: "+$750" 18px market/long + "if it takes" 13px ink/300
  - 1px ink/700 border radius 8 padding 6/10 gap 6 (no bg): "1.5R" Geist Mono Medium 14px paper + "· 833.3 contracts" Geist Mono Medium 12px ink/500
- Row 4: "$11,222 AVAILABLE" mono 10px ink/500 .8
- Row 5 (full width, gap 10):
  - hold-to-confirm: flex:1, h56, bg rgba(240,68,90,0.14), 1px border rgba(240,68,90,0.6), radius 12, overflow hidden; progress fill = market/short, absolute left -1 top -1 h56, width 0 in Default; label centred "HOLD TO SHORT · BACK $500" mono 13px paper tracking 1.04px (0.08em).
  - "TOP UP +$500" ghost button w150 stretch height, bg ink/900, 1px ink/700, radius 8, mono 12px ink/300 .96.

### State=Holding (19:2193) — differs from Default only in the hold button:
- progress fill width 330px (of 558 button width ≈ 59%), market/short solid, h56, from left -1/top -1 (square, clipped by radius 12 parent).
- label "KEEP HOLDING · 0.6s" (same style: mono 13px paper tracking 1.04, centred). Copy is typed with a lowercase "s", but the style is uppercase, so the design renders "0.6S". To keep the lowercase s, wrap it in a span with text-transform:none.
- everything else identical (header, slider amber $500, chips, "$11,222 AVAILABLE", TOP UP +$500).
- Layout in Holding metadata: header row y17 h41; slider y76; chips y156 (513 wide); AVAILABLE y209; button row y241 h56 (hold 558 + gap 10 + TOP UP 150).

## 4. Risk slider (19:1542) — 300x46 component
- Common: baseline 300x1 ink/700 at top 40; ticks 1px every 8px x0..296 (38 ticks), major every 40px (h12 top 28), minor h6 top 34; unfilled tick colour rgba(92,96,107,0.7); handle 3x20 radius 1.5 top 24 left 34.5; no scale labels in the small component.
- Tone=Signal (19:1454): chip at left 0 top 0, bg brand/signal radius 6 padding 3/8, text "RISK $500" mono 11px ink/950 tracking .88; filled ticks (x0–32) rgba(79,214,200,0.9); handle brand/signal.
- Tone=Amber (19:1498): chip at left 13, 46x21, text "$500" (no "RISK"), bg event/amber; filled ticks rgba(240,174,60,0.9); handle event/amber. (Consent sheet uses the Amber tone scaled to 720 wide + scale labels, handle at 30.9, chip left 9.4.)

## 4b. Voice note (19:1543) — 309x50
- pill: bg ink/950, 1px ink/700, radius 24, padding 8, flex row gap 10, align center.
- play button 32x32 circle (radius 16) bg brand/signal, play-triangle icon 14px (ink/950 fill).
- waveform 170x24 overflow hidden: 42 bars 2px wide radius 1, step 4px, vertically centred (top = (24-h)/2). Bars 0–14 (x0–56) brand/signal = played; bars 15–41 ink/500.
  heights (px, in order): 11.4,20,13.4,18.7,13.9,10.8,4.4,6.8,21.7,12,6.1,17.5,13.2,19.4,5.8 | 15.3,18.1,12,7.8,9.8,7.7,16.3,20,18.3,12.3,20.1,15.5,21.2,17.7,6.5,14.6,20.2,17,17.9,17.2,18.5,20.7,16.2,18.5,12.5,6.6,6.4
- "0:25" Geist Mono Medium 11px lh1.3 ink/300.
- "TX" button: 32x32 circle, 1px ink/700 border, no fill; "TX" mono 9px ink/300 .72 (transcript toggle).

## 5. Show timeline
### Timeline segment (14:1218) — base: h22, radius 3, border-left 2px solid, padding 0 8px, flex align center; label mono 10px lh1.4 tracking .8 uppercase nowrap.
| Type | bg | border-left | label colour | default copy |
| Pre | rgba(142,124,248,0.28) | event/violet | paper | "PRE-SHOW" (instance in widget shows "PRE") |
| Round | rgba(79,214,200,0.3) | brand/signal | paper | "QUARTER-FINAL · 8→4" |
| Break | ink/800 | ink/700 | ink/500 | "BREAK" |
| Final | rgba(79,214,200,0.5) | brand/signal | paper | "FINAL · 2→1" |
| Result | rgba(240,174,60,0.85) | event/amber | ink/950 | "RESULT" |
(Default component width 220; set by layout.)

### Widget/Show timeline component (17:1408) — 1200x89
- container bg ink/950; padding 12 16; flex column gap 10; width 1200.
- header row (1168 wide, space-between, 15 tall): mono 11px lh1.4 tracking .88 uppercase:
  - "10:14 ET" market/short (live clock, red)
  - "THE DESK IS QUIET" ink/500 (centre-ish, x427)
  - "SEMI-FINAL · 4→2 · BREAK IN 25:36" brand/signal (right-aligned)
- track 1168x40 (position relative):
  - segments at top 0, h22, 4px gaps: Pre x0 w60 "PRE" | Round x64 w360 "QUARTER-FINAL · 8→4" | Break x428 w60 "BREAK" | Round x492 w360 "SEMI-FINAL · 4→2" | Break x856 w60 "BREAK" | Final x920 w164 "FINAL · 2→1" | Result x1088 w80 "RESULT"
  - ticks at top 28, 1px wide ink/700, every 24px x0..1152 (49 ticks), major every 120px (h8), minor h4. No tick text labels in this component.
  - playhead: 2x34 market/short at left 560, top -6 (extends 6px above segments to y28) — sits inside the SEMI-FINAL segment.
- Segment widths map to time: 24px tick = 5 min? (120px major = implied 25/30-min block; no labels given.)

### Widget/Show timeline instance 68:2717 (desktop, at 16,907, 1432x106.3)
- Uniformly SCALED instance: factor 1432/1200 = 1.19333. Everything ×1.1933: padding ≈14.3/19.1, header text 11→13.1px (row h18), gap ≈11.9, track 1393.8x47.7, segment h26.25 radius ≈3.6 border-left ≈2.4, label 10→11.9px, tick step 28.64 (minor h4.77, major h9.55 every 143.2), ticks top 33.4, playhead 2.39x40.6 at x668.3 top -7.16.
- Segment x/w: Pre 0/71.6, Round 76.4/429.6, Break 510.7/71.6, Round 587.1/429.6, Break 1021.5/71.6, Final 1097.9/195.7, Result 1298.3/95.5.
- Recommendation for CSS: build at 1200 base and use percentages / or `zoom`-free scale by setting widths as % of track (Pre 5.137%, Round 30.82%, Break 5.137%, Final 14.04%, Result 6.85%, gaps 0.342%), playhead left 47.95%.

## 6. Stage widgets
### Widget/Camera box 68:2715 (desktop: in Stage at 24,90; 172x110)
- bg ink/900; 1px border ink/700; radius 12; flex column centred, gap 8.
- Avatar 40x40 circle (radius 20) bg brand/volt, initials "YU" Unbounded SemiBold 13px lh1.1 tracking -0.26 ink/950.
- label "You" Geist SemiBold 12px lh1.3 tracking -0.12 paper.
- (Stage above also has "THE STAGE IS YOU · CAMERA OFF" centred text at y40 and "Brand bug" 186x60 at 1222,24 — not in scope.)

### Widget/Position banner 68:2709 (desktop: in Stage at 24,300; 640x24)
- flex column gap 6, width 640.
- row gap 8 align center: "SHORT" mono 11px brand/volt tracking .88 | "·  RISK $2,500  ·" (two spaces each side of text, white-space:pre) mono 11px brand/volt .88 | "−$208" Geist Mono Medium 12px lh1.3 market/short.
- underline: 2px full-width bar brand/volt.

## 7. FRAMES

### 7a. Trader V2.1 · mobile portrait (83:7668) — 390x844
Frame: bg ink/950 (rendered with device-style rounded corners ≈44px in the export); everything absolutely placed; 16px side gutter.
Top-level regions (x,y,w,h):
1. Status bar: "9:41" at 40,15 (Geist SemiBold 15px lh1.3 tracking -0.15 paper); three status glyphs at y18 h11: 290 w16, 312 w16, 334 w24 — plain rounded rects radius 3 rgba(243,243,238,0.9) (signal/wifi/battery placeholders).
2. Session pill 16,50 358x48: bg ink/900 radius 14 padding 8 10 8 12, flex gap 8 center.
   - left col (flex:1, gap 2): row gap 6 ["Thursday Open" Geist SemiBold 14px lh1.3 tracking -0.14 paper + LIVE badge (bg market/short radius 4 padding 3/6 gap 4: 6px paper dot + "LIVE" mono 10px paper .8)] ; "SEMI-FINAL · ROUND 2/3" mono 9px ink/500 .72.
   - right: LED timer 74.4x20.9 "25:37" — 7-segment digits (4 SVG digits 14.74x20.9, gap 2.75) in brand/signal with glow; colon = two 2.2px squares radius 1 brand/signal box-shadow 0 0 3.3px rgba(79,214,199,0.55). CSS: use a 7-seg/mono font in brand/signal + text-shadow 0 0 3.3px rgba(79,214,199,0.55) (≈ 21px tall digits).
3. Stage progress 16,108 358x4 (compact timeline): bars h4 radius 2, gap 2:
   x0 w15.9 rgba(142,124,248,0.6) (pre) | x17.9 w105.4 rgba(79,214,200,0.45) (QF, done) | x125.3 w15.9 ink/700 (break) | x143.2 w105.4 rgba(79,214,200,0.8) (SF, current) | x250.6 w15.9 ink/700 | x268.5 w69.6 rgba(79,214,200,0.3) (final) | x340.1 w15.9 rgba(240,174,60,0.8) (result).
   playhead 2x10 market/short at x193.32, top -3.
4. Caption 16,118: "SEMI-FINAL · 4→2 · BREAK IN 25:36" mono 9px ink/500 .72 (replaces desktop timeline header right text).
5. 3-stat strip 16,138 358x70: bg ink/900 radius 12 overflow hidden, 3 cells 119.3 wide, each border-left 1px ink/700, padding 14/16, gap 6: label mono 10px ink/300 .8 uppercase / value Geist Mono Medium 17px lh1.3.
   BALANCE $10,260 (paper) | P&L +$300 (market/long) | AT RISK $3,000 (paper).
6. Room rail 16,222 362x57 (overflows right edge by 4px; horizontally scrollable): 6 items w52 gap 10, column gap 4 center: avatar 40 circle (Other: bg ink/800, initials paper Unbounded SemiBold 13; You: bg brand/volt, initials ink/950 + 2px brand/signal ring) + delta Geist Mono Medium 10px lh1.3.
   AO +$136 (long) | YU +$110 (long, "you") | DN −$283 (short) | BR −$373 (short) | FS −$503 (ink/500 — eliminated/greyed) | CW +$92 (long).
7. Leader strip 16,287 358x46: bg rgba(240,174,60,0.08), 1px border rgba(240,174,60,0.5), radius 12; 4 equal cells (flex:1) padding 7 6 7 10, gap 2: label Geist Mono Medium 7px ink/500 tracking .56 uppercase / value Geist Mono Medium 14px lh1.3.
   COPYING YOU 312 (paper) | PENDING PAYOUT $294 (event/amber) | GAP 0.4 pt (market/long) | CAPACITY 62% (brand/signal).
8. Card carousel (y345–711): 3 Trade card instances; centre card is the active one, neighbours peek from the edges:
   - centre: 65.8,345 258.35x366 (scale 1.0765 of 240x340) — State=Exposed Short (JUP/USDC SHORT, depth map, levels, RISK $500, PASS / SHORT $500).
   - left peek: -180.7,364.6 232.5x329.4 (scale 0.969) — Sealed card (PHOENIX, visible right strip shows "ERP 1×", foil, "COMMON", reveal button), cut off by frame edge.
   - right peek: 338.2,364.6 232.5x329.4 — Sealed card (PHOENIX header, "JUPITE…").
   - side cards are vertically centred on the centre card (19.6px lower top, same centre line). Implement as horizontal scroll-snap row, centre card scale 1, neighbours scale 0.9 of it.
9. Pager dots 175,717 40x6: dot 6x6 ink/500 · active pill 16x6 brand/signal (x12) · dot 6x6 (x34); gap 6. (SVG asset; dots are circles/pill, active teal.)
10. Tape 0,733 390x28 (clips Strip/Activity 1344x28 = desktop strip ×0.7): bg rgba(11,12,14,0.92), top border 0.7px ink/700. Label block bg ink/800 padding 0 14, gap 5.6: 5.6px market/short dot + "LIVE TAPE" mono 8.4px paper tracking .672. Ticker (padding-left 11.2, item gap 14, item padding 0 5.6, inner gap 4.2, Geist Mono Medium 8.4px lh1.3):
    "Chen" ink/300 "↓ SHORTED" market/short "jupiter-07" ink/300 "$500 × 1" ink/500 | "Ada" "↑ LONGED"(market/long) "jupiter-07" "$500 × 1" | "Gus" "× PASSED"(market/short) "jupiter-07" | "Eli" ↑ LONGED | "Ben" × PASSED | "Dara" ↓ SHORTED | "Kemi" ↑ LONGED | "Chen" × PASSED.
11. Tab bar 0,761 390x83: bg ink/900, top border 1px ink/700, padding 4 8 0, flex space-between; 5 toolbar items 72x58 (padding 10 12 8, gap 6, radius 8, icon 20px + label Geist SemiBold 11px lh1.3 tracking -0.11):
    You (user icon, ink/300) | Tape ACTIVE (bg rgba(79,214,200,0.14), icon+label brand/signal, 6px brand/signal notification dot at 56,6) | Chart (line-chart icon) | Board (bar-chart icon) | More (sliders/settings icon). Inactive icons ink/300 outline.
12. Home indicator 128,834 134x5 radius 3 rgba(243,243,238,0.8).

Portrait vs desktop:
- No HUD bar / camera box / position banner / stage feed / "THE STAGE IS YOU" / brand bug / trade ticket panel / dock / session header card / leader desk / standings list.
- HUD+session header collapse into the Session pill (title, LIVE, round, LED countdown) + 3-stat strip (Balance/P&L/At risk).
- Show timeline → 4px Stage progress bar + one-line caption (no segment labels, no ticks).
- Standings "The room" → horizontal Room rail of avatars with P&L deltas.
- Leader desk → compact 4-cell amber Leader strip.
- Hand of 3 cards side-by-side → one-up carousel with peeking neighbours + pager dots; card acts as the trade ticket (actions on card).
- Strip/Activity → Tape above tab bar (scaled 0.7); Dock → bottom Tab bar (5 items: You/Tape/Chart/Board/More).

### 7b. Trader V2.1 · mobile landscape (83:7955) — 844x390
Frame bg ink/950 (device rounded corners in export). Safe-area: content starts x44 (left notch inset), right edge ~797.
Top-level regions:
1. Side rail 44,0 59x260.4: column gap 2, padding-top 12; 5 toolbar items 59.04x48.08 (desktop item ×0.82: padding 8.2 9.84 6.56, gap 4.92, icon 16.4, label Geist SemiBold 9.02px); order You / Tape (ACTIVE: bg rgba(79,214,200,0.14), signal, 4.92px dot at 45.92,4.92) / Chart / Board / More.
2. Session pill 112,12 446x48 — same as portrait but subline "P&L +$300 · AT RISK $3,000" (mono 9px ink/500 .72) instead of the round; LED timer "25:37" at right (x361.6).
3. Stage progress 112,68 446x4: same 7 bars scaled: x0 w20.3 violet .6 | x22.3 w131.8 signal .45 | x156.1 w20.3 ink/700 | x178.4 w131.8 signal .8 | x312.2 w20.3 ink/700 | x334.5 w87.2 signal .3 | x423.7 w20.3 amber .8; playhead 2x10 market/short at x240.84 top -3. (No caption line in landscape.)
4. Hand 112,82 446x204.9: 3 trade cards 144.65x204.92 (scale 0.6027), gap 6.03: [Sealed PHOENIX 01:30] [Tearing JUP/USDC 01:12 — torn foil, flap over top-right] [Sealed PHOENIX 01:30].
5. Leader strip 112,291 446x46: same as portrait, 4 cells 111 wide.
6. Tape 112,343 446x26: Strip/Activity clipped (1248x26 = desktop ×0.65). LIVE TAPE block + ticker as portrait.
7. Trade ticket 571,12 226x325.5 (desktop 340x490 ×0.6647) — right panel: border market/short, radius ≈9, bg ink/900: header (JUP/USDC, ↓SHORT pill, J venue, "JUPITER · SPOT", "55 CONV" amber-outlined box, EXPIRES 01:30, close ×), depth map with expand icon + two reference lines, levels ENTRY 0.873 / TAKE 0.85 (long) / STOP 0.89 (short) / HOLD 60m, voice note (0:25, TX), risk slider Signal "RISK $500", PASS + SHORT $500 buttons.
8. Home indicator 355,380 134x5 rgba(243,243,238,0.8) radius 3.
(No status bar, no room rail, no 3-stat strip — P&L/At-risk moved into the session pill subline.)

Landscape vs desktop:
- Dock → left vertical Side rail; HUD bar + session header → Session pill; Show timeline → 4px Stage progress (no header/labels).
- Stage keeps the 3-card hand + trade ticket to its right (same composition as desktop's stage, minus program feed/camera box/position banner/brand bug), all scaled ~0.6–0.66.
- Right column (leader desk, standings) removed; leader desk → amber Leader strip under the hand; Strip/Activity → Tape at bottom of centre column.

## Screenshots (local PNGs)
- Trade card component set 15:1806: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553777978-kezl9y.png
- Tearing instance 68:2712: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553795270-htel5s.png
- Trader V2.1 portrait 83:7668 (390x844): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553913420-lf6p1w.png
- Trader V2.1 landscape 83:7955 (844x390): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553915139-ovicuv.png
