# EarnDuel — fact pack for the investor council (30 Sep 2026)

Everything below is what exists or has been measured. Items marked PROPOSED or ESTIMATE are not facts about traction.

## What EarnDuel is
- Promise to creators: "Grow your trading audience with EarnDuel. Just stream your trades, we'll do the rest."
- Supporting line (investors): "Tomorrow's trading desk is social. People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up."
- A production company in software: live, produced trading shows ("bouts") where verified traders compete and viewers copy them at the same price (pooled order: copier and trader fill in one parent order at one price). Every moment is auto-clipped into 5 formats within ~60 s, each clip carries a copy link. Sponsors fund prize pots ($5K–$50K, escrowed onchain in USDC before the bell).
- New framing (30 Sep): every chat room / community is a trading desk, scored by desk P&L (realized + unrealized), volume traded and fees paid on Solana, from verified in-window fills on members' linked wallets. A public "ledger" of totals across all rooms (volume, fees on Solana, rooms live, copies filled, paid to creators, traders on the board) sits on the website.
- Three formats: Reveal (sealed trade cards torn on air), Open Floor (your screen is the show), Venues (a partner venue's own app on stage, EarnDuel overlays around it).
- Ranking by EarnDuel Score (risk-adjusted: return ÷ max drawdown), 15% drawdown cap, never raw P&L. Free entry for players; prizes to top 40%.
- Leaders earn 10% of copiers' realized profit, paid after 30 days, reversed if copiers give it back.

## Stage / traction (honest)
- PRE-REVENUE. No audience yet. No signed venue contracts known to this pack (six venues are integrated in the product design: Jupiter, Meteora, Hyperliquid, Phoenix, NectarFi, Roots Wallet — commercial terms not signed).
- Built by one founder (Nzubechukwu, Lagos; trading and live-streaming domain) on an AI-run build pipeline of specs, written rules and automated checks.
- What exists and runs today (browser prototypes, simulated trading and payments):
  - Producer V6: one app, producer as home. An auto-producer directs the show (camera cuts, 47 broadcast graphics across 5 layers, alerts, lower thirds, bracket, podium, champion), records 1080p at 10 Mbps, produces clips.
  - Spectator app: mirrors exactly what the producer airs (air-sync verified 8/8 agreement in tests).
  - Arena (player app), Go live flow (4 steps: Show, Partners, Sponsorship, Pre-flight), boarding-pass invite kit (8 artworks per seat), seat management up to 16 seats.
  - 52 shared modules, ~1.35 MB of source; 206 written product rules; 251 automated checks passing in the flagship app (Producer V6), 133–263 in others.
  - Figma design system: 9+ pages, 189+ components, colour/space/motion tokens.
  - Specs: Leaderboard & Identity API (Privy for login + embedded Solana wallets; watched-wallet ledger, append-only, hash-chained; rank by realized/unrealized/volume/score; desks), Sponsorship & prize-pot spec, onboarding & identity, overlay sequencing ("overlay brain"), auto-producer pipeline, rulebook.
- NOT built: real pooled-order execution engine, payments, KYC, live venue adapters, production clip pipeline at scale, licensing review.
- Build-cost estimate (COCOMO II, earlier 42k-line count): a traditional US team ≈ $4.1M+; a small domain team ≈ $0.4–0.75M. Founder's actual spend not stated.

## Business model (PROPOSED prices)
- Creators, outcome as a service: Starter $29, Pro $99, Studio $299 / month. Creator's comparable stack bought piece by piece ≈ $6,657/month (8 shows; software $266, people $5,450, middlemen $941) → 67× cheaper; 2.7× cheaper than the software alone.
- Venues: $4,900/month for a weekly show (4/month) or $1,500 pilot; comparable ≈ $50,022/month of livestreams, KOLs, clipping → ~10× cheaper; ≈ $25 per funded trader vs $150–300 industry CAC (lever, not forecast).
- Native skin for venues +$2,500/show. Sponsorship packages $14K–$95K with prize pot 36–53%.
- Copy volume fees on routed/pooled copies (hypothesis). Venue routing rev-share (hypothesis).
- Working cost to serve assumption: ~$6 per show (to confirm) → high gross margin at Pro.
- Pricing question under consideration: free first show; "Pro paid from earnings" (subscription deducted from copier and sponsor payouts first).

## Market (sourced in handbook)
- $310B creator economy 2026 (Grand View Research), ~23% CAGR.
- ~120B hours of live streams watched 2025; 31.4B h in Q2 2026 (Streams Charts).
- 10–20M people actively copy trading (Coinmonks estimate); ~40% of new exchange users start with copy trading (internal playbook).
- 520,451 entrants in Bybit WSOT 2025 contest.
- 90-day study: 97% of leaders profited vs 43–48% of followers (copiers become exit liquidity) — EarnDuel's pooled order fixes fill order.

## Valuation frame ("If Bloomberg were an exchange")
- Bloomberg $15.0B revenue > ICE $13.1B; at CME's 14.1× it would be ~$212B. Order: creators → distribution → venue.
- Median listed venue multiple 7.2×. Robinhood 23.3× (owns the decision) → κ = 3.2. eToro (copy trading without a show) ~2.2× → κ 0.3. Onchain venues median ~22× protocol revenue on token value.
- Onchain venues score 1.85–2.65 on a 6-part rubric: strong execution, weak attention — they are buyers of distribution. Hyperliquid $1.29T volume H1 2026, 54.5% of onchain derivatives, minimal audience layer. Jupiter keeps ~$42M/yr vs $1.2B token.
- Robinhood Social beta (Mar 2026): verified traders, manual copying only; incumbents moving toward social.
- Stake built Kick and pays streamers 95% of subs: venues already pay for attention. Pump.fun put livestreams on a trading venue.

## Known risks (from existing docs)
- Regulation: automatic copy trading and profit share need licences market by market; custody of pooled funds; KYC depth.
- eToro shows social alone isn't enough; if bouts don't hold an audience, priced like eToro.
- Owning a venue (stage 3) is expensive; may be partnership.
- Single founder; pre-revenue; no audience; execution risk on real-money engine.
- Token-price-driven venue budgets are cyclical.
