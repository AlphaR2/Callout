# How it works: flows

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

## Contest lifecycle

States: Draft → Funding → Seating → Pre-flight → Live → Settled

1. Producer creates the contest in Go live: format, field, round, break, markets, colour, show style.
2. Sponsorship offers go out; paid money must reach the minimum to run.
3. Boarding passes go to qualifiers; seats fill as passes are claimed.
4. Pre-flight checks funding, cameras, mics, markets, partners and the clip buffer.
5. Hold to go live starts the pre-show; the run of show plays: intro, rounds, breaks, final, results.
6. Settlement pays prizes, schedules leader payouts and sends partner placement reports.

## Trade card

States: Sealed → Tearing → Exposed → Filled · Passed · Expired

1. A card is dealt to a contestant with an expiry countdown.
2. The contestant tears it open (drag or tap) to expose pair, side, levels and voice note.
3. They pass (Slip) or take the side with a risk set on the slider.
4. The consent sheet shows worst and best case; a hold confirms the trade.
5. The pooled order fills; the card stamps Filled, Passed or Expired.

## Copy a trade

States: Idle → Following → Setup → Copying → Paused → Ended

1. Viewer follows a trader to receive signals; no money moves.
2. Copy opens the sheet: this trade, auto-copy the round, or a basket.
3. Risk is set in dollars from $10; auto-copy requires a round loss cap.
4. A hold joins the trader’s pooled order; everyone fills at one price.
5. Exits mirror the trader; capacity caps copied size per card.
6. Auto-stops when the trader is tapped out, the bell rings or the loss cap is hit; a receipt lists every fill.

## Scoring and ranking

States: Live → Final

1. Every fill updates return, max drawdown and record.
2. EarnDuel Score = return ÷ max drawdown, scaled 0–100.
3. Standings, scorebug, leaderboard and sources bar sort by score.
4. Breaching the 15% drawdown cap taps a trader out.
5. Prizes go to the top 40% by score.

## Broadcast control

States: Off → Preview → On air → Auto

1. The program feed (L0) sits under five overlay layers.
2. The sources bar picks cameras by score; Take cuts, Auto transitions.
3. Each layer icon in the bottom nav opens a cryptex picker: Graphic, Size, Position.
4. L2 and L3 toggle directly; L4 arms to preview first; L5 runs from the automatic queue.
5. Traffic rules: one L5 at a time, L4 hides L3, lower thirds replace rather than stack.

## Motion

States: Layer default → Show style → Override → Preview → Fire

1. Every graphic inherits its layer preset (L2 Rise, L3 Slide, L4 Lock, L5 Punch, cards Tear).
2. The producer sets the show style once; one variable mode re-times every duration.
3. Any graphic can override In, Out and Speed.
4. Preview on PVW, then take to program; Out plays at the hold time or on cue.
5. Reduced motion replaces every preset with a 120 ms fade.

## Clip factory

States: Buffer → Detect → Assemble → Reframe → Review → Publish → Measure

1. Every source records into a rolling 120-second buffer.
2. Game events, the Clip hotkey or a chat spike create a scored moment.
3. Auto in/out at −8 s to +6 s, with captions and an end card.
4. Reframed into 16:9, 9:16, 1:1, 4:5 and watch; graphics re-stack, never crop.
5. The clipper approves; integrity checks for copier data and disclaimers.
6. Publishes to social and the in-app feed within 60 seconds, with a copy link.
7. Views, shares and copies per clip feed the moment score.

## Partners and sponsorship

States: Draft → Sent → Viewed → Accepted → Paid

1. Partners live in a library; assets are uploaded once and reused on every show.
2. Asset checks: contrast, 24 px legibility, title-safe, transparent background.
3. Partners can upload through a private link; the producer approves before air.
4. Offers are priced packages; prices are editable until accepted, then lock.
5. Editing a sent offer sends a revised nudge; accepted offers are paid by card, bank or USDC.
6. Paid totals update the funding milestone in Go live.

## Go live steps

States: 1 Show → 2 Partners → 3 Sponsorship → 4 Pre-flight → Live

1. Go live opens on step 1: field, seating, format, run of show, markets, rules, preview.
2. Step 1 also sets Start (Instant or Scheduled) and Sponsorship (Off, Free or Paid).
3. Off skips steps 2 and 3; Free keeps them but offers are $0 and there is no funding gate; Paid adds the funding gate.
4. Instant with Paid sponsorship is allowed only once the minimum is paid; otherwise schedule it or switch to Free or Off.
5. Step 2 assigns partners from the library and checks their assets for air.
6. Step 3 prices and sends sponsorship offers; paid money fills the funding bar.
7. Step 4 runs pre-flight; anything not ready points back to its step.
8. The rail shows done, waiting or blocked per step; every step stays clickable because offers take days.
9. Only Hold to go live is gated: paid funding at the minimum and every pre-flight item ready or waived.

## Invites and IRL

States: Issued → Opened → Claimed → Checked in

1. A boarding pass is issued per seat with a serial and QR.
2. It is delivered by email, wallet pass and share cards.
3. The trader claims the seat before the deadline or it goes to the next seed.
4. On the day, the QR checks them in; credentials and placards are printed from the same data.

## Leader economics

States: Pending → Payable → Paid → Reversed

1. A leader earns 10% of copiers’ realized profit.
2. Payouts hold for 30 days and reverse if copiers give the profit back.
3. The ladder (Cadet, Contender, Champion) raises capacity and visibility.
4. Champions stay copyable in the Hall of champions.

## Thumbnail automation

States: Moment → Archetype → Hero frame → Fill → Render → Check → Ship

1. A moment is approved in the Clip desk.
2. The event kind picks one of eight archetypes.
3. The best face frame within ±3 s is picked from the camera buffer.
4. Name, number, pair, stage and rank fill the text slots from event data.
5. Four formats × three variants are rendered from the Figma templates.
6. 120 px OCR, contrast ≥ 4.5:1, safe zones and data match must pass.
7. Uploaded with the clip; Test & Compare picks the winner; weights update weekly.
