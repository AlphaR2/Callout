# Go live V3 — producer show setup (4 steps) · spec

Figma file 0y5FgDAx9wrAQNGT4j7PGC. All frames 1920 wide, dark (page bg ink/950 assumed; frame fill ink/950). Tokens by name. Type shorthand: `Family Weight size/line-height tracking colour`.
Recurring type styles:
- **H-section**: Geist 600 16/1.3 -0.16px paper
- **Eyebrow**: Geist Mono 500 9/1.4 +0.72px UPPERCASE ink/500 (sits 2px under H-section; H+eyebrow block = 36px tall)
- **Micro label**: Geist Mono 500 8/1.4 +0.64px UPPERCASE ink/500
- **Chip / tag**: bg rgba(162,166,176,.16) (ink/300 @16%), radius 5, pad 3px 7px, Geist Mono 500 10/1.4 +0.8px UPPERCASE ink/300
- **Big number**: Geist Mono 700 26/1 -0.52px paper
- **Body**: Geist 400 12/1.5 paper
- **Segmented control**: bg ink/900, radius 10, pad 4, gap 4; items flex:1 (or hug, pad 7px 12px), radius 7, pad 8px 0; text Geist 600 12/1.3 -0.12px; selected item bg ink/700 text paper; unselected text ink/500, no bg.
- Hairlines/borders: ink/700 1px.

---------------------------------------------------------------------
## 0. HEADER (shared by all steps) — node 191:2567
Box 1920×84, flex row, align center, gap 14, pad 0 32, border-bottom 1px ink/700.
Left→right:
1. **Mark** 40×40 — EarnDuel primary mark "Curl Clasp · Mono ink": lime (volt) disc with a black "E"-shaped fist and lime-tinted opponent hand clasped, ink keyline. SVG asset (not downloadable) → use app's logo file.
2. **Title** "Go live" — Unbounded 600 26/1.1 -0.52px paper.
3. **Contest name field** 208×38: bg ink/900, 1px ink/700, radius 10, pad 8px 12px, gap 8. Text "Thursday Open #14" Geist 600 15/1.3 -0.15px paper + chip "EDIT" (chip style, 41×20).
4. **Step rail** (component 189:42845) 726×46: bg ink/900, 1px ink/700, radius 10, pad 4, gap 4, items center. 4 steps separated by chevron 4×8 (ink/500 stroke ›).
   Steps: `1 Show` · `2 Partners` [2 TO FIX] · `3 Sponsorship` [$1,500 TO GO] · `4 Pre-flight` [1 BLOCKING].
   **Step item** (189:19921): flex, gap 8, pad 7px 14px 7px 10px, radius 7.
   - number disc 22×22 radius 11: Geist Mono 500 11 centred.
     - Current: bg volt, text ink/950; item bg ink/700; label paper.
     - Todo: no fill, 1.5px border ink/500, text ink/300; label ink/300.
     - Done: disc replaced by signal check icon (22px signal circle w/ ink check); label ink/300; no badge.
   - label Geist 600 14 (line-height normal).
   - status badge: pad 2px 6px, radius 5, Geist Mono 500 8 +0.48px. Amber = work to fix: bg rgba(240,174,60,.16) text event/amber ("2 TO FIX"). Money = market/short: bg rgba(240,68,90,.16) text market/short ("$1,500 TO GO", "1 BLOCKING").
   - Description: every step clickable (not a locked wizard); only Hold to go live is gated.
5. **Funding mini-bar** 166×21 (pad-left 16, col gap 4): row gap 6 Geist Mono 500 8/1.4 +0.64 UPPER: "FUNDING" ink/500 + "$6,500 / $8,000 MIN" event/amber. Bar 150×6 bg ink/700 radius 3 overflow hidden: segment market/long 0→81.25px; amber rgba(240,174,60,.85) 81.25→118.75px (pending); min marker 2×10 paper at left 100 (top -2).
   (Values change per step: see each step.)
6. Spacer flex:1.
7. **Clock block** gap 12: text column right-aligned gap 2, Geist Mono 500 9/1.4 +0.72 UPPER: "FIRST BELL IN" ink/500 / "DOORS 09:00 · BELL 09:35 WAT" ink/300. Then **LED timer** 108×30.4: flex gap 4: four 7-segment digits 21.44×30.4 in brand/signal with glow, colon = two 3.2px squares signal radius 1, box-shadow 0 0 4.8px rgba(79,214,199,.55) (at top 8.8 / 19.2). Shows "25:37". Implement with a 7-seg font or inline SVG; digits glow signal.
8. **Close button** 38×38 bg ink/800 radius 10 pad 9, icon ✕ 20px ink/300.

---------------------------------------------------------------------
## 1. STEP 1 · SHOW — frame 191:2566, 1920×994
Regions (x,y,w,h):
- Header 0,0,1920,84
- Left column "The field" 32,108,560,462 then Start & sponsorship card 32,590,560,275
- Centre column "The format" 624,108,660,566
- Right column "Preview" 1316,108,572,420
- Footer 0,906,1920,88
Columns: gap 32 between. Column internal: flex column gap 12.

### Left column (191:2661)
**Section head** (row, space-between): "The field" / eyebrow "SEATED TRADERS · CAMERA AND MIC CHECK". Right: big number "7" + "/ 8 SEATED" (Geist Mono 500 10/1.4 +0.8 UPPER ink/500), gap 6, baseline-ish centre.

**Seat grid** 560 wide, flex-wrap gap 12, tiles 128×106.67 (4 per row, 2 rows).
- Seat tile: radius 12; bg linear-gradient(to bottom, #29264D → ink/900) (violet-tinted); seed #1 tile uses #473614 → ink/900 (amber-tinted).
  - Seed tag top-right (top 7, right 7): bg ink/950 radius 4 pad 1.4px 4.3px, Geist Mono 500 8.5/1.3 ink/300: "#1 SEED".
  - Initials centred, top 41.6: Unbounded 600 21.33/1.1 -0.43px; seed #1 event/amber, others event/violet.
  - Name bottom-left (left 8.5, top 88): Geist 600 8.5/1.3 paper.
  - Mic icon 10×10 bottom 7.8 right 8.5 (ink/300 mic glyph; muted variant for Dara = mic-off).
  - Data: #1 CW Chen · #2 AO Ada · #3 EB Eli · #4 KA Kemi · #5 GM Gus · #6 FS Fatima · #7 DN Dara (muted mic).
- **Send-a-pass tile** 128×107: bg rgba(79,214,200,.05), 1.5px dashed rgba(79,214,200,.6), radius 10, flex column centre gap 6: "+" Unbounded 600 24/1.1 signal; "Send a pass" Geist 600 12/1.3 -0.12 paper; "SEAT C-08" Geist Mono 500 8 +0.64 UPPER ink/500.

**Boarding passes row** 560×74.5: bg ink/900, radius 12, pad 10px 12px, gap 12, align centre.
- Boarding pass thumbnail 150×54.5: miniature ticket artwork (dark ticket body with lighter stub tint, 4px vertical holo-foil stripe gradient signal→violet→volt→signal at left 3, faint E watermark). Printed: "EARNDUEL · BOARDING PASS", pill "QUALIFIER INVITE" (signal bg), "FROM QLF" (Unbounded 700 13.6 paper) → arrow → "TO ARN" (signal), "QUALIFIERS · ONLINE", "THE ARENA · LAGOS", PLAYER Chen Wu, SEED #1, SEAT C-04, DATE THU 15 OCT, DOORS 09:00, FIRST BELL 09:35 WAT, "ED-TO26-QF-0001", tear-off stub with QR code, "QUARTER-FINAL SEAT", "ADMIT ONE · QUALIFIER", "15·10·26", "0001". Treat as image/asset (text is unreadably small, 1.5–3px).
- Text col flex:1 gap 2: "Boarding passes" Geist 600 13/1.3 -0.13 paper; eyebrow "8 SENT · 7 CLAIMED · 1 OPENED, NOT CLAIMED".
- Button "NUDGE" 78×41: bg ink/900, 1px ink/700, radius 8, pad 11px 18px, Geist Mono 500 12/1.4 +0.96 UPPER ink/300.

**Seating segmented** 560×40 (segmented style, 3 equal items): "From qualifiers" (selected) · "Invite only" · "Open lobby".

**Notice line** 560×38: bg rgba(240,174,60,.10), radius 10, pad 10px 12px; Body text paper: "Dara’s mic is muted. Seat C-08 is still open; the show can start with 7."

**Start & sponsorship card** (instance 195:5407, 560×275) — see §8 (variant Scheduled + Paid).

### Centre column (191:2696), 660 wide, gap 12
**Head**: "The format" / "SPIN A DRUM · CENTRE BAND IS SELECTED".

**Drum picker** 660×220: bg ink/900, 1px rgba(79,214,200,.4), radius 16, overflow hidden, position relative.
- 4 columns, x = 25 / 205 / 335 / 485 (col widths ≈180/130/150/rest). Vertical dividers 1×180 ink/700 at x 191, 321, 471, top 29.
- Column header top 13: Geist Mono 500 9/1.4 +0.72 UPPER ink/500: FORMAT · FIELD · ROUND · BREAK.
- 5 rows centred at y≈56, 90, 124, 158, 192 (34px pitch):
  - outer (rows 1,5): Geist 400 12/1.5 ink/300 opacity .2
  - near (rows 2,4): Geist 400 14/1.5 ink/300 opacity .5
  - centre (row 3, selected): Unbounded 600 20/1.1 -0.4 paper
- Selection band: left 11 top 103, 636×40, bg ink/700, 1px rgba(79,214,200,.6), radius 10 (behind the text).
- Fade masks: top band 660×40 at top 29 gradient ink/900→transparent; bottom band at top 171 transparent→ink/900.
- Values: FORMAT Duel / Room / **Bracket** / Qualifier / Sprint · FIELD 2 / 4 / **8** / 16 / 32 · ROUND 15 min / 20 min / **30 min** / 45 min / 60 min · BREAK None / 2 min / **5 min** / 8 min / 10 min.

**Run of show** (gap 10): head row space-between: "Run of show" / eyebrow "BUILT FROM THE DRUMS · 09:35 → 11:25 WAT"; right big number "110 min".
- Show timeline widget 660×48.7: bg ink/950, pad 6.6px 8.8px, col gap 5.5.
  - Top row space-between Geist Mono 500 6/1.4 +0.48 UPPER: "10:14 ET" market/short · "THE DESK IS QUIET" ink/500 · "SEMI-FINAL · 4→2 · BREAK IN 25:36" signal.
  - Track 22px tall: segments h12.1, radius 3, border-left 1.1px, pad 0 4.4, label Geist Mono 500 5.5 +0.44 UPPER:
    PRE x0 w33 (violet @.28, border violet, text paper) · QUARTER-FINAL · 8→4 x35.2 w198 (signal @.30, border signal) · BREAK x235.4 w33 (ink/800, border ink/700, text ink/500) · SEMI-FINAL · 4→2 x270.6 w198 (signal @.30) · BREAK x470.8 w33 · FINAL · 2→1 x506 w90.2 (signal @.50) · RESULT x598.4 w44 (amber @.85, text ink/950).
  - Tick ruler at top 15.4: ticks every 13.2px, 0.55px wide ink/700, major (every 5th, every 66px) 4.4 tall else 2.2.
  - Playhead 1.1×18.7 market/short at x 308, top -3.3.

**Markets** head "Markets" / "ONE CARD PER DEAL, DRAWN FROM THESE". Row gap 8:
- Venue tag: flex gap 8 centre: venue mark 18×18 radius 6 (letter Unbounded 600 13 -0.26 ink/950 centred; J on signal, P on event/amber, C on event/violet) + name Geist Mono 500 11/1.4 +0.88 UPPER paper + type Geist Mono 500 10 +0.8 UPPER ink/500.
  "JUPITER · SPOT", "PHOENIX · PERP", "CHE · FUTURE".
- Chip "+ ADD MARKET".

**House rules** head "House rules" / "LOCKED FOR EVERY EARNDUEL CONTEST". Strip 660×51: bg ink/900 radius 12 overflow hidden; 5 equal cells flex:1, border-right 1px ink/700, pad 10px 8px 10px 12px, gap 3. Label micro-label; value Geist Mono 500 13/1.3:
RANKED BY → "EarnDuel Score" volt · DRAWDOWN CAP → "15%" market/short · SPECTATOR COPY → "Same price" signal · PRIZES → "Top 40%" event/amber · ENTRY → "Free" market/long.

### Right column — Preview (191:2838), 572 wide, gap 12
**Head**: "Preview" / "HOW THE SHOW OPENS · YOUR ROOM COLOUR + SHOW STYLE".

**Preview monitor** 572×322: bg ink/950, **2px border market/long**, radius 12, overflow hidden, relative. (16:9 broadcast frame mock.)
- Program feed bg: radial-gradient(ellipse at centre, #292B30 0%, #1B1C20 50%, #0D0D0F 100%); two soft grey silhouette ellipses (head ~89px circle at 241,77; shoulders 226×179 at 173,185) in ~#2A2D33 — a placeholder presenter.
- **Round title** card at 45.7,108.4, 476.7×101.3: bg rgba(18,19,22,.96), radius 24, overflow hidden. Eyebrow "EARNDUEL · THURSDAY OPEN" Geist Mono 500 6/1.4 +0.48 UPPER signal (left 21.5, top 19). Title "QUARTER-FINAL" Unbounded 700 33.4/1 -1px paper (left 19.7, top 29.8). Meta "ROUND 1 OF 3  ·  8 → 4  ·  25 MIN  ·  PHOENIX PERP" Geist Mono 500 6.5/1.3 ink/300 (pre whitespace, top 78). Right: EarnDuel "Handshake 3 Seal · fill" illustration 77×77 at left 396 top 12 (volt ring seal with volt/white clasped hands), with a large soft signal-tinted glow ellipse 268px behind at 268,-83. Bottom accent bar 3px signal full width at top 98.3.
- **Scorebug** top-left (26.6,14.1), h≈25: bg rgba(18,19,22,.94) radius 14, shadow 0 3px 9px rgba(0,0,0,.45). Segments: volt block with 15.5px mark (pad 4.8) | col: "SEMI-FINAL · R2" Geist Mono 3.3 signal + mini LED clock "25:37" signal | 0.3px ink/700 divider | 2 rows: "01" amber, avatar 7px ink/800 "CW", "Chen", "+$2,166" market/long; "02" ink/300, "AO", "Ada", "+$1,531" market/long (text ~4px).
- **Brand bug** top-right (485,14): bg rgba(11,12,14,.6) radius 40 pad 3 4.8 3 3, gap 3.6: mark 12px + "EARNDUEL" Unbounded 600 4.8 paper / red dot + "LIVE" Geist Mono 3 market/short.
- **PVW tag** at left 8 top 293: bg market/long, radius 4, pad 2px 6px, Geist Mono 500 9/1.4 +0.72 UPPER ink/950 "PVW".
(All overlay sizes are the broadcast graphics scaled to 572px; best built as scaled DOM at 1920×1080 with transform:scale(.298), or as static image.)

**Controls row** (191:2850) flex gap 16 centre:
- Show style segmented (hug): bg ink/900 radius 10 pad 4 gap 4; items pad 7px 12px radius 7, Geist 600 12/1.3 -0.12: "Snappy" ink/500 · **"Standard"** (bg ink/700, paper) · "Cinematic" ink/500. 242×38.
- Colour swatches 154×26: 5 circles 26px, gap 6: signal (selected: 2px ring paper/offset), event/violet, event/amber, market/long, market/short.

### Footer (Step footer, 191:43724) — shared pattern
1920×88, bg ink/900, border-top 1px ink/700, flex centre gap 12, pad 0 32.
- Note: Geist Mono 500 11 +0.88 ink/500: "STEP 1 OF 4 · EVERY STEP STAYS OPEN · COME BACK ANY TIME"
- spacer flex 1
- Next button 162×40: bg signal, radius 8, pad 12px 18px, Geist Mono 500 12 +0.72 ink/950: "NEXT: PARTNERS →"

---------------------------------------------------------------------
## 8. START & SPONSORSHIP control — component set 195:5406 (used in step 1 at 32,590)
Description (Figma): "Step 1 control. Start: Instant (live when pre-flight passes) or Scheduled (date, doors, first bell). Sponsorship: Off (no sponsors, steps 2–3 skipped), Free (partners at $0, no funding gate), Paid (priced offers, funding gate). Instant + Paid needs the minimum paid first."
Card: w 560, bg ink/900, 1px ink/700, radius 12, pad 16px 18px, flex column gap 14.
- Title block gap 2: "When and sponsorship" Geist 600 16 paper; "HOW FAST THIS SHOW CAN START · WHO PAYS FOR IT" Geist Mono 500 10 +0.8 ink/500.
- **Row** (start row / sponsorship row): flex gap 12 centre. Row label w96 Geist Mono 500 10 +0.8 ink/300 ("START", "SPONSORSHIP").
- **Segmented (hug)**: bg ink/950, 1px ink/700, radius 10, pad 4, gap 4; item pad 7px 14px, radius 7, Geist 600 13; selected bg ink/700 + paper; unselected ink/300. Start: "Instant" | "Scheduled". Sponsorship: "Off" | "Free" | "Paid".
- **Schedule fields** (Scheduled only), indent pad-left 108, gap 8: each field bg ink/950, 1px ink/700, radius 8, pad 8px 12px, col gap 3; label Geist Mono 500 10 +0.8 ink/500; value Geist Mono 500 13 paper.
  DATE "Thu 15 Oct 2026" · DOORS "09:00" · FIRST BELL "09:35 WAT".
- **Detail text** (indent 108, w420): Geist 400 12.5 ink/300.
- **Note box** (full width): pad 10px 12px radius 8, Geist 400 12.5.
Order: title → start row → [Scheduled: schedule fields] / [Instant: instant detail] → sponsorship row → sponsorship detail → [note].
Instant detail (verbatim): "Goes live the moment pre-flight passes and you hold. Two-minute pre-show."
Sponsorship detail (verbatim):
- Paid: "Priced offers. Paid money must reach the $8,000 minimum before Go live."
- Free: "Partners appear at no cost. Offers go out at $0 and only need accepting; there is no funding gate."
- Off: "No sponsors on air. Partners and Sponsorship steps are skipped, and there is no funding gate."
Note box:
- Free or Off (either start): bg ink/800, text ink/300: "The producer covers IRL costs (seats, venue, prizes). Online shows cost nothing to run."
- Instant + Paid: bg rgba(240,174,60,.12), text event/amber: "Instant needs the $8,000 minimum paid first ($1,500 to go). Schedule the show, or switch sponsorship to Free or Off."
- Scheduled + Paid: no note.
Variant heights: Sched+Paid 275 · Sched+Free 341 · Sched+Off 341 · Instant+Paid/Free/Off 322.

---------------------------------------------------------------------
## Shared buttons (Button component)
- **Secondary**: bg ink/900, 1px ink/700, radius 8, pad 11px 18px; Geist Mono 500 12/1.4 +0.96 UPPER ink/300. (h≈41)
- **Primary signal gradient**: bg linear-gradient(90deg, #4FD6C7 → #9EEDD9), radius 8, pad 11px 18px, gap 8; Geist Mono 500 12/1.4 +0.96 UPPER ink/950 + arrow-right icon 16px (ink/950). (h≈39)
- **Volt**: bg brand/volt, same metrics, text ink/950 (e.g. APPROVE FOR AIR).
- Footer Back button: transparent, 1px ink/700, radius 8, pad 12px 18px, Geist Mono 500 12 +0.72 paper. Footer Next: bg signal (flat), pad 12px 18px, radius 8, Geist Mono 500 12 +0.72 ink/950.

---------------------------------------------------------------------
## 2. STEP 2 · PARTNERS — frame 191:43729, 1920×1136
Header identical to step 1 except step rail: **1 Show = Done** (signal check disc, label ink/300, no badge), **2 Partners = Current** (volt "2" disc, bg ink/700, label paper, amber badge "2 TO FIX"), 3 Sponsorship Todo "$1,500 TO GO" (short), 4 Pre-flight Todo "1 BLOCKING" (short). Funding bar same ($6,500 / $8,000 MIN).
Regions: Header 0,0,1920,84 · Partners list 32,108,660,360 · Partner assets drawer 724,108,1164,899 · Footer 0,1048,1920,88.

### Partners list (191:43796) col gap 10
- Head row (space-between, centre): "Partners on this show" / eyebrow "FROM YOUR PARTNER LIBRARY · CHECKED BEFORE AIR". Right buttons gap 8: Secondary "LIBRARY" (95×41) + Primary gradient "+ INVITE" → (125×39).
- Rows list col gap 6. **Slot row** 660×~57: bg ink/900, radius 10, pad 8px 10px 8px 12px, gap 12, align centre.
  1. Slot label col w150 gap 1: name Geist 600 12/1.3 -0.12 paper; sub Geist Mono 500 7/1.4 +0.56 UPPER ink/500 (optional).
  2. Logo well 40×40 bg ink/950 radius 10 centred venue mark 28.8px (radius 6, letter Unbounded 600 15.6). Empty slot: 1.5px dashed ink/500 border, no fill, "+" Geist 600 18 ink/300.
  3. Text col flex 1 gap 2: title Geist 600 13/1.3 -0.13 paper (Open slot: ink/300); sub Geist 400 11/1.5 ink/500.
  4. Status chip: pad 3px 7px radius 5, Geist Mono 500 8/1.4 +0.64 UPPER. Tints: neutral ink/300@16% text ink/300; ready long@16% text market/long; amber@16% text amber; violet@16% text violet.
  5. Button.
  Rows (verbatim):
  a. "Presented by" / "SCOREBUG TAB · STRIP END" · [+] · "Open slot" / "Invite a headline sponsor or leave unsold" · chip neutral "UNSOLD" · Primary "INVITE →"
  b. "Partner strip" / "4 ROTATING SLOTS" · J(signal) · "Jupiter" / "Mark, dark logo, colour" · chip long "ON AIR-READY" · Secondary "REPLACE"
  c. **selected row**: border 1px rgba(240,174,60,.5). "Partner strip" · P(amber) · "Phoenix" / "Light-background logo missing" · chip amber "4 / 5 ASSETS" · Primary "UPLOAD →"
  d. "Partner strip" · C(violet) · "Che" / "Uploaded by partner · awaiting your approval" · chip violet "REVIEW" · Secondary "REVIEW"
  e. "Copy lower third" / "“COPY AT HIS PRICE” BY…" · J · "Jupiter" / "Uses the dark logo + brand colour" · chip long "READY" · Secondary "PREVIEW"

### Partner assets drawer (191:43863) 1164×899
bg ink/900, 1px ink/700, radius 16, pad 24px 28px, col gap 18.
- **Head** gap 12 centre: venue mark 43.2 (amber, "P" Unbounded 600 23.4) · col gap 3: "Phoenix" Unbounded 600 24/1.1 -0.48 paper; eyebrow "PARTNER · PERP VENUE · PARTNER STRIP SLOT 2" · chip amber (9px text, +0.72) "4 / 5 ASSETS".
- **Tabs** (segmented, full width, 4 equal): bg ink/950 radius 10 pad 4 gap 4; item pad 8px 0 radius 7, Geist 600 13/1.3 -0.13. "Assets" (selected bg ink/700 paper) · "Placements" · "Invite & access" · "History" (ink/500).
- Eyebrow "ASSETS · SVG OR TRANSPARENT PNG · UPLOADED ONCE, USED ON EVERY SHOW".
- **Asset cards** flex-wrap gap 12, card w244: bg ink/950, 1px ink/700, radius 12, pad 10px 10px 12px, col gap 8. Well 224×110 radius 8 centred content. Footer row space-between: title Geist 600 13/1.3 paper + sub Geist Mono 500 8 +0.64 UPPER ink/500; status chip (9px): ✓ = bg market/long text ink/950; MISSING = amber tint; OPTIONAL = neutral tint.
  1. "Square mark" / "USED IN THE STRIP · 1:1 SVG" ✓ — well ink/800, 72px amber P mark (letter 39px).
  2. "Logo · dark backgrounds" / "STREAM, STRIP, LOWER THIRDS" ✓ — well ink/950: 38.4 P mark + "PHOENIX" Unbounded 600 22 paper, gap 8.
  3. "Logo · light backgrounds" / "BOARDING PASS, PRINT, EMAIL" MISSING — card border 1.5px dashed rgba(240,174,60,.8); well bg paper; centred col gap 4 ink/500: "↑" Unbounded 600 24, "Drop SVG or PNG here" Geist 600 12, "or ask Phoenix to upload" Geist Mono 500 8 +0.64 UPPER.
  4. "Brand colour" / "EDGE ACCENT ON THEIR SLOTS" ✓ — well ink/800: 64px amber square radius 12 + col (pl 12, gap 2): "#F0AE3C" Geist Mono 500 14 paper, "CONTRAST 9.6 : 1 ON INK" Geist Mono 8 +0.64 market/long.
  5. "Wordmark" / "TEXT-ONLY FALLBACK" ✓ — well ink/950: "PHOENIX" Unbounded 600 26 -0.52 paper.
  6. "Sting · 3 s" / "OPTIONAL · MP4 OR LOTTIE · PLAYS ON THEIR ALERT" OPTIONAL — well ink/950: "▶" Unbounded 22 + "Drop a 3 s sting" Geist 600 12, ink/500.
- Eyebrow "HOW PHOENIX WILL LOOK ON AIR · LIVE PREVIEW".
- **Live preview** col gap 10:
  - Partner strip mock 764×34 bg ink/950 radius 8 overflow hidden; inner strip h32 bg rgba(18,19,22,.97): volt tab "PARTNERS" (Geist Mono 7.4 ink/950, pad 0 12.4) then items separated by 0.6px ink/700, pad 0 13.6, gap 6.2: mark 16px + name Geist 600 9.9 paper + pair Geist Mono 6.8 ink/300 + price Geist Mono 8.7 paper + change (▲ long / ▼ short). Items: Jupiter JUP/USDC 0.8730 ▼ 1.2% · Phoenix PHX-PERP 5,641.00 ▲ 0.6% · Che CHE-FUT 12.84 ▼ 0.3% · Jupiter SOL/USDC 148.22 ▲ 2.4% (clipped).
  - Row gap 12: **Sponsor tab** (under scorebug): bg rgba(11,12,14,.9), 1px ink/700, radius 0 0 10 10, pad 6px 14px, gap 10: "PRESENTED BY" Geist Mono 10 +0.8 ink/500 + dashed-ink/500 box radius 5 pad 4px 14px "PHOENIX" amber.
    **Lower third / Copy CTA**: bg rgba(18,19,22,.95) radius 14, overflow hidden: 4px market/short left bar; col pad 8px 12px 8px 11px gap 3: "COPY AT HIS PRICE · PRESENTED BY PHOENIX" Geist Mono 5.5 +0.44 short; "Chen shorts JUP/USDC" Unbounded 600 16 -0.32 paper; "From $10 · first $10 on us · capacity 62% used" Geist Mono 7 ink/300; then ink/950 cell pad 6 with 45px QR placeholder (paper bg radius 16, ink modules, EarnDuel mark centre).
- **Check chips** wrap gap 6 (chip 9px): long-tint "✓ CONTRAST ON INK 9.6:1", "✓ LEGIBLE AT 24 PX", "✓ INSIDE TITLE-SAFE", "✓ TRANSPARENT BACKGROUND"; amber-tint "• LIGHT LOGO MISSING · PRINT AND EMAIL WILL USE THE WORDMARK".
- **Ask box**: bg ink/950, 1px ink/700, radius 12, pad 12px 14px, gap 10 centre: col flex1 "Ask Phoenix to upload it" Geist 600 13 paper / "They get a private upload link for their brand team. You approve before anything airs." Geist 400 11/1.5 ink/500 (w360); input 118×36 bg ink/900 1px ink/700 radius 8 pad 8px 10px placeholder "brand team email" Geist 400 12 ink/500; Primary gradient "SEND LINK →".
- **Action row** gap 10: eyebrow flex1 "Saved to your partner library · reusable on every show" (uppercase via CSS → renders "SAVED TO YOUR PARTNER LIBRARY · REUSABLE ON EVERY SHOW"); Secondary "SAVE DRAFT"; Volt "APPROVE FOR AIR".

### Footer
"STEP 2 OF 4 · PARTNERS AND ASSETS ARE SAVED TO YOUR LIBRARY" · Back "← BACK: SHOW" (133×42) · gap 12 · Next "NEXT: SPONSORSHIP →" (186×40).

---------------------------------------------------------------------
## 3. STEP 3 · SPONSORSHIP — frame 191:44356, 1920×1401
Header: step rail 1 Show Done (check), 2 Partners Todo w/ amber "2 TO FIX", **3 Sponsorship Current** (volt "3", ink/700 bg, badge short "$1,500 TO GO"), 4 Pre-flight Todo "1 BLOCKING". Funding bar unchanged.
Regions: Header 0,0,1920,84 · Sponsorship drawer 32,108,1224,1165 · Partner-view label 1288,112 · Partner view card 1288,136,600,910 · Footer 0,1313,1920,88.

### Sponsorship drawer (191:44422)
bg ink/900, 1px ink/700, radius 16, pad 24px 28px, col gap 16. Inner width 1166.
1. Title: "Sponsorship" Unbounded 600 24/1.1 -0.48 paper; eyebrow (gap 3) "THURSDAY OPEN #14 · IRL · THE ARENA, LAGOS".
2. **Funding milestone** (full width; see §9).
3. **Cost cards** row gap 8, 4 × flex:1 (285.5×78): bg ink/950 radius 10 pad 10px 12px col gap 3. Title Geist 600 13/1.3 paper; sub Geist 400 11/1.5 ink/500; row gap 6: amount Geist Mono 500 14/1.3 paper + chip (8px).
   - "IRL seats" / "8 × $600 travel + stay" / "$4,800" chip long "COVERED"
   - "Venue + production" / "Arena, cameras, crew" / "$3,200" chip amber "PART-COVERED"
   - "Prize pool" / "Top 40% of copiers + traders" / "$2,500" chip neutral "OPEN"
   - "Contingency" / "Delays, extra travel" / "$1,500" chip neutral "OPEN"
4. **Offers head** (space-between): "Offers" / eyebrow "SENT LIKE BOARDING PASSES · PARTNERS ACCEPT AND PAY FROM THE OFFER"; Primary gradient "+ NEW OFFER →" (149×39).
5. **Offer rows** col gap 6. Row 1166×61: bg ink/950, radius 10, pad 10px 10px 10px 12px, gap 12, centre.
   - Logo well 38×38 bg ink/800 radius 9 with venue mark 26.4 (letter 14.3). Unassigned: 1.5px dashed ink/500, "?" Geist 600 14 ink/500, no fill.
   - Text col w250 gap 3: row gap 6 [placement chip 8px, signal tint (rgba(79,214,200,.16) text signal); SEAT SPONSOR uses volt tint rgba(215,240,74,.16) text volt] + partner Geist 600 13 paper (Unassigned: ink/500); sub Geist 400 11/1.5 ink/500.
   - Price pill: pad 6px 8px 6px 10px, radius 8, gap 6. Locked: bg ink/900 1px ink/700, Geist Mono 500 15/1.3 ink/300 + "🔒" 11px. Editable: bg ink/800, 1px rgba(79,214,200,.6), text paper + "✎" signal.
   - Progress flex 1, gap 3: 5 pills 26×6 radius 3 (filled colour vs ink/700) + status Geist Mono 500 8 +0.64 UPPER.
   - Button.
   Rows verbatim:
   a. J · HEADLINE · Jupiter · "Scorebug tab, strip end, all clips" · $5,000 🔒 · 5/5 long "PAID" (long) · Secondary "RECEIPT"
   b. C · PARTNER STRIP · Che · "Rotating strip, 4 slots" · $1,500 🔒 · 5/5 long "PAID" · Secondary "RECEIPT"
   c. **highlight** border 1px rgba(240,174,60,.6): P · COPY LOWER THIRD · Phoenix · "Every copy CTA on air + share cards" · $3,000 🔒 · 4/5 amber "ACCEPTED" (amber) · Volt "NUDGE TO PAY"
   d. C · SEAT SPONSOR (volt chip) · Che · "Desk panel, boarding pass, placard" · $1,200 ✎ · 3/5 signal "VIEWED" (ink/300) · Secondary "REVISE · NUDGE"
   e. J · BREAK SLATE · Jupiter · "Full-screen during breaks" · $800 ✎ · 2/5 signal "SENT" · Secondary "REVISE · RESEND"
   f. ? · PRIZE POOL · Unassigned · "Named prizes, champion moment" · $2,500 ✎ · 1/5 signal "DRAFT" · Primary gradient "SEND →"
6. **Price note**: bg ink/950 radius 8 pad 8px 12px; Geist 400 12/1.5 ink/300: "✎ Prices are editable until an offer is accepted. Editing a sent offer sends the partner a revised nudge. Accepted and paid prices lock (🔒)."
7. **New offer composer** 1166×256: bg ink/950, 1px rgba(79,214,200,.5), radius 14, pad 14px 16px 16px, col gap 12.
   - "New offer · Seat sponsor" Geist 600 15/1.3 -0.15 paper.
   - Placement pills wrap gap 6: pad 6px 10px radius 14, bg ink/900 1px ink/700, Geist 400 12/1.5 ink/300. Selected: bg rgba(79,214,200,.16), 1px signal, text signal. "Headline" · "Partner strip" · "Copy lower third" · **"Seat sponsor"** · "Break slate" · "Clip end card" · "Prize pool".
   - Fields row gap 10: each col gap 4, label micro-label (8px ink/500), input bg ink/900 1px ink/700 radius 8 pad 8px 10px, Geist Mono 500 13/1.3.
     PARTNER (flex 1): "Choose from library ▾" ink/300 · SEAT (54w): "C-08" paper · PRICE (114w): border rgba(79,214,200,.7), "$1,200" volt; helper "SUGGESTED $900–$1,500" Geist Mono 8 +0.64 signal · EXPIRES (100w): "Mon 12 Oct" paper.
   - Includes chips gap 6 (long tint, 9px): "✓ DESK PANEL" "✓ BOARDING PASS" "✓ SEAT PLACARD" "✓ LOWER THIRD CREDIT".
   - Bottom row gap 8: Geist 400 12/1.5 ink/500 flex 1: "Funds one IRL seat. Price suggested from pulling power: 2.4k live, 180k clip views, seat C-08 unseeded. Edit freely until accepted." · Secondary "PREVIEW OFFER" · Volt "SEND OFFER".

### Partner view (right)
Label at 1288,112: Geist Mono 500 ~10 +0.8 UPPER ink/500 "PARTNER VIEW · WHAT PHOENIX RECEIVES". Card = Sponsorship offer (§10) at 1288,136, 600 wide.

### Footer
"STEP 3 OF 4 · PRICES STAY EDITABLE UNTIL A PARTNER ACCEPTS" · Back "← BACK: PARTNERS" (164×42) · Next "NEXT: PRE-FLIGHT →" (178×40).

---------------------------------------------------------------------
## 10. SPONSORSHIP OFFER (partner view) — 142:19052 / instance 191:44667, 600×910
Card bg ink/950, 1px ink/700, radius 18, overflow hidden, col.
- Top bar: bg ink/900, pad 18px 24px, gap 10 centre: mark 30px; "EARNDUEL" Unbounded 600 16 -0.32 paper; spacer; "SPONSORSHIP OFFER" Geist Mono 500 10 +0.8 signal.
- Rule 4px: linear-gradient(90deg, #4FD6C7, #8F7DF7 50%, #D6F04A).
- Body pad 24, col gap 16:
  - Row gap 10: venue mark 33.6 amber "P" + "For Phoenix" Geist 600 14 ink/300.
  - H: "Present the copy button at Thursday Open #14" Unbounded 600 28/1.1 -0.56 paper (w552, 2 lines).
  - Lede Geist 400 14/1.5 ink/300: "Every time a viewer copies a trader on air, the call-to-action carries your name. Thursday 15 October 2026 · IRL at The Arena, Lagos · live on stream."
  - Preview 552×170: bg ink/950, 1px ink/700, radius 12, overflow hidden; program feed gradient #121417→#0A0B0D with faint rising candlestick chart (long/short candles, low opacity) behind; Copy CTA lower third at left 15 top 84 (scaled 1.24×: eyebrow 6.8px short "COPY AT HIS PRICE · PRESENTED BY PHOENIX", "Chen shorts JUP/USDC" Unbounded 600 19.8, "From $10 · first $10 on us · capacity 62% used" Geist Mono 8.7 ink/300, 4px short left bar, QR 55.8px).
  - Included col gap 6: eyebrow "WHAT’S INCLUDED"; 4 lines Geist 400 13/1.5 paper (pre-wrap, two spaces after ✓):
    "✓  Your name on every “Copy at his price” lower third on air" / "✓  Your mark on share cards when viewers close a copied trade" / "✓  A credit on the clips cut from copy waves" / "✓  Placement report after the show: impressions, copies, clicks"
  - Stats row gap 8, 3×flex1: bg ink/900 radius 10 pad 10px 12px gap 2; label Geist Mono 8 +0.64 UPPER ink/500; value Geist Mono 500 18/1.3 paper: LIVE VIEWERS 2,400 · COPIERS LAST SHOW 918 · CLIP VIEWS 180k.
  - Footnote micro-label: "Estimates from Thursday Open #13. Final numbers in your placement report." (uppercased)
  - Price box: bg ink/900, 1px rgba(215,240,74,.5), radius 12, pad 14px 16px, gap 12: left col — "PRICE" (9px eyebrow), "$3,000" Geist Mono 700 30/1 -0.6 paper, "Offer expires Mon 12 October" Geist 400 12 ink/500; right col (align end, gap 6) — "PAY BY" micro-label + chips (bg rgba(243,243,238,.16) text paper 9px): CARD · BANK TRANSFER · USDC.
  - Buttons gap 10: Volt flex 1 centred "ACCEPT & PAY $3,000" · Secondary "ASK A QUESTION" · Secondary "DECLINE".
  - Fine print Geist 400 12/1.5 ink/500: "Accepting reserves the slot; the placement airs once payment clears and your assets are approved."
- Frame 142:19052 (1344×1006, bg ink/950 radius ~24, pad 48, gap 48) shows two states side by side:
  - **Offer** (above).
  - **Accepted** (142:19532): H "You’re presenting the copy button"; price box bg rgba(240,174,60,.08-.1) with 1px rgba(240,174,60,.5) border; label "ACCEPTED · PAYMENT DUE" amber; "$3,000"; "Pay by Tue 13 October to keep the slot"; PAY BY chips same. Buttons: Volt "PAY $3,000 NOW" (356w) + Secondary "UPLOAD YOUR ASSETS" (184w). Fine print: "Your assets: 4 of 5 uploaded. Add your light-background logo so print and email use it."

---------------------------------------------------------------------
## 9. FUNDING MILESTONE — component 139:18220 (572×193; stretches full width in step 3)
Card: bg ink/900, 1px rgba(240,174,60,.5), radius 14, pad 12px 14px 14px, col gap 10.
- Head row space-between: "Show funding" Geist 600 15/1.3 -0.15 paper / micro-label "PAID MONEY UNLOCKS THE SHOW · IRL SEATS NEED THE FULL GOAL". Right (align end, gap 4): "$6,500" Geist Mono 700 24/1 -0.48 market/long + "/ $12,000 PAID" Geist Mono 500 9 +0.72 UPPER ink/500.
- Bar block 544×34 (relative): track top 10, h14, radius 7, ink/700. Paid fill market/long 0→294.67 (radius 7 left). Accepted amber rgba(240,174,60,.85) 294.67→430.67. Offers-out: 1.5px dashed rgba(79,214,200,.8) box 430.67→521.33. Min marker 2×26 paper at x361.67 top 4, label "MIN TO RUN $8,000" (Geist Mono 8 +0.64 paper) at x316.67 top -8. Goal marker 2×26 volt at x542, label "FULL IRL $12,000" volt at x457 top -8. (Scale: 544px = $12,000.)
- Legend row gap 14; each gap 6: swatch 12×8 radius 2 + Geist 400 11/1.5 ink/300: [long] "Paid $6,500" · [amber] "Accepted, awaiting payment $3,000" · [1.5px dashed signal] "Offers out $2,000".
- Callout: bg rgba(240,174,60,.10), radius 8, pad 8px 10px, gap 8: Geist 400 12/1.5 paper flex 1 "$1,500 more paid unlocks Go live. Phoenix’s accepted $3,000 clears it once paid." + amber chip (9px) "OPEN SPONSORSHIP".

---------------------------------------------------------------------
## 3b. STEP 3 · FREE SPONSORSHIP variant — frame 195:45112, 1920×1197
Same layout as step 3; differences:
- **Header**: funding mini-bar hidden (spacer grows). Step rail 758 wide: 1 Show Done · 2 Partners Todo amber "2 TO FIX" · **3 Sponsorship Current** amber badge "FREE · 2 TO ACCEPT" · 4 Pre-flight Todo amber "2 TO CHECK". (No market/short badges: money not involved.)
- Drawer 1224×961. Funding milestone + cost cards hidden; replaced by **Free sponsorship note** (1166×66): bg rgba(79,214,200,.10), 1px rgba(79,214,200,.4), radius 10, pad 14px 16px; Geist 400 13.5 paper: "Free sponsorship: partners appear at no cost, so offers only need accepting and there is no funding gate. The producer covers the IRL costs ($12,000). Switch to Paid at any time before the bell."
- Offers eyebrow: "SENT LIKE BOARDING PASSES · PARTNERS ACCEPT FROM THE OFFER · NOTHING IS CHARGED". Button "+ NEW OFFER →".
- Offer rows: price pill shows "Free" (56w), lock/✎ glyph hidden. Rows 1–3 pill locked style (ink/900 bg, ink/700 border, ink/300 text); rows 4–6 editable (signal border, paper text). Progress pills all **signal** colour; status labels signal for ACCEPTED.
  a. HEADLINE Jupiter · Free · 5/5 "ACCEPTED" · Secondary "VIEW" (70w)
  b. PARTNER STRIP Che · Free · 5/5 "ACCEPTED" · Secondary "VIEW"
  c. (amber border highlight) COPY LOWER THIRD Phoenix · Free · 4/5 "ACCEPTED" · Volt "REVIEW ASSETS" (142w)
  d. SEAT SPONSOR Che · Free · 3/5 "VIEWED" · "REVISE · NUDGE"
  e. BREAK SLATE Jupiter · Free · 2/5 "SENT" · "REVISE · RESEND"
  f. PRIZE POOL Unassigned · Free · 1/5 "DRAFT" · "SEND →"
- Note line: "Free offers still reserve a slot: a partner accepts, uploads assets, and appears on air. Nothing is charged."
- Composer: PRICE field value "Free" (volt, signal border, 119w), helper "FREE · NO PAYMENT STEP" (signal). Body text: "Credits the partner on one IRL seat. Free placement: the partner accepts and uploads; no payment step." Buttons PREVIEW OFFER / SEND OFFER.
- Partner view card: top-right label "FREE PLACEMENT" (signal) instead of SPONSORSHIP OFFER; price box "PRICE" / "Free" (Geist Mono 700 30) / "Offer expires Mon 12 October"; PAY BY group hidden. Buttons: Volt "ACCEPT" (283w, centred) · "ASK A QUESTION" · "DECLINE". Fine print: "Accepting reserves the slot; no payment is taken. Upload your logo and it airs once approved."
- Footer note: "STEP 3 OF 4 · FREE SPONSORSHIP · OFFERS ONLY NEED ACCEPTING"; Back "← BACK: PARTNERS"; Next "NEXT: PRE-FLIGHT →".

---------------------------------------------------------------------
## 4. STEP 4 · PRE-FLIGHT — frame 191:45238, 1920×656
(Figma API rate limit hit before get_design_context on this frame; values below come from metadata geometry + screenshot, styles inferred from matching components already specced.)
Header: step rail 1 Show Done · 2 Partners Todo "2 TO FIX" (amber) · 3 Sponsorship Todo "$1,500 TO GO" (short) · **4 Pre-flight Current** "1 BLOCKING" (short). Funding mini-bar shown.
Regions: Header 0,0,1920,84 · Preview column 32,108,572,420 · Pre-flight column 636,108,660,350 · Funding column 1316,108,572,269 · Footer 0,568,1920,88.
- **Preview column**: identical to step 1 right column (head, 572×322 monitor with PVW, Snappy/Standard/Cinematic + swatches), just moved to the left.
- **Pre-flight column** (660): head "Pre-flight" / eyebrow "EVERYTHING THE SHOW NEEDS BEFORE THE BELL". Checklist rows 660×36, gap 12 (48px pitch): bg ink/900, radius 8 (approx), pad 0 10, centre.
  - Status square 20×20 radius 5: done = bg market/long with ink/950 "✓" (Geist Mono ~10); pending = bg event/amber with ink/950 "•".
  - Label (x40, gap 10) Geist 400 ~13 paper.
  - Right chip (9px style): READY = long tint/long text; CHECK = amber tint/amber text; BLOCKING = short tint rgba(240,68,90,.16)/market/short text.
  Rows verbatim:
  • "Funding · $6,500 of $8,000 minimum paid" — BLOCKING (amber square)
  ✓ "Cameras · 7 of 7 live" — READY
  • "Mics · 6 of 7 (Dara muted)" — CHECK
  ✓ "Markets · 3 venues streaming prices" — READY
  • "Partners · Phoenix light logo missing · Che awaiting approval" — CHECK
  ✓ "Clip desk · buffer recording" — READY
  - Footnote (top 336) Geist Mono 500 ~10 +0.8 UPPER ink/500: "ANYTHING NOT READY LINKS BACK TO ITS STEP · THE RAIL BADGES SHOW WHERE".
- **Funding column** (572): Funding milestone (§9, 572×193) then gap 16 → **Hold to go live** button 572×60, **disabled state**: bg ink/900, 1px ink/700, radius 12; dot 12px ink/500 at x24; "Hold to go live" Geist 600 ~18 ink/500 (x46); right "UNLOCKS AT $8,000 PAID" Geist Mono 500 9 +0.72 ink/500. A hidden 171.6×60 rectangle exists (the hold-progress fill, 30% width when shown — implement as a left fill growing while held; colour not recoverable, likely volt/signal).
- **Footer**: note "STEP 4 OF 4 · HOLD TO GO LIVE UNLOCKS AT $8,000 PAID"; only Back button "← BACK: SPONSORSHIP" (188×42); no Next.

---------------------------------------------------------------------
## 5. QUICK GAME (Instant, sponsorship off) — 195:5439
NOT EXTRACTED: Figma MCP seat hit its tool-call limit before this node could be read. Expected per the Start & sponsorship rules (§8, Instant+Off): no sponsors, Partners and Sponsorship steps skipped, no funding gate (so header funding bar hidden, rail badges not money-related), Instant start ("Goes live the moment pre-flight passes and you hold. Two-minute pre-show."). Re-run get_metadata/get_screenshot on 195:5439 once the limit resets to confirm layout.

---------------------------------------------------------------------
## Screenshots (local PNGs)
- Step 1 Show (191:2566): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553732731-ob9cyw.png
- Step 1 preview monitor detail (191:2843): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553817640-0zbdlf.png
- Start & sponsorship, 6 variants (195:5406): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553849688-falvhl.png
- Step 2 Partners (191:43729): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553871904-68yr8n.png
- Step 3 Sponsorship (191:44356): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790553939252-9kikb5.png
- Sponsorship offer, offer + accepted (142:19052): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554013572-csk8az.png
- Step 3 Free sponsorship (195:45112): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554030308-ctb3pa.png
- Step 4 Pre-flight (191:45238): /root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/tool-results/mcp-Figma-blob-1790554045795-a07ef6.png
- Crops: scratchpad/v5/pf_crop.png (pre-flight list + funding + hold), free_rail.png (free-variant step rail), free_rows.png
- Not captured: Quick game 195:5439, Funding milestone 139:18220 standalone (visible inside step 3/4 shots).
