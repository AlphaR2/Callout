# Go live V3 · Quick game (Instant, sponsorship off) · 4 Pre-flight — 195:5439 · spec + diff
File 0y5FgDAx9wrAQNGT4j7PGC. Frame 1920x656, bg ink950, r24 (canvas only). Screenshot: scratchpad/figshots/195-5439.png (1024x350; full-res curl to figma.com blocked).
Type shorthand `Family Weight size/lh tracking colour`. Tokens: volt #D7F04A, signal #4FD6C8, ink950/900/800/700/500/300, paper, long #3DDC84, short #F0445A, amber #F0AE3C.

## What it is
NOT a separate mode. It is the Go live V3 sheet (same 4-step rail) with Start=Instant + Sponsorship=Off (component 195:5406 variant 195:5380), shown on step 4 Pre-flight. Off skips steps 2–3, removes every money element (no funding mini-bar, no funding milestone, no funding gate), and the only gate left is "no BLOCKING row". "Quick game" = the fastest path: step 1 Show → step 4 Pre-flight → hold.

## Siblings (same flow, same page "Social V2" 65:1116, row y≈12700–12760)
- 195:5406 "Producer/Go live · Start & sponsorship" component set (x-12,y12700, 1776x735): 6 variants Scheduled/Instant × Paid/Free/Off (195:5228/5260/5294/5328/5354/5380).
- 195:5439 this frame (x2028,y12760).
- 195:45112 "Go live V3 · Free sponsorship · 3 Sponsorship" (x4068,y12760, 1920x1197).
- Earlier V3 steps (already in spec-golive.md): 191:2566 1 Show, 191:43729 2 Partners, 191:44356 3 Sponsorship (Paid), 191:45238 4 Pre-flight (Paid, blocked). Components 189:42845 step rail, 189:19921 step. Superseded V2: 133:16143, 138:17215, 141:18250; partner view 142:19052.
(Page metadata dump stops at 189:42845, so 191:*/195:* positions other than those above were not enumerable.)

## Header 195:5440 — 0,0 1920x84 (same as V3 header; differences only)
- flex gap14 px32, border-b ink700. Mark 40 · "Go live" Unbounded SemiBold 26/1.1 -.52 paper · name field 208x38 ("Thursday Open #14" Geist SemiBold 15/1.3 -.15 paper + EDIT chip).
- Step rail 425,18.5 626x46 (ink900, border ink700, r10, p4 gap4, chevrons 4x8):
  - 1 Show = Done: signal check disc 22 (asset), label Geist SemiBold 14 ink300, no badge.
  - 2 Partners / 3 Sponsorship = Skipped: WHOLE item opacity .55; outlined disc (1.5 ink500, num GeistMono 11 ink300); label ink300; badge "OFF" bg ink800 text ink300 (GeistMono Medium 8 +.48, px6 py2 r5).
  - 4 Pre-flight = Current: bg ink700, volt disc "4" ink950, label paper, badge "READY" bg rgba(79,214,200,.16) text signal.
- Header funding 195:5448: hidden.
- Spacer flex1.
- Start block 195:5457: right-aligned col gap2 GeistMono Medium 9/1.4 +.72 upper: "START" ink500 / "INSTANT · WHEN YOU HOLD" ink300. LED timer 195:5461 hidden (no countdown before the hold).
- Close 38x38 ink800 r10 p9, icon close 20 ink300.

## Col A Preview 195:5464 — 32,108 572x420 (identical to step 1/4 preview)
- Head "Preview" Geist SemiBold 16/1.3 -.16 paper / "HOW THE SHOW OPENS · YOUR ROOM COLOUR + SHOW STYLE" GeistMono 9 +.72 ink500.
- Monitor 572x322 ink950, 2px border long, r12: program feed radial #292B30→#1B1C20→#0D0D0F + silhouettes; Round title card "EARNDUEL · THURSDAY OPEN" / "QUARTER-FINAL" / "ROUND 1 OF 3  ·  8 → 4  ·  25 MIN  ·  PHOENIX PERP" + Handshake seal + signal bar; scorebug; brand bug; PVW tag long bg ink950 text 9 +.72.
- Controls row gap16: Snappy / **Standard** / Cinematic seg (ink900 r10 p4; sel ink700 paper; else ink500; Geist SemiBold 12 -.12) + 5 swatches 26 gap6 (signal sel, violet, amber, long, short).

## Col B Pre-flight 195:5490 — 636,108 660x350, col gap12
- Head "Pre-flight" / "EVERYTHING THE SHOW NEEDS BEFORE THE BELL".
- 6 rows 660x36, gap 12 (48 pitch): bg ink900 r8 px10 py8 gap10, centre.
  - Status square = chip: px7 py3 r5 (≈23x20), GeistMono Medium 10/1.4 +.8 ink950; ✓ on long, • on amber.
  - Label flex1 Geist Regular 13/1.5 paper.
  - Right chip px7 py3 r5 GeistMono Medium 9/1.4 +.72 upper: READY bg rgba(61,220,132,.16) text long; CHECK bg rgba(240,174,60,.16) text amber.
  - Rows verbatim (order):
    1. ✓ "Sponsorship · off, no funding gate" READY
    2. ✓ "Cameras · 7 of 7 live" READY
    3. • "Mics · 6 of 7 (Dara muted)" CHECK
    4. ✓ "Markets · 3 venues streaming prices" READY
    5. ✓ "Partners · off, no sponsor slots on air" READY
    6. ✓ "Clip desk · buffer recording" READY
- Footnote (y336) GeistMono Medium 11 +.88 ink500 (text already upper): "CHECK ITEMS WARN BUT DO NOT BLOCK · BLOCKING ITEMS STOP THE HOLD".
- Behaviour: CHECK = warning only; the hold stays enabled. Rows link back to their step (Sponsorship/Partners → step 1 Start & sponsorship card, since 2–3 are off).

## Col C 195:5533 — 1316,108 572x171, col gap16
- Unsponsored note 195:5663 572x95: ink900, 1px ink700, r12, px18 py16, gap6. "Unsponsored show" Geist SemiBold 16 paper; body Geist Regular 13 ink300 (lh normal, wraps 2 lines): "No funding gate. Instant start: the pre-show runs for two minutes after you hold, then the first bell. Sponsorship can be switched on for the next show."
- Hold to go live 195:5535 572x60, READY state: bg **volt**, 1px ink700, r14, overflow hidden.
  - dot 12 ink950 at 23,23; "Hold to go live" Geist SemiBold 18/1.3 -.18 ink950 at x45 y17; "READY · HOLD 1.5 S" GeistMono Medium 9/1.4 +.72 upper ink950 at x413 y23 (≈right, 49 from edge).
  - Hidden progress rect 171.6x60 at 0,0 (=30% sample) → hold fill grows L→R over 1.5 s; colour not given (use ink950 @ ~.15 or darker volt over volt).
  - Hold 1.5 s → goLive(): 2-min pre-show, then first bell.

## Footer 195:5540 — 0,568 1920x88
- ink900, border-t ink700, px32 gap12. Note GeistMono Medium 11 +.88 ink500: "STEP 4 OF 4 · INSTANT · SPONSORSHIP OFF · STEPS 2 AND 3 SKIPPED". Spacer. Back only: "← BACK: SHOW" (1px ink700 r8 px18 py12 GeistMono Medium 12 +.72 paper). No Next.

## Step 1 card in this mode (195:5380 Instant+Off, 560x322)
Seg Instant (sel) | Scheduled; Off (sel) | Free | Paid; seg bg ink950 1px ink700 r10 p4, items px14 py7 r7 Geist SemiBold 13 (sel ink700 paper, else ink300). Instant detail "Goes live the moment pre-flight passes and you hold. Two-minute pre-show." Off detail "No sponsors on air. Partners and Sponsorship steps are skipped, and there is no funding gate." Note ink800 r8 px12 py10 Geist 12.5 ink300 "The producer covers IRL costs (seats, venue, prizes). Online shows cost nothing to run." — golive.js startCard() already matches this text/logic.

---------------------------------------------------------------------
## DIFF vs golive.js / golive.css

### Already matches
- Mode exists: S.start='instant' default, S.spons=env.defaultSpons||'off' → quick game is the default state. skipped(2|3) when off; footer Next/Back skip 2–3 ("← BACK: SHOW" correct, no Next on step 4).
- Header: funding mini only when paid; step 1 done disc (signal ✓); current = volt disc on ink700.
- Step 4 3-col layout (preview / pre-flight / go-live), preview() identical, style seg + swatches.
- No money gate when off (gate() only money-gates paid); pre-flight Mics + Markets rows; row status square colours (long ✓ / amber •) and READY/CHECK chip tints; rows are buttons linking to steps.
- startCard() Instant+Off copy and note verbatim.
- Hold is press-and-hold with a left fill (--p), keyboard Enter/Space.

### Missing / different (concrete)
1. Rail, skipped steps: code = label ink500 + badge "SKIPPED" (ink300@16%). Figma = whole .gl-step opacity .55, label ink300, badge text "OFF" on bg ink800 (text ink300).
2. Rail, step 4 badge: code shows "N TO CHECK" amber when any check row (Mics) → Figma shows "READY" on signal@16% whenever nothing BLOCKS (checks do not change it). Need `.gl-b.signal` (rgba(79,214,200,.16)/signal) and badges()[4] = block ? short : ['signal','READY'] (at least in off mode).
3. Header clock: code capT 'READY WHEN YOU HOLD' / capS 'TWO-MINUTE PRE-SHOW' + LED '02:00'. Figma: "START" (ink500) / "INSTANT · WHEN YOU HOLD" (ink300), LED hidden. Hide env.led when instant & not live.
4. Pre-flight rows (preflight()): Figma list when off = Sponsorship, Cameras, Mics, Markets, Partners, Clip desk. Code when off: Seats, "Your camera", Mics, Markets, The turn.
   - add "Sponsorship · off, no funding gate" READY (code emits the funding row only for paid; add one for off — and presumably "free, no funding gate" for free), step 1.
   - add "Partners · off, no sponsor slots on air" READY when off (code omits partners row when off), step 1.
   - cameras: "Cameras · N of N live" (all seated cameras) vs code host-only "Your camera · live/off…". No per-seat camera data in env → aggregate from seats or simulate + label.
   - mics text: "Mics · 6 of 7 (Dara muted)" names the muted seat; code "(1 muted) · simulated".
   - add "Clip desk · buffer recording" READY — no clip-desk service; simulated.
   - Figma has no Seats row and no "The turn" row; code has both (Seats carries the room gate env.gate — keep it but only surface when blocking, or keep and accept extra row).
5. Pre-flight row metrics: Figma rows 36h (py8), list gap 12; code min-height 44, .gl-pfs gap 6. Status square is a chip (px7 py3 → 23x20, GeistMono 10 +.8), code fixed 20x20 no tracking. Right chip 9px +.72 (check .gl-chip size).
6. Footnote: Figma "CHECK ITEMS WARN BUT DO NOT BLOCK · BLOCKING ITEMS STOP THE HOLD" GeistMono 11 +.88; code "ANYTHING NOT READY LINKS BACK TO ITS STEP · THE RAIL BADGES SHOW WHERE" 9px.
7. Col C head: code sec('Go live','SPONSORSHIP OFF · NO FUNDING GATE') → Figma "Unsponsored note" card (ink900, border ink700, r12, px18 py16, gap6) "Unsponsored show" + body copy above; column gap 16.
8. Hold button ready state: code = short@16% bg, border short@.6, r12, red dot, paper text, fill short, em "HOLD FOR A SECOND" ink300. Figma = volt bg, border ink700, r14, ink950 dot/text, em "READY · HOLD 1.5 S" ink950. Hold duration code 900 ms → Figma 1.5 s (1500). Disabled state (.off) unchanged.
9. Footer note: code "READY · HOLD TO GO LIVE" → Figma "STEP 4 OF 4 · INSTANT · SPONSORSHIP OFF · STEPS 2 AND 3 SKIPPED" (compose from start + spons: e.g. 'INSTANT'|'SCHEDULED' · 'SPONSORSHIP OFF'|… · 'STEPS 2 AND 3 SKIPPED' when off).
10. Footer height: Figma 88 (code min-height 72).
11. Scheduled + Off (not drawn here) should presumably keep the LED "FIRST BELL IN" clock; only Instant hides it.
