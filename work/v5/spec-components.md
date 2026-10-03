# Component specs — Figma 0y5FgDAx9wrAQNGT4j7PGC
Tokens by name (brand/volt, ink/950 …). Type shorthand: `Family Weight size/line-height, tracking`. "mono-label" = Geist Mono 500, uppercase.
All boxes are inline-flex, align-items:center unless stated. Icons are 20px box, 1.6 stroke, currentColor unless stated.

## Button (12:1374) — prop `kind`
Base: inline-flex; align center; padding 11px 18px; radius 8px; gap 8px (text + icon).
Label: Geist Mono 500 12px / 1.4, tracking 0.96px (0.08em), uppercase, nowrap.
| kind | fill | border | label colour | copy | trailing icon |
|---|---|---|---|---|---|
| Long | market/long | — | ink/950 | LONG $500 | arrowUp 16px (ink/950) |
| Short | market/short | — | paper | SHORT $500 | arrowDown 16px (paper) |
| Pass | ink/900 | 1px ink/700 | paper | PASS | none |
| Primary | brand/volt | — | ink/950 | GO LIVE | none |
| Reveal | linear-gradient(to right, #4FD6C7 → #9EEDD9) (signal → pale mint) | — | ink/950 | TEAR TO REVEAL | arrowRight 16px |
| Ghost | ink/900 | 1px ink/700 | ink/300 | SETTINGS | none |
| Live | ink/800 | — | paper | "Go live" (sentence case) | LEADING icon `record` 20px (red dot-in-ring, market/short) |
Live label differs: Geist 600 14px / 1.3, tracking -0.14px (-0.01em), not uppercase.
Heights: 39px (no border), 41px (bordered), 42px (Live, 20px icon).

## Badge (12:1335) — prop `type`
Base: padding 3px 6px; radius 4px; label Geist Mono 500 10px / 1.4, tracking 0.8px (0.08em), uppercase. Height ≈ 20px.
| type | fill | border | text |
|---|---|---|---|
| Done | ink/800 | — | paper "DONE" |
| Live | market/short | — | paper "LIVE"; leading 6px circle dot (paper), gap 4px |
| Lead | brand/signal | — | ink/950 "LEAD" |
| Host | ink/950 | — | paper "HOST" |
| Out | ink/800 | — | ink/500 "OUT" |
| Voice | rgba(142,124,248,.18) (event/violet 18%) | — | event/violet "VOICE" |
| Rare | ink/950 | 1px event/amber | event/amber "RARE" |
| You | brand/volt | — | ink/950 "YOU" |

## P&L pill (12:1346) — prop `tone`
Box: ink/950 fill; padding 2px 6px; radius 4px. Text Geist Mono 500 12px / 1.3, no tracking, tabular.
Profit: market/long "+$1,531" · Loss: market/short "−$283" (U+2212 minus) · Neutral: ink/300 "$0".

## Stat cell (14:1137) — props `tone`, `label`, `value`
Box: width 200px; flex column; gap 6px; padding 14px 16px; border-left 1px ink/700; no fill.
Label: Geist Mono 500 10px / 1.4, tracking 0.8px, uppercase, ink/300. Default "BALANCE".
Value: Geist Mono 500 17px / 1.3, no tracking, nowrap. Default "$10,260".
Value colour by tone: Default paper · Profit market/long · Loss market/short · Signal brand/signal.

## Avatar (14:1154) — props `size` (Sm/Md/Lg), `tone` (You/Other), `initials` (default "YU")
Circle, flex centre. Initials Unbounded 600, line-height 1.1, tracking -0.02em.
| size | box | radius | font-size / tracking |
|---|---|---|---|
| Sm | 24px | 12px (50%) | 9px / -0.18px |
| Md | 40px | 20px | 13px / -0.26px |
| Lg | 64px | 32px | 20px / -0.4px |
You: fill brand/volt, text ink/950. Other: fill ink/800, text paper.

## Toolbar item (14:1183) — props `state`, `dot` (bool, default true), `icon`, `label` (default "Tape")
Box: width 72px; flex column; align center; gap 6px; padding 10px 12px 8px; radius 8px; position relative.
Icon 20px (default Icon/tape), stroke = state colour. Label Geist 600 11px / 1.3, tracking -0.11px (-0.01em).
Dot: 6px circle, absolute left 56px top 6px (i.e. top-right corner, right 10px).
| state | fill | icon+label colour | dot colour |
|---|---|---|---|
| Default | transparent | ink/300 | brand/signal |
| Active | rgba(79,214,200,.14) signal 14% | brand/signal | brand/signal |
| Accent | rgba(142,124,248,.14) violet 14% | event/violet | event/violet |
| On | rgba(61,220,132,.14) long 14% | market/long | market/long |
Dot colours verified on screenshot (/root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553785387-cswcti.png). Board bg is ink/900.

## Ticker item (14:1203) — props `action` (Passed/Longed/Shorted), `trader` ("Ada"), `symbol` ("jupiter-07")
Row: gap 6px; padding 0 8px. Four spans, all Geist Mono 500 12px / 1.3, nowrap, not uppercase-transformed (action copy is literally caps).
1 trader: ink/300 · 2 action: Longed market/long "↑ LONGED", Shorted market/short "↓ SHORTED", Passed market/short "× PASSED" · 3 symbol ink/300 · 4 size ink/500 "$500 × 1" (empty for Passed).

## Timeline segment (14:1218) — prop `type` (Pre/Round/Break/Final/Result)
Box: height 22px; width 220px (flexible — width = duration in the schedule bar); padding 0 8px; radius 3px; border-left 2px solid; align center.
Label mono-label 10px / 1.4, tracking 0.8px.
| type | fill | left border | text |
|---|---|---|---|
| Pre | rgba(142,124,248,.28) | event/violet | paper "PRE-SHOW" |
| Round | rgba(79,214,200,.30) | brand/signal | paper "QUARTER-FINAL · 8→4" |
| Break | ink/800 | ink/700 | ink/500 "BREAK" |
| Final | rgba(79,214,200,.50) | brand/signal | paper "FINAL · 2→1" |
| Result | rgba(240,174,60,.85) | event/amber | ink/950 "RESULT" |

## Seat tile (14:1280) — prop `state` (Default/You/Lead/Out/Host/Voice)
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553792320-g239vj.png
Box: 180×150; radius 12px; overflow hidden; position relative; fill linear-gradient(180deg, <top> → ink/900).
| state | gradient top | border | top-left badge | top-right P&L pill | centre | name (bottom-left) |
|---|---|---|---|---|---|---|
| Default | #29264D (violet-tinted) | — | none | Loss "−$283" | "DN" event/violet | "Dara" paper |
| You | #404712 (volt-tinted) | 2px brand/signal (inside; content offsets shift 2px → positions 8px) | You | Profit "+$1,531" | "YOU" brand/volt | "You" paper |
| Lead | #473614 (amber-tinted) | — | Lead | Profit | "AO" event/amber | "Ada" paper |
| Out | #212126 | — | Out | Loss | "FS" ink/500 | "Fatima" ink/500 |
| Host | #2B2B30 | — | Host | none | Icon/screen 40px, ink/300 (monitor outline on stand) | "Stage" paper |
| Voice | #302654 | — | Voice | none | Icon/voice 40px, event/violet (5 vertical rounded bars, waveform, tallest centre) | "Caller" paper |
Positions: badge top 10 left 10; pill top 10 right 10; centre initials: Unbounded 600 30px / 1.1, tracking -0.6px (-0.02em), centred, top 58.5px (vertically ~centre); centre icon 40px at left 70 top 55; name Geist 600 12px / 1.3, tracking -0.12px, left 12 top 124; Icon/mic 14px bottom 11 right 12 (ink/300, faint).
Badge and pill = Badge / P&L pill components above.

## LED digit (21:2444) — prop `digit` 0–9
Screenshots: board /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553826828-ijfp7k.png; 10× zoom of "8": /Users/nzubechukwuezudo/Downloads/earnduel/work/v5/led8_zoom.png
Digit box: 26.8 × 38px, position relative; 7 absolutely positioned segments (all 7 always drawn; off ones dim). Italic lean ≈ 4–6° (top segments sit further right).
Segment boxes (left, top, w, h) in px:
- a (top)    6.6, 0,  16 × 4
- b (top-R)  20.2, 3, 5.1 × 15
- c (bot-R)  18.5, 20, 5.1 × 15
- d (bottom) 3.2, 34, 16 × 4
- e (bot-L)  0.5, 20, 5.1 × 15
- f (top-L)  2.2, 3,  5.1 × 15
- g (middle) 4.9, 17, 16 × 4
Shape: thickness 4px. Horizontal segs = 16×4 rounded rect, radius ~2px (pill ends, no pointed bevel). Vertical segs = 4×15 rounded bar (radius ~2px) sheared into a parallelogram inside a 5.1px-wide box: CSS `width:4px;height:15px;border-radius:2px;transform:skewX(-4deg)` (top edge ~1.1px right of bottom). Gaps ~1px between segment ends (visible dark joints at corners).
On: fill brand/signal (#4FD6C8, measured 79,214,200) + glow `box-shadow: 0 0 6px rgba(79,214,199,.55)` (same as colon; exported vectors pad 6px each side = 6px blur).
Off: measured #191B1E on ink/900 → use ink/800 (or ink/700 @ 30% opacity), no glow.
Segment map: 0=abcdef 1=bc 2=abdeg 3=abcdg 4=bcfg 5=acdfg 6=acdefg 7=abc 8=all 9=abcdfg (6 includes a; 9 includes d, 7 has no f — confirmed on screenshot).

## LED colon (21:2445)
Box 8 × 38px. Two 4×4 squares, radius 1px, fill brand/signal, shadow 0 0 6px rgba(79,214,199,.55). Upper dot left 3.35 top 11; lower dot left 2.7 top 24 (follows italic lean).

## LED timer (21:2448)
Row 135.2 × 38px: [min tens][min ones] colon [sec tens][sec ones]. Pitch: digits 26.8 wide, gap 5px everywhere (x: 0, 31.8, colon 63.6, 76.6, 108.4). Sample "25:37". Sits on ink/900/ink/950 background.

## Venue mark (29:2476) — prop `venue`
Box 24×24 (used at 18×18 inside Venue tag — scale letter proportionally, ~10px). Rounded square radius 6px (NOT circle).
Letter: Unbounded 600 13px / 1.1, tracking -0.26px, centred.
| venue | fill | letter | letter colour |
|---|---|---|---|
| Jupiter | brand/signal | J | ink/950 |
| Phoenix | event/amber | P | ink/950 |
| Che | event/violet | C | ink/950 |
| Generic | ink/700 | · (middle dot) | paper |

## Venue tag (29:2495) — prop `venue` (Jupiter/Phoenix/Che only; no Generic variant in file — use Generic mark + name if needed)
Row gap 8px: [Venue mark 18px][NAME][· KIND].
NAME: Geist Mono 500 11px / 1.4, tracking 0.88px, uppercase, paper. KIND: Geist Mono 500 10px / 1.4, tracking 0.8px, uppercase, ink/500.
Copy: JUPITER · SPOT / PHOENIX · PERP / CHE · FUTURE.

## Copy status chip (61:3240) — prop `state`
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553902588-z80syf.png
Pill: padding 6px 12px 6px 8px; gap 8px; radius 20px; 1px border. Height 38px.
Content: [Avatar Sm/Other "CW"][label][P&L amount][icon 12px].
Label: Geist Mono 500 10px / 1.4, tracking 0.8px, uppercase. Amount: Geist Mono 500 12px / 1.3, market/long.
| state | fill | border | label colour + copy | amount | icon (12px, label colour) |
|---|---|---|---|---|---|
| Copying | rgba(61,220,132,.12) | rgba(61,220,132,.6) | market/long "COPYING CHEN" | +$18 | pause (two vertical bars) |
| Paused | rgba(240,174,60,.12) | rgba(240,174,60,.6) | event/amber "PAUSED · CHEN" | +$42 | play (solid right-pointing triangle) |
| Following | rgba(79,214,200,.12) | rgba(79,214,200,.6) | brand/signal "FOLLOWING CHEN" | — | eye |

## Copy wave toast (61:3241)
Box: fill rgba(18,19,22,.96) (ink/900 @96%); border 1.5px rgba(240,68,90,.6) (market/short 60%); radius 14px; padding 12px 18px 12px 12px; gap 12px; align center.
1. Avatar stack: 4× Avatar Sm/Other (24px, ink/800) each with 2px ink/900 border (ring), overlap margin-right -10px; initials AB, KO, TM, "+".
2. Text column gap 2px: eyebrow "COPY WAVE" Geist Mono 500 9px / 1.4, tracking 0.72px, uppercase, market/short; line "312 viewers copied Chen’s short" Geist 600 14px / 1.3, tracking -0.14px, paper.
3. Button kind=Short with copy "COPY" + arrowDown 16px.

## Verified tick (66:1121)
16×16. Solid circle brand/signal (full 16px) with a checkmark knocked out in ink/950 (stroke ≈1.6–2px, round caps, check spans ~x4→7→11, y8→10.5→5.5). Description: "Verified: record produced under EarnDuel contest rules with real money."
CSS/SVG: <circle r=8 fill=signal> + <path d="M4.5 8.2 L7 10.6 L11.5 5.6" stroke=ink/950 stroke-width=1.8 fill=none linecap/linejoin round>.
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553900315-cx8kg4.png

## EarnDuel Score (66:1133) — prop `size` (Sm 28px / Lg 64px), value (sample 82)
Description: risk-adjusted return per unit of drawdown (Calmar-style), 0–100; default rank everywhere.
Ring (measured from renders): track full circle ink/700; arc brand/volt; ring sits on the outer edge (outer radius = box/2).
- Lg 64: stroke 5px (outer r 32, inner r 27 → SVG circle r=29.5, stroke-width 5).
- Sm 28: stroke 3px (SVG circle r=12.5, stroke-width 3).
Arc starts at 12 o'clock, runs CLOCKWISE; sweep = value/100 × 360° (82 → 295°, ends ~10 o'clock). Butt caps (hard ends). SVG: rotate(-90deg), stroke-dasharray = C*v/100, C.
Number: Geist Mono 500, paper, centred, line-height 1.3. Lg 22px (top 12.5px); Sm 11px (top 7px).
Lg only: "SCORE" Geist Mono 500 7px / 1.4, tracking 0.56px, uppercase, ink/500, centred, top 40px.
Screenshots: Lg /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553898251-xcyv80.png ; Sm …/mcp-Figma-blob-1790553917202-zjwkfy.png

## Proof strip (66:1135)
Box: width 396px; fill ink/950; radius 10px; overflow hidden; row of 5 equal cells (flex:1).
Cell: flex column; gap 3px; padding 8px 6px 8px 10px; border-right 1px ink/700 (last none).
Label Geist Mono 500 8px / 1.4, tracking 0.64px, uppercase, ink/500. Value Geist Mono 500 13px / 1.3.
Cells: RETURN "+18.4%" market/long · MAX DD "−6.2%" market/short · RECORD "11–3" paper · RISK "2 / 5" paper · GAP "0.4 pt" market/long.
Rule (description): drawdown always sits next to return. GAP = trader return − median copier return (target <1 pt/month).

## Copy capacity meter (66:1151)
Column width 396px, gap 6px.
Header row space-between: "COPY CAPACITY ON THIS CARD" ink/500 and "62% USED" brand/signal; both Geist Mono 500 9px / 1.4, tracking 0.72px, uppercase.
Bar: height 6px; radius 3px; track ink/700; fill brand/signal, width = % (62% → 245.5px), square right end (clipped by track radius only on left).
Footnote: Geist 400 11px / 1.5, ink/500: "Capped at 1.5% of this market’s liquidity so copiers can never move the price."

## Copy sheet V2 (66:1430) — prop `mode` (This trade / Basket)
Screenshot (both modes): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553953745-wyau8g.png
Shell (both): width 420px; fill ink/900; border 1px ink/700; radius 18px; padding 18px; flex column gap 14px. Inner content width 384px.
Shared sub-blocks:
- "Same order" callout: fill rgba(79,214,200,.10); border 1px rgba(79,214,200,.5); radius 10px; padding 10px 12px; gap 10px. Icon disc: brand/signal circle 30px (padding 7px, radius 16px) with Icon/layers 16px in ink/950 (stacked rhombi). Title Geist 600 14px / 1.3, -0.14px, paper "Same order. Same price."; body Geist 400 12px / 1.5, ink/300, width 300px.
- Hold-to-confirm bar: 384×52; radius 12px; 1px border; text centred Geist Mono 500 12px / 1.4, tracking 0.96px, uppercase, paper. Contains a progress fill rect (full height, starts at width 0, solid colour) that grows on press-and-hold.

### mode = This trade (h≈643)
1. Header row gap 10px: Avatar Md/Other "CW" (40px) · column gap 3px [row gap 5px: "Copy Chen" Geist 600 16px / 1.3, -0.16px, paper + Verified tick 16px] ["#1 BY SCORE · 312 COPYING" Geist Mono 500 9px / 1.4, 0.72px, uppercase, ink/500] · EarnDuel Score Sm (82) right.
2. Proof strip, full width.
3. Trade row: fill ink/950; border 1px rgba(240,68,90,.4); radius 10px; padding 10px 12px; gap 8px. Direction tag: fill rgba(240,68,90,.16), radius 4px, padding 2px 6px, "↓ SHORT" Geist Mono 500 9px, 0.72px, uppercase, market/short. Text column gap 2px: "JUP/USDC · next fill" Geist 600 13px / 1.3, -0.13px, paper; "stop 0.89 · take 0.85 · Chen risks $500" Geist Mono 500 10px / 1.3, ink/500.
4. Same-order callout (body: "Your money joins Chen’s order as one pooled fill, and exits with his. He can’t fill before you.").
5. Promo strip: fill rgba(215,240,74,.12); radius 8px; padding 6px 10px; gap 8px; "FIRST COPY" Geist Mono 500 9px, 0.72px, uppercase, brand/volt + "$10 of this is on us" Geist 400 13px / 1.5, paper.
6. Risk slider 384×58.9 (absolute): value bubble fill event/amber, radius 6px, padding 3.84px 10.24px, "$50" Geist Mono 500 14px, tracking 0.08em, ink/950, at left 16.6 top 0 (centred over handle). Baseline 1.28px ink/700 at top 51.2. Ticks every 10.24px, 1.28px wide, bottom-aligned on baseline: major every 5th (15.4px tall), minor 7.7px. Ticks left of handle rgba(240,174,60,.9) (amber), right of handle rgba(92,96,107,.7) (ink/500 @70%). Handle: 3.84×25.6, radius 1.5px, event/amber, at left 44.2 top 30.7.
7. Outcome pair (gap 8px, flex:1 each): radius 8px, padding 8px 10px, gap 2px. Left fill rgba(240,68,90,.10): "−$50" Geist Mono 500 16px / 1.3 market/short + "IF THE STOP IS HIT" Geist Mono 500 9px, 0.72px, uppercase, ink/500. Right fill rgba(61,220,132,.10): "+$75" market/long + "IF IT TAKES".
8. Copy capacity meter.
9. Hold bar: fill rgba(240,68,90,.16), border rgba(240,68,90,.7), progress fill market/short; "HOLD TO COPY SHORT · $50".
10. Footnote Geist 400 11px / 1.5 ink/500: "Min $10. Not financial advice. Past rounds don’t predict future results."

### mode = Basket (h 607)
1. Title "Copy a basket" Geist 600 18px / 1.3, -0.18px, paper.
2. Intro Geist 400 13px / 1.5, ink/300: "Spread your copy across the top of the room by score. One trader’s bad card won’t sink you."
3. 3 trader rows (gap 14px from stack): fill ink/950; radius 10px; padding 8px 10px; gap 10px; [Avatar Sm/Other][name Geist 600 13px -0.13px paper / "MAX DD −6.2%" Geist Mono 500 8px, 0.64px, uppercase, ink/500, gap 1px; flex 1][Score Sm][alloc % Geist Mono 500 14px / 1.3 paper].
   Rows: CW Chen −6.2% 82 40% · AO Ada −4.1% 78 35% · EB Eli −3.0% 71 25%.
4. Note Geist 400 11px ink/500: "Per-trader cap 40%. Rebalanced by score at each round."
5. Two stat boxes (gap 8px, flex 1): fill ink/950, radius 10px, padding 10px 12px, gap 3px. Label Geist Mono 500 9px 0.72px uppercase ink/500; value Geist Mono 700 22px / 1, tracking -0.44px (-0.02em). "PER CARD" $60 paper · "ROUND LOSS CAP" $150 event/amber.
6. Toggle row gap 10px: text Geist 400 13px / 1.5 paper "Copy new trades only (recommended if you join mid-round)" + switch 36×20 ON: track brand/signal pill, knob paper ~16px circle at right.
7. Same-order callout (body: "Each trade pools with that trader’s own order: same price in, same price out.").
8. Hold bar: fill rgba(215,240,74,.16), border rgba(215,240,74,.7), progress fill brand/volt; "HOLD TO START BASKET · CAP $150".

## Signal (67:1313) — prop `type` (Trade/Closed/Drawdown/Card)
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553988409-ffu3ic.png
Card: width 420px (h 117); fill ink/900; border 1px <tone @50%>; radius 14px; padding 12px 14px; flex column gap 10px. (Render shows the stroke slightly brighter at top — solid 50% is the spec value.)
Row 1 gap 10px: Avatar Md/Other 40px · column gap 3px: title Geist 600 14px / 1.3, -0.14px, paper; meta Geist Mono 500 9px / 1.4, 0.72px, uppercase, tone colour.
Row 2 gap 8px: two Buttons, each flex:1, content centred (Button spec, padding 11px 18px, radius 8px).
| type | border | initials | title | meta (colour) | primary btn | secondary btn |
|---|---|---|---|---|---|---|
| Trade | rgba(240,68,90,.5) | CW | Chen shorted JUP/USDC · $500 | now · score 82 · 312 copying (ink/300) | Short-style: market/short, paper "COPY AT HIS PRICE" + arrowDown 16 | Ghost "FORWARD" (ink/300) |
| Closed | rgba(61,220,132,.5) | CW | Chen closed JUP short · +$120 | your copy: +$12 (+24%) · same exit price (market/long) | Primary: brand/volt, ink/950 "SHARE CARD" | Ghost "DETAILS" |
| Drawdown | rgba(240,174,60,.5) | GM | Gus is down 11% this round | your copy is capped at a $150 loss · $62 used (event/amber) | Ghost-style "KEEP" (ink/300) | Pass-style "STOP COPY" (paper text, ink/900 + ink/700 border) |
| Card | rgba(79,214,200,.5) | AO | Ada tore her card: PHX-PERP LONG | followers see it 2 s early · capacity 18% used (brand/signal) | Long: market/long, ink/950 "COPY AT HER PRICE" + arrowUp 16 | Ghost "RESEARCH" |
Meta copy is lowercase in source, displayed uppercase via text-transform.

## Share card · closed copy (67:1314)
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554005417-mwpg8r.png
Card 360×450; fill ink/950; border 1px ink/700; radius 22px; overflow hidden. Absolute layout (px from card top-left):
- Top accent bar: full width × 6px at top, linear-gradient(90deg, #4FD6C7 0%, #8F7DF7 50%, #D6F04A 100%) (signal → violet → volt).
- Brand mark 36px at (21,23): EarnDuel primary mark "Curl Clasp · Mono ink" — volt/lime disc with a black "E"-shaped fist, lime-tinted opposing hand, ink seam + ink keyline (asset; not downloadable — reuse brand asset).
- "EARNDUEL" Unbounded 600 15px / 1.1, tracking -0.3px, paper at (65,32).
- Eyebrow "CLOSED WITH CHEN" Geist Mono 500 11px / 1.4, tracking 0.88px, uppercase, brand/signal at (23,83).
- Hero "+$12" Unbounded 700 72px / 1, tracking -2.16px (-0.03em), market/long at (19,103).
- Sub "+24% on $50 · same price as Chen" Geist Mono 500 14px / 1.3, paper at (23,195).
- Trade box at (23,231) 312×64, fill ink/900, radius 10px: "SHORT JUP/USDC" Geist Mono 500 10px, 0.8px, uppercase, market/short at (12,10); "0.873 → 0.850 · held 18 min" Geist Mono 500 14px / 1.3 paper at (12,30).
- Trader row at top 317: Avatar Sm/Other "CW" (23,317); "Chen Wu" Geist 600 13px -0.13px paper (55,321); Verified tick 16px (116,323); EarnDuel Score Sm 82 at (307,315).
- QR at (23,367): 75×75 paper tile, radius 16px; placeholder pattern of 3px ink/950 modules (radius 2px — dotted look), three finder eyes 21px (ink/950 radius 8 → paper 15px radius 5 → ink 9px radius 3), centre paper circle 16.8px containing 13.2px brand mark. Description: placeholder — generate real QR per seat (seat claim URL + serial).
- "Your trader, your price." Geist 600 15px / 1.3, -0.15px, paper at (111,375).
- "SCAN TO COPY CHEN · $10 ON US" Geist Mono 500 10px, 0.8px, uppercase, brand/volt at (111,401).

## Research card · dealt card (67:1618)
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554022496-tl1fqo.png
Card width 420px; fill ink/900; border 1px ink/700; radius 16px; padding 16px; column gap 12px.
1. Header row gap 8px: "JUP/USDC" Geist 600 18px / 1.3, -0.18px, paper · tag fill rgba(162,166,176,.16) (ink/300 16%), radius 4px, padding 2px 6px, "CARD #14" Geist Mono 500 9px 0.72px uppercase ink/300 · spacer flex 1 · countdown "01:30" Geist Mono 500 14px / 1.3 event/amber.
2. "VERIFIED DATA · UPDATED 10:14:32" Geist Mono 500 9px, 0.72px, uppercase, ink/500.
3. "Where the room is" Geist 600 13px / 1.3, -0.13px, paper.
4. Split bar 388×10, radius 5px, overflow hidden: track rgba(61,220,132,.6) (long side, right); short segment market/short from left, width = short% (71% → 275.5px). Square join.
5. Legend row space-between, Geist Mono 500 11px / 1.3: "71% short · 5 of 6 traders · $41k pooled" market/short · "29% long" market/long.
6. Table: header row padding-bottom 6px, Geist Mono 500 8px / 1.4, 0.64px, uppercase, ink/500; columns 150 / 60 / 60 / 60 / 58px: ON THIS CARD · SIDE · SCORE · MAX DD · COPIERS.
   Rows: border-top 1px ink/700; padding 7px 0; 12px. Name col Geist 400 12px / 1.5 paper; others Geist Mono 500 12px / 1.3. SIDE coloured (SHORT market/short, LONG market/long); SCORE brand/volt; MAX DD market/short; COPIERS paper.
   Data: Chen · 11–3 | SHORT | 82 | −6.2% | 312 ; Ada · 11–4 | SHORT | 78 | −4.1% | 204 ; Gus · 8–6 | LONG | 58 | −11% | 41.
7. Summary box: fill ink/950; radius 8px; padding 8px 10px; gap 4px. "IN ONE LINE" Geist Mono 500 8px 0.64px uppercase ink/500; body Geist 400 12px / 1.5 paper "The two highest-scored traders are short from 0.873; the only long is also the room’s deepest drawdown."; disclaimer Geist 400 10px / 1.5 ink/500 "Generated from verified positions on this card. Not advice. Sources on tap."
8. Button row gap 8px, 3 buttons flex:1, padding 11px 6px, centred: Short "COPY CHEN" + arrowDown · Reveal gradient "FOLLOW ALL 3" + arrowRight · Ghost "SHARE".

## Room chat (67:1778) — brief, from SCREENSHOT ONLY (design context blocked by rate limit; values eyeballed)
Screenshot: /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554037630-irm3up.png
Panel ~420×348; fill ink/900; border 1px ink/700; radius ~16px; padding ~16px.
- Header row: "Ringside" Geist 600 ~16px paper (left) · "2,418 WATCHING" Geist Mono 500 9px uppercase tracking 0.08em ink/500 (right).
- Messages (gap ~12px): Avatar Sm/Other (TM, KO, AB) + column: handle Geist 600 13px paper (+ Verified tick 16px for verified users) ; body Geist 400 13px / 1.5 paper; optional attached-position chip under body: Copy-status style tag, fill rgba(61,220,132,.12), radius 4px, "COPYING CHEN · +$18" Geist Mono 500 9px uppercase market/long.
  Copy: @tradesbytemi ✓ "Chen’s been short every JUP card tonight. Copying with a basket." [COPYING CHEN · +$18] · @kofi.o ✓ "Gus at −11% DD. Out of my basket." · @abeni "first time here, the $10 copy is actually nice".
- Composer: full-width input, fill ink/950 (or ink/800), border 1px ink/700, radius ~10px, height ~38px, placeholder "Say something · attach your position" Geist 400 13px ink/500, trailing Icon/layers 16px ink/300.
- Footnote Geist 400 11px / 1.5 ink/500: "Verified tick = linked account with real money. Positions attached to messages are pulled from the account, not typed."

---
## NOT EXTRACTED — Figma MCP seat tool-call limit reached ("You've reached the Figma MCP tool call limit for your Full seat on the Professional plan")
Every Figma call now fails (get_design_context, get_metadata, get_screenshot). Still to do when quota resets:
- Widget · Bracket match 18:1540
- Widget · Lower third (app) 18:1558
- Countdown 25:1377
- Round title 25:1438
- Battle card 25:1532 (Ready, Live, Winner, Eliminated)
- Results board items 27:1631 Bracket, 27:1768 Round results, 27:1832 Champion
- Icons 12:1236–12:1310 (28): not enumerated. Seen in use so far (all Icon/<name>): arrowUp, arrowDown, arrowRight, record, tape, mic, screen, voice, layers, pause, play, eye (+ trophy seen in other specs). Convention confirmed from instances: 20px box, stroke-based, currentColor, rendered at 16px in buttons, 12px in chips, 14px in seat tiles, 40px in seat-tile centre. Icon vectors are exported as SVG image assets only (no path data exposed by get_design_context), so paths cannot be recorded here.
Existing partial related spec: spec-producer.md in this folder has Lower third 23:1323 / Lower third V2 (different nodes from 18:1558).
