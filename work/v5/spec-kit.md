# Invite / IRL / identity kit spec (Figma 0y5FgDAx9wrAQNGT4j7PGC, extracted via plugin-API read dumps)
Coords are px relative to the artwork's top-left, measured from Figma boxes. Text x/y = top-left of the text box (not baseline); use baseline = y + (lh − size)/2 + ascent·size, with ascent taken from the font's hhea table. All text is left-aligned (L) unless marked C. "ls" = letter-spacing as % of font size (8% → 0.08em). "lh" = line-height. UPPER = text-transform uppercase (the source strings are already caps).
Tokens: volt #D7F04A, signal #4FD6C8, ink950 #0B0C0E, ink900 #121316, ink800 #1A1B1F, ink700 #2A2D33, ink500 #5C606B, ink300 #A2A6B0, paper #F3F3EE, long #3DDC84, short #F0445A, amber #F0AE3C, violet #8E7CF8.
Type roles: DISPLAY = Unbounded Bold, ls −3%, lh 100%. HEAD = Unbounded SemiBold, ls −2%, lh 110%. LABEL = Geist Mono Medium, ls 8%, lh 140%, UPPER. VALUE = Geist Mono Medium, ls 0, lh 130%. NAME = Geist SemiBold, ls −1%, lh 130%. BODY = Geist Regular, ls 0, lh 150%.
Assets: nothing could be downloaded over HTTP (figma.com gets a 403 from the proxy). Vector data was pulled with exportAsync/vectorPaths inside the plugin API. Screenshots were saved from get_screenshot base64 blobs into scratchpad/figshots/<node-id>.png.

## HOLO gradient (foil stripe; used everywhere)
Stops: signal #4FD6C7 at 0, violet #8F7DF7 at 35%, volt #D6F04A at 70%, signal #4FD6C7 at 100%. The file's values are 1 off the tokens, so use the tokens.
- Horizontal (left→right) on every strip and band except the pass's vertical stripe.
- Boarding-pass stripe 45:1448 is diagonal. With objectBoundingBox units: x1=.1 y1=.2 x2=.9 y2=.8.
- Print: holographic foil (spec note).

## MARK: EarnDuel/Mark/Primary · Curl Clasp · Mono ink (master 95:1672, 240×240)
- **This is exactly `v5/mark-symbol.svg`.** The Figma SVG export was compared path by path and every path d-string is byte-identical. The clip is `<clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>`, the same as in ed-arena.js and build_docs.py.
- Layers, bottom to top:
  1. backing: circle r114, volt.
  2. opponent fist: ink@0.25.
  3. E fist (you): ink.
  4. seam: stroke ink 8, round cap, clipped to r89.6.
  5. keyline: ring, outer r120, inner r112, ink.
- Description on the master: "Primary EarnDuel mark (approved): Mono ink lime badge. Lime disc, black E fist (you), lime-tinted opponent hand, ink seam and ink keyline. Self-contained, so it holds on any background."
- Every lockup, pass, credential and QR in the kit uses this component. Only two overrides occur:
  - **NB variant (no backing):** omit the volt circle so the background shows through the disc. Opponent opacity: .18 in the volt lockup 3:79 and the stacked/paper lockup 3:96; .22 on the credential band 47:3410; .25 in Mono-ink primary 109:2619.
  - **Mono white** 109:2638: backing volt; E fist paper; opponent paper@0.30; seam and keyline ink.
- Watermarks: the full mark at opacity .05 (pass) or .06 (placard).

## SEAL: EarnDuel/Handshake/3 Seal · fill (10:997, 240×240)
- **This is exactly `v5/seal-symbol.svg`** (byte-identical export).
- Parts: ring circle cx120 cy114 r99, volt stroke 10; paper grip path; volt E-grip path; paper rounded bar 114.24×25.2 rx12.6, rotate(14 84.08 35.45).
- A line version exists as 10:939: paper ring stroke 10 plus a handshake stroke frame. Its SVG is 10.8 KB and was not needed.
- In use: Round title (broadcast lower-third, set 25:1438) places the seal at 1330,40 260×260 inside a 1600×340 card.
  - Card: ink900@0.96, r24, clipped.
  - Circle 900×900 at 900,−280, tier@0.10.
  - "EARNDUEL · THURSDAY OPEN" at 72,64: LABEL 20, tier colour.
  - Title at 66,100: DISPLAY 112, paper. Values: "QUARTER-FINAL" / "SEMI-FINAL" / "THE FINAL".
  - Details at 72,262: Geist Mono Medium 22, ls 0, ink300. Values: "ROUND 1 OF 3  ·  8 → 4  ·  25 MIN  ·  PHOENIX PERP" / "ROUND 2 OF 3  ·  4 → 2  ·  25 MIN  ·  JUP/USDC SPOT" / "ROUND 3 OF 3  ·  2 → 1  ·  30 MIN  ·  CHE FUTURE".
  - Bottom bar 0,330 1600×10, tier colour.
  - Tier colour: QF and SF = signal; Final = amber.

## BOARDING PASS (component set "Boarding pass" 45:2754; variants Tier=Qualifier 45:1437 / Finalist 45:1876 / Champion 45:2315), 1650×600
Printed at 5.5×2 in @300 dpi. The digital versions are scaled copies.
**TIER colour T:** Qualifier = signal, Finalist = amber, Champion = volt. Everything else is identical across tiers.

Shapes:
- Ticket body: rect 1650×600 r36, minus two circles r32 centred (1230,0) and (1230,600). Fill ink900; stroke ink700 2px inside.
- Stub tint: the same notched shape clipped to x≥1230 (x 1230–1650), fill T@0.08.
- Holo stripe: 36,60 44×480 r10, diagonal HOLO.
- Watermark: mark 560 at 720,40, opacity .05.
- Mark 64 at 120,52.

Header row:
- "EARNDUEL" at 200,62: Unbounded SemiBold 34, ls −2%, lh 110%, paper.
- "BOARDING PASS" at 480,72: LABEL 18, ink300.
- Tier pill at y62, h38, right edge 1170:
  - T fill, r8, padding 8/14.
  - Text: LABEL 16, ink950.
  - Widths and labels: Qualifier 201 wide at x969 "QUALIFIER INVITE"; Finalist 299 at x871 "FINALIST · SEAT CONFIRMED"; Champion 266 at x904 "CHAMPION · BELT HOLDER".

Route block:
- "FROM" at 120,168: LABEL 16, ink500.
- "QLF" at 114,188: DISPLAY 150, paper.
- "QUALIFIERS · ONLINE" at 122,358: LABEL 16, ink300.
- Arrow at 500,270 (box 149.6×31.7), stroke T 4.4, round cap. Path, relative to 500,270: `M0 15.84 L149.6 15.84 M149.6 15.84 L128.48 0 M149.6 15.84 L128.48 31.68`.
- "TO" at 680,168: LABEL 16, ink500.
- "ARN" at 674,188: DISPLAY 150, T.
- "THE ARENA · LAGOS" at 682,358: LABEL 16, ink300.

Fields (labels LABEL 14 ink500 at y420; values at y442):

| Label (x) | Value | Style |
|---|---|---|
| PLAYER (120) | {name} "Chen Wu" | NAME 30, paper |
| SEED (400) | {seed} "#1" | VALUE 26, paper |
| SEAT (500) | {seat} "C-04" | VALUE 26, T |
| DATE (640) | {date} "THU 15 OCT" | VALUE 26, paper |
| DOORS (900) | {doors} "09:00" | VALUE 26, paper |
| FIRST BELL (1040) | {bell} "09:35 WAT" | VALUE 26, paper |

Footer row:
- Barcode at 120,506, 468×63 (the 520×70 component at 0.9 scale), opacity .85.
- Serial at 620,530: {serial} "ED-TO26-QF-0001", VALUE 16, ink500.
- Round label at 900,530: LABEL 16, T. Values: Qualifier "QUARTER-FINAL SEAT", Finalist "THE FINAL", Champion "HALL OF CHAMPIONS".

Perforation: 24 dots, 6×6, ink500, left edge x1227 (centre x1230), tops at y 48 + 22·i (i = 0..23).

Stub (x ≥ 1286):
- "ADMIT ONE · {TIER}" at 1286,62: LABEL 15, T. {TIER} = QUALIFIER / FINALIST / CHAMPION.
- {name} at 1286,92: NAME 28, paper.
- "SEAT" at 1286,146: LABEL 14, ink500.
- {seat} at 1280,162: DISPLAY 72, T.
- QR at 1286,319, 225×225 (the 250 component at 0.9 scale).
- {date short} "15·10·26" at 1529,323: VALUE 18, paper.
- {serial tail} "0001" at 1529,526: VALUE 14, ink500.

**Variable:** name, seed, seat, date, doors, first bell, serial, serial tail, short date, QR, tier. QLF/ARN and the venue lines are static per event.

## Ticket/Barcode (45:1360), 520×70, paper bars, full height
- Decorative: it encodes nothing. Replace it with a real Code128 of {serial} if needed, same box and colour.
- Exact bars as x:w pairs:
  0:4 6:4 15:3 21:2 26:2 31:3 39:6 47:6 58:4 67:6 76:2 81:6 89:6 100:3 106:2 113:6 122:4 128:2 133:2 140:4 146:4 153:3 158:3 164:4 170:4 179:3 185:4 192:3 197:6 206:2 213:6 222:2 226:2 230:3 235:6 244:2 251:3 257:6 265:3 270:2 275:2 279:3 287:2 291:3 299:3 305:3 311:2 316:6 325:4 334:6 345:4 354:4 360:4 369:4 378:3 384:2 391:2 396:6 407:3 413:6 422:3 427:6 438:6 447:2 452:2 456:2 461:6 470:2 477:2 481:4 487:2 492:6 501:6 509:6 517:2

## Ticket/QR code (placeholder) (45:1123), 250×250
- Paper bg, r16. Grid is 25×25 modules of 10px, each an ink rect 10×10 r2 (203 random modules).
- Finders at (0,0), (180,0), (0,180):
  - ink 70 r8;
  - paper 50 r5 at +10;
  - ink 30 r3 at +20.
- Centre knockout: paper 56×56 r12 at 97,97, with the full mark 44 at 103,103.
- Real version: QR (ECC H, per the spec note) encoding the seat-claim URL + serial. Keep the paper r16 plate, the rounded r2 modules, the rounded finders and the centre mark knockout.
- Placed sizes: 225 on the pass stub (r14.4), 240 in the wallet (r15.4), 275 on credentials (r17.6).

## WALLET PASS (46:2209), 390×720
- Body: ink900, r28, stroke ink700 1.5 inside.
- HOLO bar 0,0 390×8.
- Mark 40 at 24,30.
- "EARNDUEL" at 74,40: Unbounded SemiBold 20, ls −2%, paper.
- "BOARDING PASS" at 260,46: LABEL 10, ink300.
- "FROM" at 24,98: LABEL 10, ink500.
- "QLF" at 20,112: DISPLAY 56, paper.
- Arrow at 168,148, 56×16, stroke signal 3 (same arrow shape, scaled).
- "TO" at 248,98: LABEL 10, ink500.
- "ARN" at 244,112: DISPLAY 56, signal. It overflows the right edge on purpose; the 390 frame clips it.
- Two-column grid, labels LABEL 10 ink500, values VALUE 18 18px below:

  | Label (x,y) | Value |
  |---|---|
  | PLAYER (24,208) | {name}, NAME 20 paper |
  | SEAT (208,208) | {seat}, signal |
  | DATE (24,270) | "THU 15 OCT", paper |
  | DOORS (208,270) | "09:00 WAT", paper |
  | SEED (24,332) | "#1", paper |
  | FLOOR (208,332) | "PLAYER FLOOR", paper |

- Divider 24,402 342×1, ink700.
- QR 240 at 75,424.
- "{serial} · SHOW AT THE DOOR" centred, y676, width 390: LABEL 10, ink500.
- Tier colour applies as on the pass (signal shown).

## EMAIL / Qualifier invite (46:2492), 600 wide (1148 tall), ink950 bg, r12, vertical stack
Top bar and hero:
- Top bar 600×72: ink900, padding 20/24, gap 10.
  - Mark 32.
  - "EARNDUEL": Unbounded SemiBold 18, paper.
  - Spacer.
  - "THURSDAY OPEN", right: LABEL 11, ink300.
- HOLO bar 600×4.
- Hero block: padding 36/24/24, gap 14.
  - "QUALIFIER INVITE": LABEL 12, signal.
  - "You’re in, {first}.": HEAD 44, paper.
  - Body text: BODY 16, ink300, width 552. Copy: "You cleared the qualifiers as the #1 seed. Your seat at the Thursday Open in Lagos is reserved — confirm it by Monday 12 October or it goes to the next trader in line."

Pass and actions:
- Pass: the Qualifier pass at 552×200.7 (scale .3345), x24; padding bottom 24.
- CTA: 552×56, volt, r10. "Claim your seat" centred: NAME 17, ink950.
- Link row: gap 24, centred. BODY 14, signal: "Add to calendar" · "Add to Apple/Google Wallet" · "Share your pass". Padding bottom 32.

Details and next steps:
- Details: ink900, padding 8/24. Four rows 552×50, bottom border ink700 1, padding 14/0, gap 16. Each row: label col 90 wide (Geist Mono Medium 11, ls 8%, ink500) and value col 440 (BODY 14, paper).
  - WHEN: "Thursday 15 October 2026 · doors 09:00 WAT · first bell 09:35"
  - WHERE: "The Arena, Lagos — full address in your wallet pass"
  - FORMAT: "8 traders · quarter-final → semi-final → final · live on stream"
  - BRING: "Photo ID · this pass (phone or print) · your own headphones"
- Next steps: padding 28/24, gap 14.
  - "WHAT HAPPENS NEXT": LABEL 12, volt.
  - Three rows, gap 14. Each row: circle 28, fill signal@0.16, number Geist Mono Medium 13 signal; then BODY 15 paper.
    1. "Claim your seat — takes 30 seconds."
    2. "Get your wallet pass and check-in QR."
    3. "Show up, scan in, take your corner. The bell rings at 09:35."
- Footer: ink900, padding 20/24/24, gap 6. Geist Regular 12, ink500:
  - "You’re getting this because you entered the EarnDuel qualifiers."
  - "Unsubscribe · Privacy · Contest rules"

**Variable:** first name, seed, confirm-by date, date/time, venue, pass.

## SOCIAL / Post 4:5 (46:2990), 1080×1350, ink950
- HOLO band: rect 1800×300, opacity .22, `transform="matrix(0.955 -0.296 0.296 0.955 -300 700)"` (≈ translate(−300,700) rotate(−17.2°)).
- Mark 72 at 72,72.
- "EARNDUEL" at 166,88: Unbounded SemiBold 36, ls −2%, paper.
- "THURSDAY OPEN" at 780,96: LABEL 20, ink300.
- "I’M IN." at 64,190: DISPLAY 210, volt.
- Body text at 72,430, width 900: BODY 34, paper. Copy: "Qualified as the #1 seed. Seat C-04 at the Thursday Open, Lagos." (variable seed/seat).
- Pass: tier variant at scale 0.58 (957×348), `translate(50,720) rotate(-6)`.
- Footer at 72,1250: LABEL 22, ink300. Copy: "15 OCT 2026 · LIVE ON STREAM · @earnduel", rendered uppercase as @EARNDUEL.

## SOCIAL / Story 9:16 (46:3446), 1080×1920, ink950
- HOLO band: rect 2200×420, opacity .20, `matrix(0.939 -0.343 0.343 0.939 -500 1100)` (≈ rotate −20.1°).
- Mark 72 at 72,150.
- "EARNDUEL" at 166,166: Unbounded SemiBold 36, ls −2%, paper.
- "I’M IN." at 64,280: DISPLAY 210, volt.
- "SEAT C-04 · THURSDAY OPEN · LAGOS" at 72,520: LABEL 28, paper.
- Battle card State=Ready at 245.5,620, scale 1.55 (589×899).
- Live pill: 415×78 at 332.5,1600, paper, r40, padding 18/28, gap 14.
  - Dot 16, short.
  - "Watch me live · 15 Oct": Geist SemiBold 32, ls −1%, ink950.
- "LINK STICKER GOES HERE" at 390,1700: LABEL 18, ink500. This is a guide only; do not render it.

## BATTLE CARD (set 25:1442…; State=Ready/Live/Winner/Eliminated), 380×580 base
- Card: ink900, stroke ink700 1.5 inside, r22.
- Portrait: 14,14 352×300, r14, vertical gradient top→bottom from S@0.45 to ink900.
- Initials at 14,78, box 352×150: DISPLAY 150, C, paper.
- Chips: ink950@0.7, r6, padding 4/8.
  - Seed at 28,28: "#1 SEED", LABEL 12.
  - Record, right at 290,28: "11–3", VALUE 13.
- {name} at 24,330: HEAD 38, paper.
- {handle} "@chenwu · Lagos" at 26,380: VALUE 14, ink300.
- Stats strip: 14,414 352×60, ink950, r10. Three cols 117.3 wide, padding 10/14, gap 4. Label LABEL 10 ink500; value VALUE 17 paper.
  - WIN "72%"
  - AVG "1.4R"
  - BEST "+$2.1K"
- Footer 0,490 380×90, padding 0/24.
  - Left label: LABEL 12, ink300.
  - Right value: Geist Mono Bold 30, ls −2%, lh 100%.

Per-state values:

| State | S | Border | Footer bg | Footer label | Footer value | Other |
|---|---|---|---|---|---|---|
| Ready | signal | ink700 | ink800 | STATUS | "READY", signal | — |
| Live | long | ink700 | long@0.14 | P&L | "+$2,166", long | — |
| Winner | volt | volt | volt | "ADVANCES", ink950 | "BELT HOLDER", ink950 | seed chip text volt |
| Eliminated | ink500 | ink700 | ink950@0.85 | FINAL P&L | "−$503", short | "TAPPED OUT" short; initials ink500 |

## CREDENTIAL (set "Credential (3×4 in)"; Role=Player 47:3404 / Crew 47:3684 / Press 47:3960 / Guest 47:4238), 900×1200
**ROLE colour R:** Player = signal, Crew = violet, Press = amber, Guest = ink300.

Top section:
- Body: rect 900×1200 r48, minus a slot 360,44 180×32 r16 (punched through). Fill ink900; stroke ink700 2 inside.
- Band: 0,110 900×220, R.
- Role word at 60,150: DISPLAY 120, ink950. Values: "PLAYER" / "CREW" / "PRESS" / "GUEST".
- Mark 120 at 720,160, NB variant (no backing; opponent ink@.22), so the band shows through the disc.
- Holo strip: 0,330 900×14, HOLO horizontal.

Identity block:
- Portrait: 60,400 300×300, r28, vertical gradient R@0.45 → ink900.
- {initials} centred in 60,470 300×120: DISPLAY 120, paper.
- {name} at 400,430, wraps at width 440: HEAD 72, paper. One line is 79 tall; two lines are 158.
- {role line} at x404, y = 18 below the name box (527 for one line, 606 for two): LABEL 26, R.
  - Player: "#1 SEED · SEAT C-04" (built from seed and seat)
  - Crew: "BROADCAST · PRODUCER"
  - Press: "PRESS · MEDIA PARTNER"
  - Guest: "AUDIENCE · ROW F"
- Zone chips row at y760, x60, gap 16, h58. Each chip: R@0.14 fill, stroke R@0.6 2 inside, r10, padding 10/18. Text LABEL 24, R.
  - Player: PLAYER FLOOR, STAGE, GREEN ROOM
  - Crew: ALL ACCESS
  - Press: PRESS PIT, MIXED ZONE
  - Guest: AUDIENCE

Bottom block:
- QR 275 at 60,865.
- "THURSDAY OPEN" at 400,900: Unbounded SemiBold 40, ls −2%, paper.
- "15 OCT 2026 · THE ARENA, LAGOS" at 404,960: LABEL 22, ink300.
- {serial} at 404,1090: VALUE 22, ink500. Format ED-CR26-{PL|CR|PR|GU}-0001.

**Variable:** role, name, initials, role line, zones, QR, serial.

## SEAT PLACARD (47:4516), 1500×1050, ink950, r24, clipped
- Watermark: mark 900 at 760,120, opacity .06. It bleeds off the right edge and gets clipped.
- "SEAT" at 90,110: LABEL 36, ink500.
- {seat} at 70,150: DISPLAY 360, signal (tier colour).
- {name} at 90,600: HEAD 96, paper.
- "#1 SEED · QUALIFIER · RECORD 11–3" at 94,730: LABEL 34, signal. Seed, tier and record are variable.
- Mark 96 at 90,840.
- "EARNDUEL · THURSDAY OPEN" at 210,868: Unbounded SemiBold 40, ls −2%, paper.
- HOLO bar: 0,1016 1500×34.

## PRINT SPEC · Boarding pass (47:4569), 1962×912, paper bg, r16
- Bleed: rect 120,120 1722×672 r48, ink900 (3 mm = 36 px each side).
- Pass at 156,156.
- Dieline: 156,156 1650×600 r36, stroke #FF00FF 3, dash 12,8.
- Safe zone: 192,192 1578×528 r20, stroke #00BFFF 2, dash 6,6.
- Micro-perf: 1386,156 3×600, #FF00FF. Pass x = 1230.
- Crop marks, black: 60×2 horizontal and 2×60 vertical at the four trim corners, offset 40 px outside the trim.
  - Horizontal marks: x 56 and 1846, at y156 and y756.
  - Vertical marks: x 156 and 1806, at y56 and y796.
- Legends at y822: LABEL 16.
  - "DIELINE · MAGENTA" #FF00FF, x156
  - "SAFE ZONE · CYAN" #0099E5, x456
  - "BLEED 3 MM · TRIM 5.5 × 2 IN" #333333, x716
  - "MICRO-PERF" #FF00FF, x1336

## Spec notes (47:5012): four cards, each 560 wide, ink900, r16, padding 24, gap 12
Title: NAME 22, paper. Lines: BODY 15, ink300.

**Boarding pass**
- — Trim 5.5 × 2 in (139.7 × 50.8 mm), 3 mm bleed, 3 mm safe
- — Die-cut: 3 mm corner radius + half-round notches at the perforation
- — Micro-perf between pass and stub
- — Stock: 16 pt / 350 gsm, matte black or soft-touch laminated

**Colour & finish**
- — Ink areas: rich black C60 M40 Y40 K100
- — Lime: closest spot ≈ Pantone 380 C · Signal ≈ Pantone 3252 C (confirm with a printed proof)
- — Holographic foil on the stripe and the credential strip
- — Spot UV gloss on the Clasp mark and the QLF → ARN codes

**Variable data**
- — Merge from CSV: name, seed, seat, serial, QR
- — QR encodes the seat-claim URL + serial, error correction H
- — One PDF page per player, same file for wallet export

**Credential & placard**
- — Credential 3 × 4 in, 30 mil PVC or 400 gsm with slot punch
- — Placard: 5 × 7 in table tent, folds to 5 × 3.5 in, face printed both sides
- — Export: PDF/X-4, 300 dpi, fonts outlined, bleed included

Page intros (static copy):
- Boarding pass, 45:1121: "Sent the moment a player clears the qualifiers and is invited to a seat. One design for email, wallet, social and print: it is built at print size (5.5 × 2 in at 300 dpi = 1650 × 600 px), so the digital versions are simply scaled down. The tier colour follows the stage: signal for qualifiers, amber for finalists, lime for the champion’s pass."
- IRL section:
  - Kicker "IRL · COMPETITION DAY", LABEL 14, volt.
  - Title "Credentials, seats, print", DISPLAY 80.
  - Intro: "Everything a player touches on the day. All artwork is at 300 dpi print size: credential 3 × 4 in (900 × 1200), seat placard 5 × 3.5 in (1500 × 1050), boarding pass 5.5 × 2 in (1650 × 600)."
- Digital section:
  - Kicker "DIGITAL".
  - Title "Wallet · email · social".
  - Intro: "What the player receives and shares. All three reuse the boarding pass and battle card, so updating the pass updates the whole kit."

## IDENTITY: LOCKUPS & APP ICON (3:54) — FINAL
- **Horizontal / dark** (3:59): 632×84 plate, ink900, r14, padding 0/48.
  - Mark 84, full.
  - Gap 22.
  - "EARNDUEL": Unbounded Bold 64, ls −3%, lh 100%, paper. Text box 430×64, top at +10.
- **Horizontal / volt** (3:77): the same on a volt plate.
  - Mark is the NB variant (no backing, opponent ink@.18).
  - Wordmark ink950.
- **Stacked / paper** (3:95): 360×180, paper, r14, vertical, centred, gap 16.
  - Mark 120, NB variant (opponent @.18).
  - "EARNDUEL": Unbounded SemiBold 40, ls −2%, lh 110%, ink950.
- **App icon** (3:112):
  - Tile 180×130 shown: ink950, r40, stroke ink700 1 inside.
  - Mark 128, full, centred.
  - Size ladder below, gap 14: marks at 48, 32, 24, 16 (full).
  - Real icon: square ink950 tile with the full mark centred at ~71% of the tile.
- Rules text (Geist 15 ink300):
  - "Clear space = the height of one E arm (≈ ⅕ of the mark) on every side."
  - "Minimum size: 16px mark / 72px horizontal lockup."
  - "The black E is always "you"; the tinted hand is the opponent. Never recolour either half red or green."
  - "Wordmark is Unbounded Bold, tracked −3%. Always uppercase. Never set it in the mono."
- **Conflict:** the lockup rule says Bold −3%. The stacked lockup and every kit artwork (pass header, wallet, email, social, placard) use Unbounded **SemiBold −2%** for EARNDUEL. Only the horizontal lockups use Bold −3%.

## IDENTITY: CONTRAST SYSTEM (109:2000) — FINAL
Intro 109:2004: "Lime and white are nearly the same brightness (1.15 : 1), so the two hands only separated where the background showed through the gap. On paper the white hand vanished, on lime the lime hand vanished, on video the seam filled with footage. The fix: an ink seam between the hands and an ink keyline around the disc. The mark now brings its own dark, so it holds on any background."

"After · Mono ink lime badge (now the primary mark everywhere)": the full mark at 160 on 260×220 r14 tiles. Captions are LABEL 10 ink300 plus a pill (long@0.16, r4, Geist Mono 9, long).

| Tile | Pill |
|---|---|
| INK | HOLDS |
| PAPER | HOLDS · KEYLINE 17:1 |
| LIME | HOLDS · KEYLINE 15:1 |
| SIGNAL | HOLDS · KEYLINE 10:1 |
| CAMERA | HOLDS |
| CHART | HOLDS |

Usage variants (109:2597). Caption title NAME 14 paper; description Geist 12 ink300.

| Variant | Background | Mark | Description |
|---|---|---|---|
| "Lime / white (retired)" | ink950 | full | "Every surface, every size. Lime you, white opponent, ink seam and keyline." |
| "Mono ink · primary" | volt | NB (opponent @.25) | "One-colour print, embroidery on lime or white garments, stamps." |
| "Mono white" | ink950 | volt backing, paper E, paper@.30 opponent, ink seam and keyline | "Over photos and video when colour would fight the footage." |
| "Contained badge" | violet | full | "Any colour or busy background: the keyline and backing make the mark self-contained." |
| "Small sizes (≤ 24 px)" | paper | full | "Seam scales with the mark; below 16 px use the favicon export with a 1.5 px seam." |

Rules:
- — Never remove the seam or keyline from the full-colour mark.
- — Never place the full-colour mark on lime without the keyline; use Mono ink if the keyline must go (for example in embroidery).
- — Keep clear space equal to one E knuckle (≈ ⅕ of the disc) on every side.
- — Minimum size 16 px on screen, 8 mm in print.

## IDENTITY: FINAL VERDICT (96:1698)
- Curl Clasp (11) is primary at every size, scoring 96. It tied Interlock E·D (96) and won on craft.
- 01-C Duel (93) is the E·D monogram: app-icon alt, merch, and the "bout starts" sting.
- 01-A Front guard stays as the expressive illustration for win screens and stickers (board 03 note 4:604).
- Motion: "the halves slide in from opposite edges and lock on the bell; the volt half pulses when you take the lead."

## STICKER / WIN-SCREEN ILLUSTRATION: EarnDuel/Mark/01 Guard (2:3), 240×240
- Frame clips to a circle: volt disc r120.
- Group "fists" is rotated −10° visually (Figma rot 10), frame origin (−19, 22.7). Local coords before rotation, all ink:
  - forearm −40,46 116×148 (bleeds off the disc);
  - fist top 50,46 124×48 r24;
  - thumbs 50,108 92×24 r12;
  - fist bottom 50,146 124×48 r24.
- Knuckles: 5×16 r2.5, volt, at x 104/126/148, y46 (top) and y178 (bottom).
- Rim: volt stroke 12 on the 240 circle.
- SVG group: `<g transform="translate(-19 22.7) rotate(-10)">`.
- No finished sticker sheet or win-screen artwork exists in the file. Only this component and its application swatches (7:403: 104 on paper, 64/32/24/16 on ink) exist.
- The seal (above) is the "belt / broadcast" badge in use.

## VOCABULARY (3:351, "05 — Monikers")
Table style: product term LABEL 11 ink500; fight word Geist SemiBold 20 volt; meaning Geist 13 ink300. These styles are read off the screenshot, not the node dump; rows are 1200×58 with ink700 dividers.

| Product term | Fight word | Meaning / use |
|---|---|---|
| Contest | **Bout** | A single head-to-head or room contest. |
| Session start | **The Bell** | Opening auction / first card drops. (Pass: "FIRST BELL"; email: "The bell rings at 09:35.") |
| Seat | **Corner** | Your tile in the room. "Your corner." (Email: "take your corner") |
| The room | **Ringside** | Everyone live + spectators. |
| Pass on a card | **Slip** | Boxing evade. Replaces PASS in the action bar. |
| Win streak | **Combo** | 3+ profitable fills in a row. |
| Eliminated | **Tapped out** | Grappling term for conceding — keeps the fight language consistent. (Battle card Eliminated footer.) |
| Winner | **Belt holder** | Weekly champion; gets the belt badge on their seat. (Champion pass pill, Winner battle card.) |

Rule: "Keep market verbs literal (Long, Short, Risk, Fill) — money actions must never be ambiguous. Use fight words only for the social/competitive layer."

## Screenshots saved (scratchpad/figshots/)
- Boarding pass: 45-1437, 45-1876, 45-2315.
- Digital: 46-2209, 46-2492, 46-2990, 46-3446.
- IRL: 47-3404, 47-3684, 47-3960, 47-4238, 47-4516, 47-4569, 47-5012.
- Identity: 3-54, 109-2000, 109-2597, 3-351, 7-382, 96-1698, 92-1116, 2-2.
- Not captured separately: 45:1123 and 45:1360 (visible inside 45-1437), 45:1121 (text only).
