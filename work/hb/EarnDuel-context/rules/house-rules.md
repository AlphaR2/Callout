# House rules: the non-negotiables

Check every screen, component and graphic against this list before calling it done. Where existing app logic breaks a product rule, flag it as a Conflict; don't work around it.

## Product and money

1. **Same order, same price.** Copiers join the trader's pooled order and fill at the same price. They never fill after the trader.
2. **Rank by EarnDuel Score**: return ÷ max drawdown, scaled 0–100. P&L is a column, never the sort.
3. **Drawdown always sits next to return.** The proof strip shows return, max drawdown, record, risk and gap together.
4. **The 15% drawdown cap taps a trader out.**
5. **Contestants cannot copy.** The producer sees aggregates only, never individual copiers.
6. **Follow and Copy are separate.** Follow is free and social. Copy moves money and needs a hold-to-confirm consent.
7. **Copies are sized in dollars from $10.** Auto-copy needs a loss cap for the round. Capacity is capped at 1–2% of market liquidity per card.
8. **Leaders earn 10% of copiers' realised profit.** It's paid after 30 days and reversed if copiers give the profit back.
9. **Entry is free, and prizes go to the top 40%.**
10. **Sponsorship is Off, Free or Paid.**
    - Only Paid has a funding gate.
    - Off skips the Partners and Sponsorship steps.
    - Instant start with Paid needs the minimum paid first.

## Visual

11. **Red and green mean money only.** market/long `#3DDC84` is profit or long; market/short `#F0445A` is loss or short. Use brand/signal teal for "done" and "ready".
12. **Volt (`#D7F04A`) covers under 5% of any screen.** It means "you", the primary focus, and one call to action.
13. **Roughly 80% ink, 15% paper and grey text, at most 5% volt.**
14. **Tokens only.** No stray hex, size, spacing or duration values.
15. **Type roles:**
    - Unbounded for display.
    - Geist for UI and body.
    - Geist Mono with tabular figures for every number that changes (prices, P&L, clocks), so digits never jitter.
16. **The mark:** Curl Clasp · Mono ink.
    - Never remove its seam or keyline, and never recolour either hand red or green.
    - Minimum size is 16 px on screen.
    - The black E is always "you".
17. **Contrast:** text at 4.5:1 or more. Focus is always visible.

## Motion

18. **At most one hero and two supporting moves** on screen at once.
19. **Money values never count up.** They swap.
20. **Exits are faster than entrances.**
21. **Show style re-times everything:** Snappy ×0.75, Standard, Cinematic ×1.4.
22. **Reduced motion:** every preset becomes a 120 ms fade.

## Broadcast

23. **Layers:**

    | Layer | What it holds |
    |---|---|
    | L0 | Program feed |
    | L1 | Frame and bug |
    | L2 | Persistent HUD |
    | L3 | Lower thirds |
    | L4 | Full-screen moments |
    | L5 | Alerts |

24. **Traffic rules:**
    - One L5 at a time.
    - L4 hides L3.
    - Lower thirds replace each other rather than stack.
    - L4 passes through preview before air.

## Words

25. **The fight-night lexicon on screen:**

    | Plain word | On screen |
    |---|---|
    | Contest | Bout |
    | Session start | The Bell |
    | Seat | Corner |
    | Room | Ringside |
    | Pass | Slip |
    | Win streak | Combo |
    | Eliminated | Tapped out |
    | Winner | Belt holder |

26. **Market verbs stay literal:** Long, Short, Risk, Fill.
27. **Say "creators", not "influencers".**
28. **Use the marketing lines exactly** as written in `messaging.md`.

## Thumbnails

29. **Thumbnail rules:**
    - One hero, one number, three words or fewer.
    - True to the event data.
    - The mark top-left.
    - Keep the duration corner and vertical-UI safe zones clear.
    - Three variants, and it must pass the 120 px test.
