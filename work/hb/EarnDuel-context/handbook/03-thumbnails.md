# Thumbnails

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

## The fight poster: one face, one number, three words

Every clip ships with its own thumbnail and cover, generated from what actually happened in the bout. Eight archetypes cover every game event, in four formats, built only from the design system. Three variants per clip go to YouTube’s Test & Compare.

### Eight archetypes · 16:9

Previews rebuilt from the tokens; the originals are the Thumbnail/16:9 set ([176:2998](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2998)). Faces are placeholder silhouettes; production uses the trader’s real camera frame.

### What the research says

-   **Watch time decides.** YouTube’s Test & Compare picks the winner by watch time per impression, not clicks, so misleading thumbnails lose.
-   **Faces and contrast.** 80% of the top 50 breakout videos show a face; 89% use a face or high-contrast colour.
-   **Few words.** Winning thumbnails with text use about five words at most; most use two to four.
-   **Small first.** It must read at ~120 px wide, the mobile search size.
-   **Emotion in the image.** Strong sentiment in the picture lifts views; strong sentiment in caption text lowers them (16,215 videos).
-   **Vertical UI.** Covers lose the top ~130 px and bottom ~250–320 px to app UI; profile grids crop to the centre.

### Eight rules

1.  **One hero:** the highest-emotion frame of one trader; two only for Versus.
2.  **One number:** Geist Mono Bold; green or red only for money, lime for ranks and counts.
3.  **Three words:** Unbounded uppercase; adds what the title leaves out.
4.  **True to the event:** every name and number comes from the event record.
5.  **Contrast first:** ink field, one lit accent, hero rim-lit in the room colour.
6.  **Same anchor:** the mark top-left, same size, every time.
7.  **Keep clear:** YouTube’s duration corner and vertical app UI zones.
8.  **Three variants:** face-led, number-led, duel-led.

### Event → archetype → copy formula

| Game event | Archetype | Hero | Number | Headline formula | Example |
| --- | --- | --- | --- | --- | --- |
| big\_fill · take hit | The Number | Trader, peak joy | +$X | ONE CARD · IN {N} MIN | +$2,166 · ONE CARD |
| stop\_hit · tapped\_out | Wipeout | Trader, hands on head | −X% | TAPPED OUT | −11% · TAPPED OUT |
| lead\_change | Takeover | New leader | #1 | TAKEOVER | #1 · TAKEOVER |
| round\_start · final | Versus | Both traders | VS | {A} VS {B} · {STAGE} | CHEN VS ADA · THE FINAL |
| card\_torn (conviction ≥ 50) | The Card | Trader + torn card | — | {SIDE} {PAIR} | SHORT JUP |
| copy\_wave | The Crowd | Leader + avatar stack | {N} | COPIED | 312 · COPIED |
| champion | Belt | Champion + seal | record | BELT HOLDER | 3–0 · BELT HOLDER |
| full episode | Recap | Lineup, winner lit | #{N} | {SHOW} | THURSDAY OPEN #14 |

### Formats and safe zones

-   **16:9 · 1280 × 720** YouTube, X, VOD; keep the bottom-right 220 × 120 clear for the duration badge.
-   **9:16 · 1080 × 1920** Shorts, TikTok, Reels cover; clear top 130 and bottom 320; claim inside the centre 3:4 crop; also burned in as the clip’s first frame.
-   **1:1 · 1080 × 1080** feeds, in-app signals, X.
-   **4:5 · 1080 × 1350** Instagram feed; 90 px top and bottom margin.

### Automation, event to published poster

1.  A moment is approved in the Clip desk.
2.  The event kind picks the archetype.
3.  The hero frame is chosen from the trader’s camera buffer (±3 s): face found, eyes open, sharp, highest emotion.
4.  Name, number, pair, stage and rank fill the text slots from event data.
5.  4 formats × 3 variants are rendered.
6.  Checks: 120 px downscale and OCR, number contrast ≥ 4.5:1, safe zones, data matches the event.
7.  Uploaded with the clip; Test & Compare runs on YouTube; archetype weights update weekly from watch time per impression.

### Sources

-   [YouTube expands A/B testing to titles, PPC Land (Dec 2025)](https://ppc.land/youtube-expands-a-b-testing-to-include-titles-alongside-thumbnails/)
-   [YouTube Thumbnail Best Practices 2026, FrameOS (500 breakout videos, specs)](https://frameos.studio/blog/youtube-thumbnail-best-practices)
-   [YouTube Thumbnail Design Guide, Click Studio (120 px test, word counts)](https://www.clickstudio.co/blog/youtube-thumbnail-design-guide)
-   [Cui et al., Clicks for money, Journal of Business Research (2024)](https://www.sciencedirect.com/science/article/abs/pii/S0148296324003539)
-   [Safe Zone Hub 2026, Kreatli](https://kreatli.com/guides/safe-zone-guide)

## Archetype slot examples

| Archetype | Headline | Number | Name line | Context chip | Accent |
|---|---|---|---|---|---|
| Number | ONE CARD | +$2,166 | CHEN WU · SEMI-FINAL | JUP/USDC · SHORT | #3DDC84 |
| Wipeout | TAPPED OUT | −11% | GUS MENSAH · SEMI-FINAL | DRAWDOWN CAP HIT | #F0445A |
| Takeover | TAKEOVER | #1 | CHEN WU · 03 → 01 | LEAD CHANGE | #D7F04A |
| Versus | THE FINAL | — | CHEN VS ADA | THURSDAY OPEN #14 | #4FD6C8 |
| Card | SHORT JUP | — | CHEN WU · CARD #14 | CONVICTION 55 | #F0445A |
| Crowd | COPIED | 312 | CHEN’S SHORT · IN 60 S | SAME PRICE | #4FD6C8 |
| Belt | BELT HOLDER | 3–0 | CHEN WU | THURSDAY OPEN #14 | #D7F04A |
| Recap | THURSDAY OPEN | #14 | FULL FINAL · 8 TRADERS | FULL EPISODE | #8E7CF8 |

Figma: language board T0 [175:2567](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=175-2567), templates T1 [176:2566](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2566) (sets 16:9 176:2998, 1:1 176:3428, 9:16 177:3598, 4:5 177:4028), in use T2 [178:3749](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=178-3749). Named text layers `headline`, `number`, `name`, `context` are the automation slots.
