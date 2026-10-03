// EarnDuel core schemas · export 27–28 September 2026
// Proposed contract: adapt to the existing app’s models where equivalents exist.

// ─── Contest, round, seat ───
type Contest = {
  id: string; name: string; number: number;            // "Thursday Open", 14
  mode: "irl" | "online"; venueName?: string;
  format: "bracket" | "room" | "duel" | "qualifier" | "sprint";
  fieldSize: 2 | 4 | 8 | 16 | 32;
  roundMinutes: number; breakMinutes: number;
  markets: MarketRef[];                                // venue + symbol
  roomColour: "signal" | "violet" | "amber" | "long" | "short";
  showStyle: "snappy" | "standard" | "cinematic";
  seating: "from_qualifiers" | "invite_only" | "open_lobby";
  entry: "free" | "paid";                              // default "free"
  rules: { rankBy: "earnduel_score"; drawdownCapPct: 15;
           copy: { enabled: boolean; capacityPct: number };
           prizes: "top_40" | "top_3" | "winner" };
  status: "draft" | "funding" | "seating" | "preflight" | "live" | "settled";
  start: "instant" | "scheduled";                     // instant = live when pre-flight passes
  firstBellAt?: string; doorsAt?: string;              // required when scheduled
  sponsorship: "off" | "free" | "paid";                // off skips partners + sponsorship; only paid has a funding gate
  runOfShow: Segment[];
};
type Segment = { kind: "pre" | "round" | "break" | "final" | "result";
                 label: string; startsAt: string; minutes: number };
type Seat = { id: string; contestId: string; code: string;   // "C-04"
              traderId?: string; seed?: number;
              passSerial?: string; cameraOk: boolean; micOk: boolean;
              sponsorOfferId?: string };

// ─── Trade card and consent ───
type TradeCard = {
  id: string; roundId: string; traderId: string;
  market: MarketRef; side: "long" | "short";
  entry: number; take: number; stop: number; holdMinutes: number;
  conviction?: number; voiceNoteUrl?: string;
  dealtAt: string; expiresAt: string;
  status: "sealed" | "tearing" | "exposed" | "filled" | "passed" | "expired";
};
type Consent = {
  id: string; cardId: string; riskCents: number;
  worstCaseCents: number; bestCaseCents: number; rMultiple: number;
  holdMs: 600; confirmedAt?: string;
};

// ─── Copy and pooled orders ───
type CopySubscription = {
  id: string; copierId: string;
  target: { kind: "trader"; traderId: string }
        | { kind: "basket"; traderIds: string[]; maxPerTraderPct: 40 };
  mode: "this_trade" | "auto_round";
  riskPerTradeCents: number;          // min 1000 ($10)
  roundLossCapCents?: number;         // required for auto_round
  newTradesOnly: boolean;
  firstCopyCreditCents?: number;      // "$10 on us"
  status: "idle" | "following" | "setup" | "copying" | "paused" | "ended";
};
type PooledOrder = {
  id: string; cardId: string; leaderId: string; venue: string;
  leaderNotionalCents: number; copiedNotionalCents: number;
  capacityCents: number;              // 1–2% of market liquidity
  fillPrice?: number; filledAt?: string;
  allocations: { copyId: string; notionalCents: number }[];  // pro-rata
  exit?: { price: number; at: string; reason: "take" | "stop" | "leader" | "cap" };
};
type CopyReceipt = { copyId: string; fills: CopyFill[];
                     netCents: number; skipped: { cardId: string; reason: string }[] };

// ─── Proof and scoring ───
type Proof = {
  traderId: string; verified: boolean;
  returnPct: number; maxDrawdownPct: number;
  record: { wins: number; losses: number };
  riskLevel: 1 | 2 | 3 | 4 | 5;
  gapPts: number;                     // leader return − median copier return
  score: number;                      // 0–100, return ÷ maxDD, scaled
  copiers: number; followers: number;
  ladder: "cadet" | "contender" | "champion";
};
type Standing = { contestId: string; traderId: string; rank: number;
                  score: number; maxDrawdownPct: number; pnlCents: number;
                  status: "live" | "tapped_out" };

// ─── Social ───
type Signal = { id: string; traderId: string;
  kind: "card" | "trade" | "closed" | "drawdown";
  text: string; sizeCents?: number; clipId?: string;
  action?: { label: string; deepLink: string } };
type LeaderPayout = { leaderId: string; periodEnd: string;
  copierRealizedProfitCents: number; sharePct: 10;
  status: "pending" | "payable" | "paid" | "reversed"; payableAt: string };
type LeagueEntry = { season: number; userId: string; rank: number;
  score: number; returnPct: number; maxDrawdownPct: number; squadId?: string };
type ChatMessage = { id: string; roomId: string; userId: string; verified: boolean;
  text: string; attachedPosition?: { traderId: string; pnlCents: number } };

// ─── Broadcast and motion ───
type OverlayState = {
  showId: string; layer: "L1" | "L2" | "L3" | "L4" | "L5";
  graphic: string;                    // "lower_third.trade_alert"
  size: "S" | "M" | "L" | "full"; position: string;
  state: "off" | "preview" | "on_air" | "auto";
  motionSpecId: string; startedAt?: string;
};
type Switcher = { showId: string; pgm: SourceId; pvw?: SourceId;
  layout: "single" | "duel" | "pip" | "quad" };
type MotionSpec = {
  id: string;                         // "alert.lead_change.in"
  layer: string; trigger: string;
  preset: "slide" | "rise" | "punch" | "lock" | "tear" | "cut";
  speed: "$showStyle"; budget: "hero" | "supporting" | "ambient";
  tracks: { target: string; prop: string; stagger?: string;
            keys: [number | string, number | string][]; ease: string }[];
  hold: string;                       // token, e.g. "hold/alert"
  out: { mirror: boolean; duration: string; ease: string };
  then?: string[]; reduced: { preset: "cut" };
};

// ─── Clips ───
type Moment = { id: string; showId: string;
  kind: "lead_change" | "big_fill" | "stop_hit" | "tapped_out" | "copy_wave" | "time" | "manual" | "chat_spike";
  at: string; score: number; sources: SourceId[] };
type Clip = { id: string; momentId?: string; inMs: number; outMs: number;
  caption: string; burnCaptions: boolean; endCard: boolean;
  partnerSlotId?: string; disclaimer: boolean;
  renders: { format: "16x9" | "9x16" | "1x1" | "4x5" | "watch"; url?: string;
             status: "queued" | "rendering" | "ready" }[];
  status: "ready" | "rendering" | "published";
  publishedAt?: string; channels: string[];
  createdBy: "auto" | "clipper" | "viewer"; referralCode?: string };

// ─── Partners, offers, funding ───
type Partner = { id: string; name: string; kind: "venue" | "brand";
  assets: PartnerAsset[]; brandColour: string; contactEmail?: string };
type PartnerAsset = { id: string;
  kind: "mark_square" | "logo_dark" | "logo_light" | "wordmark" | "sting";
  url: string; status: "uploaded" | "review" | "approved";
  checks: { contrast: number; legible24: boolean; titleSafe: boolean; transparent: boolean } };
type SponsorshipOffer = { id: string; contestId: string; partnerId?: string;
  package: "headline" | "partner_strip" | "copy_lower_third" | "seat_sponsor"
         | "break_slate" | "clip_end_card" | "prize_pool";
  seatId?: string; priceCents: number; suggestedRangeCents?: [number, number];
  includes: string[]; expiresAt: string;
  status: "draft" | "sent" | "viewed" | "accepted" | "paid";
  priceLocked: boolean };             // true once accepted; priceCents 0 = free placement (no pay step)
type Funding = { contestId: string; paidCents: number; acceptedCents: number;
  outCents: number; minToRunCents: number; fullGoalCents: number;
  costs: { label: string; cents: number; status: "covered" | "part" | "open" }[] };

// ─── Invites ───
type BoardingPass = { serial: string;          // "ED-TO26-QF-0001"
  contestId: string; seatId: string; traderId: string;
  tier: "qualifier" | "finalist" | "champion";
  status: "issued" | "opened" | "claimed" | "checked_in";
  claimBy: string; qrPayload: string; walletPassUrl?: string };

// ─── Thumbnail ───
type ThumbnailSpec = {
  id: string; clipId: string; eventId: string;
  archetype: "number" | "wipeout" | "takeover" | "versus" | "card" | "crowd" | "belt" | "recap";
  format: "16:9" | "1:1" | "9:16" | "4:5";
  variant: "face" | "number" | "duel";
  slots: { headline: string; number?: string; name: string; context: string };
  heroFrame: { cameraId: string; tMs: number; emotion: number; sharpness: number };
  checks: { ocr120: boolean; contrast: number; safeZones: boolean; dataMatch: boolean };
  status: "rendered" | "failed_checks" | "published" | "winner";
  imageUrl: string };
