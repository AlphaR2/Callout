# Rework changelog

This explains the rework to the founder: what replaced the V7 single-file Producer, why, and every change since.
Newest first. The V7 app is tag `v7-final` on `main` (commit `ba71c07`, 7 Oct 2026); nothing there was changed.

## Why a rework

V7 is one 3 MB HTML file (the founder's V6, text patches, 34 modules) with a small Node API beside it. It ran a controlled
MVP, and real use showed its limits: the Paper engine and the show clock live in the host's browser tab (a hidden or busy
tab stalls trading and the timer); the host's browser draws and streams the broadcast; every change means patching a
3 MB file; phones are an afterthought. The rework moves the decisions to one server, the broadcast to LiveKit Egress,
and the screens to a Next.js client. The full plan is `docs/REWORK-PLAN.md`.

What stays the same: the rules of the show, the room contract, the ledger and its hash chain, the boarding pass, the
venue protocol (VCP 1.0), the test venue, the `--ed-*` design tokens and the kit's typefaces.

What the founder's process becomes: the patch build, Figma-first, the valuation and R-numbered rules are not carried
over. Decisions are logged here instead, each with its reason. The rules that matter on screen are kept as rules in
`docs/RULES.md` (the server decides; a player's chart and account are never shown to another person; no made-up facts on
screen).

---

## 12 Dec 2026 · Nigerian stocks (NGX)

With `KOBO_API_KEY` the server lists the NGX equities in a new Nigeria tab, priced in naira from Kobo Terminal's NGX API
(about 30 minutes behind the exchange). Paper trades long or short at 1× with a spread; no Edge, no rooms or bouts. NGX
trades 10:00 to 14:30 Lagos time on weekdays: in session the list is read every 20 minutes (and the book goes stale, pausing
trades, if the reads stop); after the close the day's final price stands and a call can still be opened and closed on it.
One view over CoinGecko's and NGX's markets (`databank/spots.ts`) feeds the desk, the price list, the candle record and the
socket. Migration `0040_ngx_markets`. A free Kobo key is for internal use only.

Daily history: each Nigerian stock's days are fetched once from Kobo (3 years on Hobby, since 2000 on Starter and above;
the free key has none) into the table the 1D chart already reads, and each evening's official bar is written from the final
read. Migration `0041_ngx_history`. Most days come from Kobo with an open and a close but no high or low; those
are drawn from the open and close instead of being dropped, and migration `0042_ngx_history_again` fetches each
stock's days once more to add them. On the web, an NGX stock opens on the 1D chart and its change is today's close
against the day before.

## 6 Dec 2026 · "Create a wallet" with Privy, in the browser

The server half existed (`POST /v1/me/wallet/privy`); the browser half did not. Now, when the server has Privy on
(`GET /v1/me/wallet` → `create`), the wallet dialog and Settings offer "Create or connect a wallet".

- **Flow:** a code to the account's own email (`PrivyPanel`), then the embedded Solana wallet Privy makes is registered to
  the account with Privy's access token. The server checks the token and that Privy's verified email is the account's;
  nothing the browser says about the email or address is believed. A Privy session for another email is not linked.
- **Signing:** once linked, the Privy wallet signs messages and transactions through the same wallet seam as Phantom or
  Solflare (`lib/solana/wallet.tsx`), so the trading and claim code did not change.
- **Loaded only when needed:** the Privy SDK (`lib/solana/privy.tsx`) is imported lazily and only where the server reports
  it. A failure inside it (a bad app id, a blocked script) falls back to the normal wallet list instead of breaking the page.
- **To turn on:** `PRIVY_APP_ID` and `PRIVY_APP_SECRET` on the server, `CSP_PRIVY=1` on the web build (adds Privy's hosts
  to the CSP), and in Privy's dashboard: allowed domains, email login, Solana embedded wallets.
- **Also:** the Settings page sat above the wallet dialog (z-index), so Connect looked dead; fixed.
- **Not yet proven:** a live sign-in, wallet creation and signature need real Privy keys. Tests cover the panel with a fake
  Privy; the CSP has its own test.

## 6 Dec 2026 · The host's live console on a phone, less crowded (≤639px)

- Phone only; a computer's console is unchanged (checked at 1440×900). Top to bottom: a one-line header (back, the room's
  name over where the show is, Paper desk as an icon, a ⋯ menu holding Your contests, Standings, Edit contest and Delete
  duel); the program; the run of show; the on-air seat's numbers (balance, open, P&L, at risk; the room's numbers when the
  wide stage is on air); the cut control; the bell; four round keys (Camera, Mic, Screen, Devices) over Record, End event
  and Panels.
- The cut control is one bar for the seat in view with ‹ › to change seat, then Take (or Take wide stage when that seat is
  already on air) and Pin / Unpin: the same director actions as the computer's tiles, which a phone no longer shows.
- The clock is shown once, on the program: while the show is on air its text line above the run of show is gone.
- Your own picture fills the Camera key while the camera is on. Panels is the rail's button, laid over the third place of
  the bottom row.
- Checked at 375×812 in standby, doors open, the bell countdown and live (cut, pin, ⋯ and Panels pressed). Not checked:
  a second seat (the ‹ › arrows), the camera picture inside the Camera key (no video server here), Edit contest in the ⋯.

---

## 5 Dec 2026 · Markets beside Perps: fuller charts, a quicker and wider market page

- A market whose on-chain pool gave too little (or that has none, like tokenized silver) gets its last day from
  CoinGecko's own five-minute prices, so its chart opens with about 288 candles instead of a handful. Checked again an
  hour after its last fill while it is still short.
- Tokens that barely move (treasury and yield tokens, under 0.5% a day, 1% a week and 2% a month) are left off the
  lists: their chart was a flat line. Takes effect at the next daily refresh of the lists.
- A market page somebody opens now goes ahead of the background history in the queue of CoinGecko requests, so the
  first open no longer waits behind the fill of every new market.
- The market page shows the shape of its list while it loads, sits its sections two to a row, and is more than half the
  screen wide on a computer (phone unchanged). Top traders show their open profit under the realised one.
- The market page, restyled to be read: more room inside and around it; each section a card with a larger icon, a 16px
  title and its line as a plain sentence (his 9px capitals were hard to read); an opened section lists label and figure
  at 14–15px, two to a row on a computer. Figures with several periods are labelled each ("24h +1.2% 7d −3.4%"), in
  colour, instead of "a · b · c". A long description folds to four lines with Read more. Fees and revenue rows that are
  zero everywhere are left out; losses read −$90.4M (not $-90.4M); the funding line fills its box unless it crosses
  zero. Checked at 375×812 and 1440×900.

- A market beside Perps whose prices have stopped arriving (CoinGecko unreachable) said "The feed is stale: 4151 s since
  the last book" on a buy, and left a hole in its chart. The buy now says the prices are paused for a moment; and a market
  with a hole in its last six hours (fewer than 300 minutes) gets it filled from CoinGecko's five-minute prices at the
  next history pass (within the hour), so the chart is whole again.
- On a phone the market page is calmer: lighter weights, smaller type, tighter padding (the wide layout is unchanged).
  The markets sheet's tab strip and list say outright which way a finger scrolls them (`touch-action`); not reproduced
  in the desktop browser's phone mode, where both scroll.

- A Tokens tab after Perps: the biggest coins by market value that Perps does not list, up to 150 (at least $50M in
  value and $2M traded a day). Coins that belong on Equities, Commodities, RWA, AI or Memes stay there. Left out
  everywhere: stablecoins and copies of another coin (wrapped, bridged, Binance-peg, liquid-staked and restaked). Same
  rules as the other tabs: paper only, long and short at 1×, no Edge, not in bouts; "Data by CoinGecko". No search to add
  any other coin yet. Shows at the next daily refresh of the lists.
- A hedge check ("Hedge window on …") crashed on a market with fewer than 40 one-minute candles (a new market beside
  Perps still building its history); it now skips them.

- Bout screens on a phone (a bout's setup, passes and lobby; wider screens unchanged): the outlined Home button, the
  kicker line and the three step pills give way to a quiet back arrow, the page's name, "Step 1 of 2" and a thin bar of
  the steps. The action bar's buttons (Continue, Create the room, Back) are 44px tall with 15px text instead of 56px.
  Toasts on a phone are small (13px title, a line or two of text, no close button) at the top under the notch; they
  leave by themselves or by a swipe. On the doors panel the bell is "Hold to ring the bell" (hold about a second, let go
  to cancel; the same gesture as Hold to long) in place of the slider, and "Close the doors" is a text link. The slider
  stays from the small-screen breakpoint up.

## 5 Dec 2026 · The coin ledger (docs/COINS.md)

- Coins now have books: 10,000,000,000 made once, always all accounted for. Treasury 7B, Rewards 2B, Play 1B, Burned 0.
  Every coin sits in a wallet, one of those four accounts, or a game's own account while a bout, call or prediction
  market holds it.
- Every ledger row now says where coins came from and went to (`from`, `to`), what kind of move it was (source, sink,
  transfer, fee) and what it belongs to (bout, call, market, shop item, daily bonus, sign-up). A move updates both sides
  in one transaction. A system account can never go below zero; burned coins never move again.
- Opening entry, once, on the first coin move after deploy: the coins already in wallets are paid out of Rewards in one
  entry, so the books balance from day one. Safe to run twice.
- One fee rule: half to the Treasury, half burned (the odd coin to the Treasury). Bouts 2% of the stake, calls 3% of a
  winner's profit, predictions 2% of each buy and sell, the shop the whole price.
- Welcome coins and the daily bonus come from Rewards. Bout results and prizes, prediction seeds and the house's side
  of call pools come from Play; losses and what is left in a finished game go back to Play. A cancelled bout still
  refunds the whole stake, fee included.
- What people see does not change: same stakes, payouts, bonuses and prices.
- Monday 00:00 UTC top-up: the Treasury tops Rewards up to its 4-week average payout × 1.2 (at most 0.2% of the
  Treasury) and Play up to its weekly budget (`ED_PM_WEEKLY_BUDGET`, default 100,000; at most 0.1%). Runs once a week.
- If Rewards runs low mid-week, the daily bonus shrinks in proportion instead of stopping. If Play runs low (under 10%
  of its weekly budget), no new prediction markets open until Monday; open ones settle as normal.
- Daily snapshot at 00:05 UTC: supply per account, holders, new holders, top 10/100 share, spread, paid out vs fees vs
  burned by kind, velocity, dormant coins, and what people stake, spend and win by balance and account age. The coin
  index starts at 1.00 and moves daily with it.
- Admin › Coins: the reconciliation now also checks all accounts together equal 10B. New **Token** tab: the supply
  split, paid out vs burned, the coin index, how coins are spread, and the pools with this week's top-ups. Book value
  1,000 coins = $1. Admin only; never shown to users.
- Migration `0039_coin_accounts.sql`: tables `coin_accounts`, `coin_weeks`, `coin_days`; `coin_ledger` gains `from_acct`,
  `to_acct`, `flow`, `of`, its `amt` becomes bigint and `user_id` may be empty (rows between accounts).

## 5 Dec 2026 · The December batch on screen

- **Ticket, stop and take:** a "Stop & take" switch above the pair (off folds the sliders and the risk : reward chips
  away; each label still turns its own level off); ticks, ends and a value on each slider; a handle left at the end grows
  the slider instead of a wall at twice the level; tap a price to type an exact level. Nothing changed on the server.
- **Markets sheet:** the Phoenix tab is now Perps, and AI and Memes sit beside Equities, Commodities and RWA, filled from
  the server's CoinGecko list (practice only, no Edge). Each list says whose data it is.
- **Zuby's button** on Trade opens the market page (its sections, Ask Zuby and a Trade button) for the chart's market.
- **Bout screens on a phone:** a solo session reads as one person throughout (no "1 of 1", no seat bars, "You're on
  air. Ring when ready."); the console's timeline, dock and panels button fit a phone; the guest desk mounts only the
  phone or the desktop layout, with labels no smaller than 11px; result tables become cards on a phone. A bout stopped
  before its last bell says so, with no winner, on the result and watch pages (the server's watch answer gained
  `stopped`).
- **Predictions on the founder's screens:** the Predictions tab lists the server's questions, grouped Live now /
  Markets / Calls, each marked coins or USDC. A question with no show opens its own card sheet; Buy and Sell go to the
  server, which answers with the price, your holding and your coins. Your holdings show in the predictions list (a sold
  one says "sold").
- **Real money:** the USDC questions on the predictions page (buy, sell and claim from your wallet, every transaction
  checked before it is signed); the wallet card in Settings with balances per network, add funds, and a warning before
  you remove a wallet that still holds money; Settings has a Wallet row; your own open call has "Make it a market"
  while USDC questions are on.
- **Listed bouts:** the bout setup offers "List this bout publicly" (a set time and two or more seats; never a solo
  session), and the lobby can switch it until the bell. Ending a bout early warns that nobody is placed, everyone who
  stayed gets their stake back, and the host loses theirs; the result page says the same.
- **The founder's tests** were updated where the screens changed on purpose (the stop and take markup, the Perps, AI
  and Memes tabs, "Coins, not money") and gained render tests for the two new sheets. Two real faults they found were
  fixed: the "not connected yet" rows disappeared while searching, and the two new sheets could show a stale page.

## 5 Dec 2026 · Listed bouts and Panta corrections

A bout with a set time and two or more seats can be listed by its host: it appears under upcoming, has a public page, and
publishes a signed result placed as the bout places itself (none, with no winner, if stopped early). Markets on bouts are
off until `ED_PANTA_BOUT_NOSHOW` is written. With a market live, only an admin can stop or move the bout. Panta's minimum
start delay is read from its refusal (plus our margin, a setting) and the creation cost only from its quote; the claims
that Panta has no cancelled markets and no selling are removed.

## 5 Dec 2026 · USDC questions on pm-AMM

Real-money questions on the pm-AMM program: an analyst can make a market from their own open call, the server puts one
beside each of its price questions, and a super admin can make one from any call (with a reason, audited). People buy,
sell and claim from their own wallet; the server builds each transaction, checks it and sends only what comes back
unchanged. The market's end on chain is our closing time, so nobody can trade it past the close, even by calling the program directly. It seeds, settles from our price record and takes its liquidity back. Each has a coin twin. Off unless
`ED_PM_CHAIN` is set; mainnet stays off until every mainnet setting is. Migration `0038_pm_chain`. Run end to end on
the real program on a local validator cloned from devnet (create, buy, sell, resolve, claim, recover; quotes within
0.01% of what the program paid).

## 5 Dec 2026 · Coin predictions

The questions under a show now run on our server: at each round's bell, on bouts and listed shows with two or more
playing, and every few hours on the big markets ("will SOL be above $190 at 18:00 UTC?"). Prices come from a pm-AMM pool
the house seeds; you buy and sell until the close (2% a trade, 1,000 coins a person a question), and a winning share pays
a coin. Players cannot trade their own show except its price question; a stopped show calls its questions off and gives
the coins back. The house is held to a weekly loss budget, shown in admin Coins. Migration `0037_pmarkets`. The unused
pool-betting routes (`/v1/rooms/:id/markets…`) are gone from the contract; the chat's are unchanged.

For the coin ledger rewrite: every coin move of predictions is one call in `modules/predictions/house.ts` (`move`, kinds
`trade`, `payout`, `seed`, `fee`, `settle`; `userId: null` is the house). `modules/points` gained two additions only
(`coinTurn`, `coinMoveIn`), so a move can happen inside the market's own transaction; nothing existing changed.

## 5 Dec 2026 · Wallets, for real money only

A wallet is now opt-in with two ways in: connect your own (a signed message, now also as Phantom, Mobile Wallet Adapter
and in-app browsers sign it), or create one through Privy with the account's own email. The wallet page shows balances;
removing a wallet is always allowed and says what is still in it; every link and unlink is kept and shown in admin
People. Migration `0036_wallet_kinds`.

## 5 Dec 2026 · The market page

`GET /v1/markets/:sym/desk` gives one market's page: what the project is and earns, its holders, its pools, Phoenix's
funding and open interest, news, how far it could move, and the calls on it, each with one plain line. Sections with
nothing are left out. Holder comparisons use this server's own hourly readings, so they start a day after a market is
first opened. Migration `0035_market_desk`. Also: very cheap coins (a ten-billionth of a dollar) now keep their price
instead of rounding to zero.

## 5 Dec 2026 · Markets beside Perps (CoinGecko)

With `COINGECKO_API_KEY` the server lists tokenized stocks, gold and silver, real-world assets, AI and meme coins, priced
by CoinGecko. Paper trades long or short at 1× with a spread; no Edge, no points, no calls, no rooms or bouts. Prices on
the same list, socket, candles and alerts as Perps. Polls every 20 s in production, 60 s on staging, off locally; one
monthly allowance shared by every environment, with polls stretching as it runs down. Migration `0034_spot_markets`.

## 5 Dec 2026 · Deploy guide on Railway

`docs/DEPLOY.md` now describes Railway (server and Postgres) and Vercel; the Render and Neon setup steps are gone (the
Neon part left is the data move). `docs/STAGING.md` (not mine) still describes a Neon or Supabase staging database.

## 5 Dec 2026 · Phoenix signed-in session

With `PHOENIX_AUTH_SECRET` (a server wallet holding no money) the server signs in to Phoenix and sends the session with
every REST call (and offers it on the socket; if refused, the socket stays anonymous). A 429 waits as long as Phoenix
says. Without it, as before. The candle fill no longer moves a market to Hyperliquid for good because Phoenix refused or
was busy; only "not listed" does that.

## 5 Dec 2026 · Database hygiene

Admin readings are still taken every 15 s but written once a minute (the loop delay kept is the worst of that minute).
The job queue's polling (2 s) is set in one place and it opens at most 4 connections (it took 10). `docs/DEPLOY.md` has
the Railway Postgres setup and the move from Neon.

## 5 Dec 2026 · Cancelled bouts refund, every seat's address is kept, k-markets capped at 10×

- **Cancelled bouts** (coin rule 11 was never wired in): stopped by an operator, a halt or a fault, everyone gets the
  whole stake back, with no Edge, prize or season points. Ended early by its host, everyone else is refunded and the
  host counts as having left. The reason is kept (`bouts.end_reason`, migration `0033`). A tool refunds bouts an admin
  ended before this. A solo session its host ends early is also "left early": no Edge and no points.
- **Linked seats:** only the host's address was stored, so the prize rule never caught anyone. It is now kept for every
  seat taken or readied.
- **Leverage:** `kBONK`, `kPEPE` and `kSHIB` never matched Phoenix's list (the code upper-cased the symbol), so they took
  50× instead of 10×. Names now match whatever the case, and every market is capped at the lower of our list and the
  venue, also when the venue says nothing.

## 5 Dec 2026 · Admin: bouts and people as CSV

Bouts and People each get a CSV download under their list, for the days chosen: the bouts made (one row per player: place,
Edge, coins, profit) and the people who joined (handle, masked email, onboarded, source, coins, bouts played). Admins and
super admins only, at most 50,000 rows, and every download is written to the audit list, as the coin ledger's is.

## 2 Dec 2026 · Admin: season control and shared addresses

- **Season** (new page): the current season with its dates and week, how season points spread, the board, and who is off the boards. A super admin can take a person off every public board and put them back, with a reason; their points, Rating and profile do not change (new table `board_exclusions`, migration 0032). Recompute works the stored ratings and season points out again.
- **Moderation** lists accounts that made bouts from the same address, those that stake together first. Read only; only a short tag of the stored address hash is shown.

## 2 Dec 2026 · Admin: the coin books

A new **Coins** page (read only): coins in circulation, what moved today, this week and in all (welcome coins, daily bonus, stakes, paybacks, prizes, shop), the largest balances, any wallet that does not equal the sum of its ledger, and daily-bonus claimers worth a look. A person's sheet in People now has their balance, streak and ledger. Admins and super admins can download the ledger as CSV (up to 50,000 rows, audited).

## 2 Dec 2026 · Admin: hide a show from Live

An admin or super admin can take one show off the public Live list from its row in Rooms or Bouts, and put it back, with a reason; both are audited. The show keeps running and its own people keep their pages: only the lists leave it out. New table `live_hides` (migration 0031).

## 29 Nov 2026 · Live joins a running heat at its real time

A real bout in Live restarted its 5-minute clock whenever the page was opened or refreshed, so it ran behind the room. The feed now tells the show how far into the heat the server says it is (`lib/callout/live.ts`), so anyone joining, or refreshing, sees the room's own time. The show's clock now follows the server's end time on every step, so a round the host holds stops in Live and a resumed one goes on from where it stopped.

## 1 Dec 2026 · Live chat opens for a show that arrives after the page

When Live was open with nothing on air and a show then went on air (a solo session, say), the show appeared and was on screen, but the chat dock stayed on "No chat right now": his chat follows the `show` event and the first show on the list is the current one without that event. The adapter now announces the current show when the list changes, so the chat opens with it. Seen with a solo session; any show that is the first on the list behaved the same.

## 1 Dec 2026 · Solo sessions are listed in Live and can be broadcast

- **Live:** a solo session (a bout of one) is on the public list while it is on air, like any bout, so others can open it in Live and watch. The player's own list still leaves it out, and viewers never get the player's video.
- **Broadcast:** a solo session's host can switch **Broadcast this battle** on, at the setup or before Go live, with the same rule as every other show: only people an admin gave broadcast access. Only that switch can change on a solo session; its other settings stay fixed. A bout with other players is not broadcast, as before.

## 29 Nov 2026 · Phone: standings that move, names that fit

- **Standings on a phone** now show each trader's open figure under Realised (`open −$0.21`). A phone had no Open column, so the one number that moves with the price was hidden and the board looked frozen; the server already sends standings every second. A computer is unchanged.
- **Names** in the standings (the desk's Standings tab and the watch page) take a full line on a phone, slightly smaller; the You and On air marks wrap under them. On the watch page's results, the Edge and profit figures sit on a line under the name, so a name is no longer cut to "@…". Wide screens keep the single row.
- Figures in those tables are a size smaller on a phone.

## 29 Nov 2026 · Phone: the bout card and the market bar, redrawn

On a phone the two cards at the top of the trader's desk are redrawn: the place and a boxed clock on top, realised large with unrealised beside it, and the leader and chase lines under a hairline; then the market and its big price, the session change with PAPER and the feed, and the account's two figures under a hairline. All of it is in one phone-only block (`max-width: 639px`) at the end of `desk.css`; no existing rule changed, so wider screens are as before.

## 29 Nov 2026 · Phone: the trader's desk header, tabs and order book

On a phone the desk's top bar is the logo, the status, the seat and Leave (Rules is on the tab bar; the room name is on the Show tab). The five tabs under the chart share one row at a smaller size, so Order book no longer wraps or scrolls, and the book, fills table and summary use smaller text. Computers are unchanged.

## 29 Nov 2026 · Phone: the New bout drum and Stake fit the screen

On a phone the drum's five columns (Format, Field, Pre-show, Round, Break) now share the width, with slightly smaller values, so Break is no longer cut off and the row does not scroll sideways. Stake is one row of four equal choices (100, 250, 500, 1,000) instead of wrapping. Computers are unchanged.

## 29 Nov 2026 · Phone: the console menu is a drawer; the trader's desk order; loading screens

- **The host console's button rail** (Show, Watch, Seats, Charts, Director, Terminal) is one round button on a phone. Tapping it slides the list up; tapping again, or choosing an item, folds it away, so the screen is free. The button shows the Show alert while the doors are open. A computer shows the rail as before.
- **The trader's desk on a phone** now reads top to bottom: the timer and the realised and unrealised card, the market's price, the chart, then the order ticket and the account, then positions, fills and standings.
- **Loading screens** for the trader's desk and the host console follow that same order (a desk skeleton while the seat's account arrives; a console skeleton with the stage picture and the menu button's place).

## 29 Nov 2026 · Phone: Zuby's button always usable; Solo and New bout buttons

- **Zuby's button on a phone** no longer fades or stops taking taps while the page scrolls (the market ticker and the seat strip scroll on their own, which kept it faded). It is always visible and tappable; only an open keyboard hides it, and never for longer than the keyboard is up.
- **Solo and New bout on a phone** (when the server allows bouts on phones) are two equal 48px buttons with icons, full width under the practice line.

## 29 Nov 2026 · First step after any sign-in, Google included

A person who signs in but has not finished the first step (a name, a handle, 18 or over, the terms) is now sent to `/welcome` from any Callout screen, and back to where they were after. Before, only a brand-new Google account was sent there, so a Google sign-in to an account that had never finished it went straight to Trade.

## 29 Nov 2026 · Bouts on a phone, by a server setting

`ED_PHONE_BOUTS=1` on the server lets phones make bouts and solo sessions (Solo and New bout on You, Rematch, the setup page). Unset, they stay computer-only as before. The server tells the web app through `/v1/me` (`can.phoneBouts`), so it can be switched per environment, such as staging, with no rebuild.

## 29 Nov 2026 · Staging can show the demo parts, look-only

`CALLOUT_PREVIEW_STAGING=1` on Vercel's Preview environment turns the preview on in a deployed staging build, so testers also see Live shows, chat, calls and friends as he designed them where our server has nothing yet. It is its own switch (`CALLOUT_PREVIEW` is still refused in any build), and a Production deployment refuses it. Demo data never drives an action.

## 29 Nov 2026 · Phone: You header; bouts and solo are for computers

- **You on a phone:** the coins balance and the bell and gear on top; below, the practice account on one line with a rule from edge to edge. The "Practice" badge, the Solo and New bout buttons and the explanations under Rating and Coins are not shown on a phone.
- **Bouts and solo sessions are made on a computer for now.** A phone cannot open the setup: Rematch and the adapter say so, and `/new` shows a short note. Phones trade and practise on Trade; invited players can still accept, play and watch from their phones.

## 29 Nov 2026 · You in four tabs; Settings, Rematch and old pages

- **You is four tabs and nothing hidden.** The chips (Rating, Season, Coins, vs Zuby, Listens), the info button and the
  sheets behind them are gone from the page; their content is on it, grouped by what it is about: **Trading** (positions,
  history), **Skill** (your Rating, your calls, who and what you follow), **Bouts** (the season, your bouts and
  results, how Edge works) and **Coins** (balance, daily bonus, bout stake, spend, activity). No tabs inside tabs, and
  far less text. The bell, the gear, Solo and New bout stay. `/you/coins` is the Coins address.
- **Settings sits in the app**, beside the rail (above the tab bar on a phone), with Home: same Profile, Privacy
  and Account tabs, no EarnDuel header.
- **Rematch** on a finished bout opens the setup with the same field, round length, stake and people; the people get
  their passes by @handle when you create it.
- **A bout's stake is in its invite**, so the pass and the lobby need no second fetch.
- **Old pages**: a callout that has its room opens the bout's own pages (console for the host, pass for a player, else
  the watch page); `/s/<room>` goes to the watch page.

## 29 Nov 2026 · Review of the bout work: tab title, the guide on You

- The setup's tab title follows bout mode ("New bout", "Solo session").
- His Bouts tab has a "How Edge works" button that opens the guide (through the me seam, logged).
- Checked in the browser: bout words, the guide opening once and staying closed after a reload (kept on the account
  beside followed markets), the 28px info icon, the retired pages' redirects, the Edge column and single-@ names on the
  desk's standings, and the Watch link on a real room in Live.

## 29 Nov 2026 · Phone: type, You, Zuby, names; admin Bouts

- **Type on a phone.** Labels, tags and small captions are 11px or more (headings of a section 12px), the coins balance is 30px and shown once (the Coins tab no longer repeats it; its first box is "Daily bonus").
- **You on a phone.** One header box: the coins balance, the practice account as one line, the bell and gear at the top right, and Solo and New bout as a full-width row of two 44px buttons.
- **Zuby on a phone.** 44px, docked at the right edge just above the tab bar on every screen, fading while you scroll and while you type.
- **Names on a phone.** The standings board, the pass's round-by-round rows and `/r/<room>` keep the player's name: the name column takes the room, Open and Fills go on a phone, a heat's name wraps, Edge is labelled, and the result tables scroll sideways if they must.
- **The guide on a phone.** The short version is open, each other part folds; "Got it" is a bar that stays at the foot (with the safe area); modals use 16px side padding.
- **Admin › Bouts.** A read-only list beside Callouts: state, host, players, stake, and each player's place, Edge and coins, with a link to the room. Rooms shows "bout" in its format. A bout invite says when the battle is broadcast. Ending a live bout from admin places it and settles its coins (tested); a bout has no signed result, so Results cannot void it.
- **Quick fixes.** "Watch full show" is gone from Live. `/new` has a plain title ("New bout").

---

## 29 Nov 2026 · Bout words, one guide, Edge in the published result, Live link, retired screens

- **Bout words in the setup.** A bout's setup says "New bout" or "Solo session", its trail starts at "Bouts" and the way back is "Home". Passes invites by @handle only (the server already refused names and emails).
- **One guide, not a long block.** "How bouts and Edge work" is one modal (`BoutGuide`), opened from a one-line "How Edge works" link on the setup's Stake section, the boarding pass and the lobby. It opens by itself once per person, the first time they see one of them signed in; that is kept in his saved settings (`seenBoutGuide`), so it holds on any device. The saved settings are now merged on the server, not replaced, so his store cannot drop it. The Rules sheet keeps the guide as a section.
- **Info icon on You.** The round "i" on the practice line is an `info` icon in his 28px `xb` button (same action: the wallet).
- **Edge on the screens.** The desk's summary tab shows your Edge; the stage's leaderboard rows show each seat's Edge beside the open profit when a room is ranked on Edge.
- **Edge in the published result.** A Paper contest's result carries each seat's Edge, says `rankedOn: 'edge'`, and its winner is the top place (the engine's Edge order); a tie is the same Edge and the same realised profit. Venue and Open Floor rooms keep realised profit. The result page, the rule text (`resultRule`) and a market's rule say Edge for Paper. Test: higher Edge beats higher profit; equal Edge and profit is a tie.
- **Live.** A bout is watched in Live; the full watch link is only for people it is shared with.
- **"@@" fixed.** A seat's handle reached his show with its own @; the feed now drops it.
- **Retired:** `/play` and `/notifications` land on You (components moved to `app/_retired`).
- **Checked, no change:** the SOL 1H candles from the server are whole (320 candles, no gaps, one zero-volume bar: the hour in progress, volume steady day to day), so the spikes and thin volume seen earlier were from before the outside history backfill (27 Nov).

---

## 28 Nov 2026 · EarnDuel's own pages in Callout's brand

Decided by Daniel: bouts and solo sessions use EarnDuel's own screens (setup, passes, lobby, console, guest pass and
desk, watch page, result), keeping their layout and header, with only colour and type changed to the founder's brand.

- **Colours and fonts were already the kit's.** The `--ed-*` tokens (`packages/ui/tokens.css`) and the canvas copy
  (`packages/stage/src/tokens.ts`) carry the brand kit's values: volt, signal as the off-white, the ink scale, paper, long
  and short; amber retired to the off-white, as his library does. Unbounded, Geist and Geist Mono are self-hosted. Every
  EarnDuel component reads these tokens, so no component needed a colour change. The one raw colour left on a page, the
  stage badge, now uses the tokens (`components/site/stage-badge.tsx`).
- **Display type follows the brand guide** (`packages/ui/theme.css`): Display XL is Unbounded 700 at 40/110%, Display L
  is 700 at 28/115% (it was 600 at 110%), and Display M, 600 at 20/120%, is added. Pages that set their own heading size
  keep it, so layouts do not move. Headings are a little bolder.
- **The on-air graphics say Callout.** The console's programme and the broadcast (`packages/stage`) drew EarnDuel's E
  mark and "EARNDUEL". They now draw the Horn C (the kit's `callout-mark-primary.svg` as canvas paths), "CALLOUT" in
  the corner and on the tape, "PHOENIX × CALLOUT" on the ticker, and "Callout · …" on the title and lower-thirds,
  matching the boarding pass. The golden frames are refreshed (`UPDATE_GOLDEN=1`).
- Checked in the browser at desktop and 375 px: console, guest seat check, trader desk, watch page.
- **The boarding pass carries the Horn C** too (`apps/server/assets/mark-symbol.svg`, the kit's mark as the same
  `ed-mark` symbol): beside "CALLOUT", as the watermark, and in the middle of the QR.

## 29 Nov 2026 · Edge and coins on EarnDuel's screens (Phase 2, part one)

- **The stage says Edge**: every Paper room is ranked on Edge by Callout's engine, so the console, stage and watch
  page now read "RANKED ON EDGE" and "FIRST ON EDGE · TAKES THE BELT" (`packages/stage`, a new `edge` input; venues
  keep P&L).
- **The standings board** (desk, watch page, director) has an Edge column first, then realised profit.
- **The rules sheet** says how a Paper round is ranked: on Edge, realised profit beside it and breaking a tie.
- **A bout's result page** (`/r/…`) shows the bout's own places (stage reached, then Edge), each player's Edge,
  realised profit and coins, and how places and coins are decided. No realised-profit winner is published for a bout
  (it has no prediction market to resolve).
- **Review fixes**: `/bouts/lobby` now opens your console or pass, not his simulated lobby (its Cancel only cleared the
  screen); a bout takes passes by @handle only, since its places and coins are people's.
- Still to do: the stake on the guest's boarding pass and the host's lobby.

## 28 Nov 2026 · Bouts and solo sessions back on EarnDuel's own screens, with his mechanics

Decided by Daniel: his Trade and Live stay (anyone trades alone, on a phone, no bout needed). Bouts, callouts and solo
sessions go back to EarnDuel's design, A to Z, with the founder's mechanics: heats ranked on Edge, coin stakes and the
prize pool, season points. A callout is calling people out to a bout. This replaces the earlier lobby work of the day.

- **Made from You**: New bout and Solo open EarnDuel's setup with the drum (Field Solo/2/4/8/16, Pre-show, Round,
  Break), You in this contest, When, and a new **Stake** section (his coins). `POST /v1/rooms` with `bout` registers it.
  EarnDuel's New callout page now leads there.
- **EarnDuel's flow**: Passes by @handle, the host's lobby with the door, the guest's boarding pass, seat check and desk,
  the console where the host rings the bell, the watch page (`/w/…`, where Live's links now go), the result.
- **The server follows the room**: an invite is a pass to a person; at the bell, whoever was let in plays and the
  stakes are held; at the end, places by the stage reached, then Edge, then the coins. Fields of 8 and 16 play heats,
  semis and a final.
- **His You** keeps the list: invites (Accept opens your pass, Decline leaves it), your bout (Open lobby, Go to your
  desk), results. His own bout setup, lobby and bout-on-Trade are no longer used with our server; his BoutView is back
  to his original. The routes made for them (`/v1/bouts` create, reply, join, leave, start, remove, seat) are gone.

## 29 Nov 2026 · Season points on the bout result; every player is scored

- The host's result and `/r/<room>` show each player's **season points** (or "practice" past the day's three bouts), with
  how they are earned. `BoutView` players carry `sp` and `scored`.
- **Bug fixed:** a bout's Edge/points item was keyed `bout:<id>` in a table keyed by that ref, so only the first player ever
  got a row; the others had no Edge record and no season points. It is now `bout:<id>:<user>`. Bouts finished before this
  keep the old row for their first player only.
- **A staked bout needs the stake from every player**: warned at the invite, refused at the seat, ready and the door, with a
  note on the boarding pass (the balance check).

## 29 Nov 2026 · The console is retired; You is the dashboard

- `/console` redirects to `/you`; the old producer dashboard is parked in `app/_retired/console/`. The **Contests** tab is
  gone from the header, and every "Dashboard", "Back to dashboard", breadcrumb and menu link that pointed at it goes to
  `/you` (the account menu's "Your contests" opens You › Bouts).
- **Recording crash fixed** (`host/producer/take.ts`): each video frame now carries its duration, and a muxer refusal marks
  the take as failed instead of throwing on every frame.
- **Short of coins:** the boarding pass warns an invitee whose balance is under the stake (or under 100), and at the bell
  anyone who could only stake part, or nothing, is told so (`bout.short`). Before this only the host's balance was checked,
  at creation.

## 28 Nov 2026 · Phase 2: Edge, places and coins on EarnDuel's bout screens

- **Edge is what the screens say and show** for every Paper room: the console's room tab and wrap-up, the host's result,
  the watch page (result and standings), the desk's end-of-round card and the trader's card, and the broadcast's
  leaderboard words. Realised profit stays beside it, and stays the ranking for NectarFi venue rooms (by contract).
  The recap, the invite's public result rows and the standings carry `edge` and `edgeOk` (additive contract fields).
- **Coins:** the stake line ("500 coins each, held when the host rings the bell") on the lobby and the guest's boarding
  pass (`StakeNote`, the invite's room carries `bout`), and the final places with Edge and coins on the host's result
  (`BoutPlaces`, from `GET /v1/bouts/:id`).
- **`/r/<room>` shows the bout's own result** first (it was hidden behind the realised-profit result, which says
  "No winner" for a bout).
- Not done: unused `components/callouts/new-callout.tsx` and `lib/callout/camera.ts` (+ its test) are still on disk for you
  to delete.

## 28 Nov 2026 · No bout starts without the people invited; a lobby with cameras; a smooth solo flow

Decided by Daniel: nothing starts by itself; the creator starts once everyone invited has accepted (accepting is enough);
four seats stay; the start choice becomes the planned time; a lobby nobody starts closes after a day.

- **The creator rings the bell** (`POST /v1/bouts/:id/start`). Refused while anyone is still invited ("Waiting for
  @steve to accept") or with nobody else in. The creator can take someone off (`POST /v1/bouts/:id/remove`), which is how
  an invite nobody answers stops holding the bout. The sweep no longer starts bouts: it nudges everyone once at a later
  planned time and closes a lobby after a day (migration `0030`, `bouts.nudged_at`).
- **The creator hears the answers**: "@steve accepted", "@steve declined", at once in the app and in the bell.
- **Invites are announced**, not only a dot: "@ada called you out" with See the invite. The invite's age is when it was
  sent (it showed the planned start, so "just now").
- **Accept and Decline in the bell sheet now answer the server** (and respond: they checked for the exact invite the
  sheet opened with, which our refreshed list never has, so a tap did nothing). Decline only hid the invite until the next check, and
  Accept made the guest create a new bout of their own.
- **The lobby is EarnDuel's pre-show, in his style**: each seat's live camera (or initials), your camera and mic buttons,
  who is in, invited or declined, "Planned in" on his clock, the creator's Start with the reason it is not ready, and
  "Waiting for @ada to start" for everyone else. Seated players join the bout's video room in the lobby; the same
  connection carries on at the bell, and the bell takes everyone in the lobby to Trade, on air.
- **No jumps, no lost place**: "Setting up…" while the server makes the bout (no bounce to You), "Loading your bout…"
  after a reload, "Joining…" and "Declining…" on invites, "Starting…" on Start; Cancel, Leave and taking someone off
  ask twice. A solo session opens its lobby with your camera and a Go on air button.
- **Answers and seats show within two seconds** while you are in a lobby or have an invite open (five otherwise).
- **Going on air is one step**: Start → "Starting…" → Trade, on air. Two things in the way were fixed on our side:
  the address sync sent a live room back to `/bouts/lobby` (`lib/callout/routes.ts`), and his show was handed the room
  before it had seats (an empty lineup crashed `newRound`); the room now reaches his show once it is live and its board
  has its seats (`attachRemote`, tested). Without a video server the lobby says "Video is not available right now: you
  can still play".

## 28 Nov 2026 · Invite anyone to a bout; preview is for looking only

Decided by Daniel: a bout can invite anyone registered, not only people you both follow, and preview's demo data never
drives an action.

- **New bout › Who** has a box: type a handle (two characters or more) and pick from registered people. Your friends'
  tiles stay above it. The server accepts any handle that exists, except across a block either way (`bouts/service.ts`).
  A profile's Call out works for anyone.
- **Who, redone (same day):** his search field, people found as his list rows (+ to add, a tick when added), and the
  people you picked listed as "Invited · n of 3" with a remove button. No more repeated tiles.
- **Cancelling a bout reaches the server.** Cancel in the lobby only cleared the screen, so the bout stayed open and the
  invite stayed in the friend's bell. It now leaves on the server, which cancels the bout and refunds the stakes.
- **The app starts while the server is down.** His Live shows set up their first round before any market had arrived
  and crashed (`newRound`); each now starts once its market is listed (`core/show.ts`, a test reproduces the crash).
- **No demo friends**, in preview too: the list holds your real friends only, so a bout is always made with real people.
- **His demo shows in preview are look-only**: chatting or predicting there says "A preview show" and does nothing.
- **His saved settings now reach the server.** The server did not allow PUT from the web app, so the browser refused every
  save of `/v1/me/prefs`: followed markets, followed analysts, Settings and what was seen stayed in memory and were lost
  on reload. PUT is allowed now (`app.ts`), and a test checks it. Followed markets follow your account to any device; with
  nothing saved yet, his starting list (BTC, SOL) shows.

## 28 Nov 2026 · Ready for a group test: Live chat, watchable bouts, share links, the bell, staging

Decided by Daniel: the chat opens now (Panta's predictions stay parked), anyone can watch a bout, a shared link opens our
own page, and staging shows a small badge.

- **Live chat between people** (`modules/chat`, `lib/callout/chat.ts`): every room's chat is real. Signed in with a handle,
  one line every two seconds, no links, 140 characters; saved, then sent on the room's socket to everyone in it (yours
  comes back the same way). Opening a chat reads the latest 50 lines, without people you block. His comment box takes
  lines on real shows; its plus (the predictions) stays off. Migration `0028_room_chat`.
- **Bouts are watchable in Live** (`social/upcoming.ts`): a bout with two or more players is on the public list while it is
  on air, so it shows in everyone's Live feed (not for its own players, who are in it). Viewers see the stage, the board
  and the chat, never the players' video. A solo session is not listed; bouts still have no public page or Panta markets.
- **Share links open our own pages** (`modules/shares`, `lib/callout/share.ts`, `app/t`, `app/c`, `app/b`): his share sheet
  asks the server for the link; the card comes from our records (your own trade as it stood when shared, any call as it
  stands now, your finished bout or session). Each page needs no account and has a preview image for X, WhatsApp and
  Telegram. Migration `0029_shares`. docs/RULES.md rule 2 gains a fourth exception (a trade you share yourself).
- **The bell gets the server's other notices** (`lib/callout/notes.ts`): someone followed you, a bout called off and why,
  a host's pass, Panta's results. What his engine notes itself (invites, bout results, settled calls, alerts) is not
  repeated. Opening the sheet marks them read.
- **Staging** (`ED_STAGING=1`): its own session cookie name (`eds.session_token`), `/v1/health` says `stage`, and a small
  Staging badge on every page (`components/site/stage-badge.tsx`). docs/DEPLOY.md, "Staging", has every setting.

## 28 Nov 2026 · Zuby's button floats, and sits by the Live chat

- **Drag Zuby's button anywhere** (asked by Daniel): press and move it, and it stays where you leave it, on this device
  only (one spot for Live and one for the other screens, phone and wide apart). A tap still opens Zuby; on wide layouts
  the panel opens beside the button.
- **On Live it starts at the lower left of the chat**: above the comment box in the right dock, or above the chat row
  under the show on the phone, where it now shows too (his stylesheet hid it on phone Live).
- **Asked from Live, Zuby answers about the show's coin** (`lib/callout/zuby.ts`): on Meme Hour, "What do you see?" reads
  Dogecoin, not the coin on Trade. His brain still understands only his set phrases until the language model arrives.
- **On Trade too** (asked by Daniel): his design hid Zuby's button on Trade; it shows there now, and Zuby reads the coin
  on the chart (`/trade/SOL`: Solana).
- **Fixed:** in preview, starting while the API server was down crashed the app (`genPast` with no market listed yet).

## 28 Nov 2026 · Edited calls read aloud

- **A call without a recording is read aloud by the device's voice** (decided by Daniel: the device voice for now, a
  voice service later): when you edit what the microphone heard, the recording is dropped and the call's words are read
  in Zuby's voice, the captions following the word being spoken. Pause and seek stop and restart the reading; the
  Voices switch turns it off; a device that does not report its words keeps his reading pace.

## 28 Nov 2026 · One profile for everyone, and the account menu

- **One profile at `/u/<handle>`** (`lib/callout/profile.tsx`, `GET /v1/users/:handle/callout`), in the founder's
  analyst-page design: EarnDuel's header (Analyst or Trader, name, @handle, followers and following, bio, picture), Follow
  and Call out (friends: you follow each other), the Rating, season, bouts and belts, an analyst's calls and record,
  closed trades and the person's activity (calls, trades, bouts, badges). A private profile shows its header only; a
  block hides it; open positions never show (docs/RULES.md rule 2, third exception: closed trades). Tapping a person
  anywhere opens it: an analyst on a call, anyone on the boards, a search result. The old public profile page moved to
  `app/_retired`; `/u` now needs signing in.
- **EarnDuel's account menu** in his style: your picture at the foot of the side rail (on the phone, your picture on You)
  opens your name and email, Your profile, Predictions, Settings and Sign out.

## 28 Nov 2026 · Proper addresses, waiting states and design fixes

- **Every Callout screen has its own address** (`app/(callout)`, `lib/callout/routes.ts`): `/trade`, `/trade/BTC`,
  `/trade/BTC/calls`, `/live`, `/live/<show>`, `/you`, `/you/history` and the other lists, `/bouts/new`, `/bouts/solo`,
  `/bouts/lobby`, `/leaderboard[/season|/rising]`, `/analyst/<key>`, and `?sheet=notes|settings|wallet`. Back, forward and
  shared links work; his app stays mounted in the shared layout as the address changes. `/home` now goes to `/trade`,
  the retired screens land on their new addresses, and the server's notification links point at them. The old
  leaderboard page moved to `app/_retired` (not routed) until the retired screens are deleted.
- **Calls are always real.** In preview his demo calls show beside ours, look-only (copying or backing one says so).
  A call whose words you edited drops its recording, so voice and words always match.
- **Waiting states:** the Trade chart says it is loading while its history comes in, and says so when a market has too
  little history; the chart's tag reads "Your paper account".
- **Design:** choices (market, rounds, length, when) have a clear chosen state; the Settings sheet is grouped with icons;
  You shows each section as its own card.
- **Fixes:** "undefined-undefined" on an analyst with no closed calls; the boards crashed for anyone not yet on them;
  your own name and initials on your calls and on the boards.

## 27 Nov 2026 · Landing copy, the side rail, Phoenix history

- **The landing page describes Callout** (approved draft, `docs/CALLOUT-LANDING-COPY.md`): the hero, How it works (make a
  call, get graded, call out your friends), the show tiles (your bout goes out live, Zuby graded in public) and who it's
  for (analysts, traders, hosts and communities). The layout is the same, the pass section stays, and the share text
  follows the hero. The sign-in page says the same in one line.
- **Chart history comes from Phoenix first** (the venue our live prices come from, so no step where our own record
  takes over), and from Hyperliquid only for a market Phoenix lacks. Markets like BP, which Hyperliquid does not list,
  now open with their history. `ED_HISTORY_SOURCE` is `public` (the default) or `off`.
- **The side rail on wide screens is tidied** (`app/home/rail.css`, over his stylesheet): every tab the same tile with a
  hover, the Live icon centred (it sat off centre in his build too), the active marker level with its tab, and room
  under the mark. Same colours, icons and order.

## 27 Nov 2026 · His UI, our data (UI review)

The rule (Daniel): Callout's UI is the founder's, exactly; the data is ours. The review compared every screen with his
handover; the checklist is `docs/CALLOUT-UI-CHECKLIST.md`.

- **The Trade chart runs on our market.** His start-up picked his simulated BTC before our list arrived, so the header,
  chart, volume and ticket showed his made-up BTC, frozen. The chart now moves onto our market of the same name, his six
  markets lead the list (BTC first), and the rail is his length with your coins first.
- **Chart history from Hyperliquid at start-up** (`modules/feeds/backfill.ts`, migration `0027_candle_volume`): the last
  48 hours of minutes and 320 days of hours, then a top-up every five minutes, never overwriting our own record. Charts
  open full after a restart, his volume bars show real volume, and Zuby can grade at once. `ED_HISTORY_SOURCE=off` turns
  it off; a paid provider can replace it later.
- **Words and numbers that were his, not ours:** "live prices" in place of "simulated prices", your photo or initials in
  place of "YU", "unranked" in place of "#0", the New bout summary with our rules (5× to 50×, 25% guardrail), round
  lengths for friends too, and the stake on the button. With no call on a market, the read says what Zuby sees there.
- **Your account inside Callout:** Profile, Find people (EarnDuel's search), Your contests and Sign out in his Settings
  sheet; Find people in New bout when you have no mutual follows.
- **Nothing blank for want of data:** "Nobody is live right now" on Live, the chat column says so, the best-week card
  comes from the server, and `/home` shows his shell as quiet blocks while it connects.
- **Preview** (`CALLOUT_PREVIEW=1` in a local `.env`, `next dev` only; a build refuses it): parts our server has nothing
  for right now run his simulation (his four Live shows with their chat, his seeded calls, analysts and stories, his
  demo friends, his best-week card), so every screen can be seen as he designed it.
- **The scroll click** starts off (Settings turns it on); the phone's buzz follows it.
- **Around the app:** the old header lists Callout and Contests (Play and Leaderboard were retired), its mark opens
  Callout, and `/me` opens You. The tab reads "Callout". Next's dev badge is hidden.
- **The landing page scrolls smoothly:** a solid header, gradient glows instead of blur filters, no filter on the
  drawing lines, and sections off screen are not painted. Its new copy is a draft for approval
  (`docs/CALLOUT-LANDING-COPY.md`).

## 27 Nov 2026 · Amber retired

- **Amber is the kit's off-white**, as in the founder's library (his `--event-amber`). `--ed-event-amber`, its tints and
  the stage's canvas copy changed; the names stay, so every screen follows. What amber marked (the last minute and a
  paused clock, the bell's last stretch, locked seats, "PAPER MONEY", warnings in admin and the console) now reads as
  off-white, as it does in his app. The venue colour stays.

## 27 Nov 2026 · Review fixes: calls and Zuby fades

- **A back or fade placed as a call settles is no longer lost.** The bet used to check the call was open, then take the
  coins and write the bet while settling ran on its own. A call could settle and pay its pool in between, and that bet
  was never paid. Bets now run in the same one-at-a-time line as settling: a bet is refused before any coins move, or
  it is in the pot it is paid from. The same change keeps two quick bets from passing the 1,000-coin cap.
- **Fades against Zuby are checked on the server.** A duel used to start from the forecast the browser sent with the
  trade, so anyone could mark any trade as a fade and pad their record against Zuby. The server now takes its own read
  as the trade fills, and starts a duel only if the trade goes against it.
- **A fade the server did not make a duel shows as a plain trade.** `GET /v1/zuby` lists them (`you.plain`), and the
  app drops the "Fading Zuby" label, as his ticket does when you pick the side yourself.
- **One call per trade is held by the database** (migration `0026_call_keys`). Two quick posts of the same trade used to
  be able to make two calls, each taking a scored slot.
- **A call's stake is taken after the call is saved**, so a save that fails costs nothing.
- **A fade duel whose trade fell out of the account's recent history is no longer counted as a loss.** Its saved
  result decides it, and one with no result yet waits.
- **Indexes:** a call's clip is found by its call (unique, linked), and a person's latest comment by person and time.
- Tests: `calls.test.ts` forces a settle in the middle of a bet (it fails without the fix), two bets at once and two
  posts at once; `zuby.test.ts` checks a "fade" on Zuby's side, a made-up forecast and the plain list;
  `zuby-adapter.test.ts` checks the label is dropped only where the server says so.

## 26 Nov 2026 · Callout rebrand and retired screens

- **The Callout brand kit**: its colours under our token names, its fonts (woff2), mark, favicon, app icon and logos.
- **"EarnDuel" → "Callout"** in every visible place: the site, emails, pass and share cards, admin and messages. The
  landing page keeps its layout, with the headline "Call it. Prove it.". Internal names, settings, the database and the
  domain stay.
- **Old screens retired** into the app: `/play`, `/x/new` and old callout links open You › Bouts, `/leaderboard` opens
  the boards, `/notifications` opens the notes. These are temporary redirects while the switch is tried out, and the
  data is kept.

## 26 Nov 2026 · Callout on `/home`

- **`/home` is Callout** (signed in): the founder's Trade, Live and You on our server, with his viewport, styles and
  fonts. `apps/web/src/lib/callout/start.ts` connects every adapter (market first, then the account, points, alerts,
  calls, Zuby, Live and bouts) before his engine starts.
- **The producer's dashboard moved to `/console`**, a temporary address. Its links and the front door follow it, and
  signing in still lands on `/home`.
- **Nothing simulated runs:** a start-up test checks this with every seam set: no price walk, no demo analysts, calls,
  friends or account, no seeded Zuby record, no simulated shows, no crowd. Two fixes came from the audit:
  - His price walk would have nudged real prices between ticks. It no longer starts with our market.
  - His demo analysts and friends are now cleared when our adapters connect.
- **Live chat and predictions** (seam 6 is parked): on real shows they show empty, and the box reads "Chat is not open
  yet". The show's own alert lines stay.
- **Out of coins** stays parked (coin rule 13): the daily bonus is the way back.

## 26 Nov 2026 · Callout seam 7: Zuby on our server

- **One Zuby for everyone** (`apps/server/src/modules/zuby`; tables `zuby_grades`, `zuby_duels`, `zuby_ghosts`,
  `calls.kr_right`; migration `0025`). The founder's forecast and rule-based replies are ported as he wrote them.
  - His forecast is seeded from the candle's start time instead of its place in what a browser loaded, so the server and
    every viewer see the same forecast.
- **Graded in public, for real.**
  - Each listed market's 1-minute forecast is graded 24 candles later from our price record and kept.
  - His prototype seeded a back-dated record in each browser; nothing is seeded or back-dated now.
- **Zuby's Skill board row** (Daniel, 26 Nov):
  - It is scored like anyone's trades: the day's first three graded forecasts, each on a line from its own range,
    rated by his `rateOf`.
  - It shows once ranked. His made-up skill and history are not used, and the two bots stay hidden.
- **Fades are duels decided on the server:** after 24 candles at the trade's profit, or when it closes. Your
  head-to-head ("you 3–1 against it") is the server's count.
- **Replies on the server** (Daniel, 26 Nov): `POST /v1/zuby/ask` answers with his words and names the moves (open a
  chart, a ticket to review, a close, a call). The browser makes them with his functions, and nothing trades until you
  tap.
  - Production changes:
    - Our markets can be named.
    - Signed out, it asks you to sign in rather than saying you have no trades.
    - There's no volume sentence, because our record has no volume.
    - "None graded yet" replaces "right 0 percent".
- **Back on:**
  - His hedge offer. "Add to my long" now opens a ticket for a long of the profit (Daniel, 26 Nov); his button moved cash
    in the browser.
  - The Live ghost row: the server's side, market and entry each round, scored at the bell by his formula.
  - "Vs Zuby" on analysts' records.
  - The `zuby` alert, checked on the server.
- **Client:** `apps/web/src/lib/callout/zuby.ts` answers `SEAMS.zuby`; his code is switched only behind it (logged in
  `docs/CALLOUT.md`). His tests still run his simulation.

## 26 Nov 2026 · Callout seam 3: analysts' calls and voice clips on our server

- **Only analysts post** (Daniel, 26 Nov): a person an admin gave the new `analyst` badge sees "Say why" after a
  trade fills, records or types their thesis, and posts it as a call (`apps/server/src/modules/calls`; tables `calls`,
  `call_clips`, `call_pool_bets`, `call_listens`, `call_comments`; migration `0024`). Everyone else copies, backs or
  fades calls.
- **Settled on the server** from the live price:
  - It ends at the take (checked first), the stop, the analyst closing it, or after 40 candles of its timeframe (his
    history rule; Daniel, 26 Nov).
  - Its Edge is fixed on its line, and it takes one of the day's three scored slots shared with trades.
  - The analyst's stake pays by his `callPay`. The back and fade pools split the whole pot by where the price ended,
    with 3% of any profit burned.
  - Each payment happens once, and a restart finishes what was not paid.
  - Copies set to follow the analyst are closed for their owners.
- **His made-up parts are gone in production:**
  - seeded analysts and calls, and their generated history;
  - the pool crowd and the template "breakdown" stories;
  - the made-up view, listen and copy counts;
  - the seed comments;
  - the demo transcript.
- **Real counts:** plays (once per person), copies, followers (following an analyst is now a real follow), and
  comments by real people, with no links and EarnDuel's blocks.
- **Records and Ratings:** an analyst's record (return, max drawdown, his score) and Rating come from their real
  closed calls, and analysts rank on the boards like everyone.
- **Alerts:** his "this call closes" and "callers lean long/short" alerts are checked on the server.
- **Voice clips** (at most a minute, 2 MB, checked by their bytes) are kept in Postgres like profile pictures.
- Our adapter: `apps/web/src/lib/callout/calls.ts`. Every edit to his code is in `docs/CALLOUT.md`.
- Seam 6 (Live predictions and chat) is parked until the Panta question is decided ("Open issue" in `docs/CALLOUT.md`);
  its routes are not served.

## 26 Nov 2026 · Callout seam 8: friends, alerts and saved settings

- **Friends** are mutual follows (`GET /v1/me/friends`); his bout setup's friend list is filled from it.
- **Alerts on the server** (`apps/server/src/modules/alerts`, `callout_alerts`; migration `0022`): his sheet still turns what
  you say into a rule; the server keeps it and checks it, a price level and a move on every price batch, your paper
  position's profit and its distance to liquidation every two seconds. A fired alert says what happened, tells you in
  the app (no email, no push, decided 26 Nov) and is shown through his own note and toast. At most 50 watching (a
  safeguard; his design has no limit). The kinds that need calls or Zuby (a call closing, Zuby turning, the callers'
  lean) come with seams 3 and 7.
- **Saved settings** (`callout_prefs`): his store (settings, followed coins and analysts, what was seen) lives on your
  profile instead of the browser.

## 26 Nov 2026 · Callout seam 5, part 4: cameras in bouts (EarnDuel's seat camera)

His design has no camera control; where his work stops, EarnDuel's is built (Daniel, 26 Nov). In a bout your seat joins
the room's LiveKit room with the grant EarnDuel's seats use; camera and microphone are manual, both off at the start,
from two buttons on his stage controls. The other players in the bout see and hear you, as his stage shows every seat;
viewers never get live video (EarnDuel's broadcast rule). A live camera plays in the seat's camera tile; off, the
profile photo or initials. His equaliser moves only for who LiveKit says is speaking. `apps/web/src/lib/callout/camera.ts`.

## 26 Nov 2026 · Callout seam 5, part 2: playing bouts on our server; real copy counts; photos

- **His bout format** (Daniel, 26 Nov): up to four seats (you, up to three friends, open seats real players may take),
  1, 3 or 5 rounds from a fresh $10,000 each, our round lengths (5, 10, 15, 30 minutes), his start choices (now, in 5
  minutes, in an hour), a coin stake. `apps/server/src/modules/bouts`; tables `bouts`, `bout_players` (migrations `0020`,
  `0021`). A bout room is one heat per round (a new `round` stage), so each round starts fresh accounts; a seat out by
  the guardrail sits out the later rounds. At the start time the server rings the bell with whoever is seated (fewer
  than two in a bout that is not solo: cancelled, stakes back in full).
- **Placed on Edge:** every round's recorded result is now placed on Edge (it was still on profit); a bout's places are
  the average Edge of each seat's counted rounds, then his points (a bout slot, 100/50/25 + 5) and coins (2% burned, the
  stake moved by Edge, prizes from the week's real budget between unlinked seats only, a quarter when practice).
- **Friends** are mutual follows (`GET /v1/me/friends`). Quick duels stay anonymous practice.
- **His screens:** his setup, invites and forfeit ask the server; your seat joins the bout's room at the bell; his
  private show reads the real room; your bout trades go through the room while your paper account is parked.
- **"N COPYING" is real:** a copy-button trade carries the room and seat it copied (`paperMeta.copyOf`); the room counts
  them per seat for the round; none shown at zero.
- **Photos:** a seat's tile shows its profile picture once it is known to exist; initials until then. Viewers never get
  live video (EarnDuel's broadcast rule, decided 26 Nov). Every edit to his code is in `docs/CALLOUT.md`.

## 26 Nov 2026 · Callout seam 5, part 1: watching real rooms; every room ranks on Edge

- **Rooms rank on Edge** (Daniel, 25 Nov): the Paper engine ranks seats by his bout-round Edge (profit over the risk
  taken, his formula now in `packages/paper/src/edge.ts`, shared with the points). During a round by the Edge so far;
  after the bell only an Edge that counts. Each closing fill journals the market's measured volatility, so a replay
  ranks the same. NectarFi venue rooms keep realised P&L. This changes who wins EarnDuel's hosted shows and duels.
- **What everyone sees** (Daniel, 26 Nov, his design; a second exception to rule 2): each seat's Edge and largest open
  trade (market, direction, leverage, entry) go to everyone in the room, opponents included. The account itself
  (cash, fills, risk) still goes only to its seat; the rule 2 tests still guard it.
- **His Live feed shows real rooms:** each live Paper room on the public list becomes one of his shows, fed by the room
  socket. His directing runs on the real numbers; no seat trades by itself; no Zuby ghost until seam 7; the copy
  button's count is real (none shown until the server counts copies); his simulated shows and drifting viewer counts are
  off. Every edit to his code is in `docs/CALLOUT.md`.
- Still to come in seam 5: playing (your bouts as our rooms), bout points, stakes and prizes, camera tiles, and the
  server's count of copies.

## 25 Nov 2026 · Callout seam 4, part 1: points and coins on our server

His Edge, Rating, season points, boards and coin wallet now run on our server (`apps/server/src/modules/points`), by his
formulas with UTC days, checked against his own test values; they reach a page when `/home` switches.

- **Decided (Daniel, 25 Nov):** Rating replaces OpenSkill as a fresh start (old scores kept, ranking no one); seasons
  restart at Callout Season 1, from the Monday Callout goes live (`CALLOUT_SEASON_START`); callout duels, solo sessions,
  quick duels and hosted shows will all count as bouts (NectarFi venue shows stay on realised P&L); the Skill board's
  reference rows are hidden until real.
- **Scored now:** paper trades with a stop and a take, three a UTC day (the rest practice), settled at the exit. Bouts
  (seam 5) and calls (seam 3) join the same Edge log later.
- **Coins:** a ledger against the house (`coin_ledger`, `coin_wallets`; migration `0019`), sign-up coins once the email
  is verified, the UTC daily bonus (none at or above 20,000; a missed day restarts the streak), his shop; a spend can
  never go below zero. Routes under `/v1/me/coins` (`/v1/me/wallet` stays Panta's Solana wallet).
- **His screens:** switches behind `SEAMS.points` make his Rating, season, boards, Edge log and wallet read the server,
  and stop every browser-side score or coin move (his simulation still runs without it: his tests and the parity build).
  Listed in `docs/CALLOUT.md`.

## 25 Nov 2026 · Callout seam 2: the paper account on our server

His Trade screen's "Paper account" (outside bouts) now lives on our server; it reaches a page when `/home` switches.

- **The paper desk** (`apps/server/src/modules/desk`): one Paper engine that runs for good, people joining as they first
  trade. The bout engine's rules without the 25% guardrail (Daniel, 25 Nov): $10,000, the 50× cap, each trade's
  liquidation, stops and takes, fills against the live book after the latency, no fees, never a rehearsal price. Kept
  like a room: a hash-chained journal (`desk_ops`), a saved state every 5 minutes (`desk_state`), and each trade as it
  opens and closes (`paper_trades`); migration `0018`. The engine learned two things for it: a seat can join a running
  round, and a seat can be reset.
- **Routes:** `GET /v1/paper`, orders, closes, brackets and his reset (signed in; orders limited per address), and a
  socket `/v1/paper/live` for what the server does on its own (a stop, a take, a liquidation). The socket rides the
  session cookie, so it only opens from our own web app (its origin is checked).
- **His screens wait for the server** (approved 25 Nov): hold to confirm reads "Placing order…", close reads "Closing…",
  then his own filled step and toasts show the server's numbers; a refusal shows the server's reason. A liquidated trade
  gets a note in his style ("Liquidated"). The switches sit behind `SEAMS.positions` (`src/callout/seams.ts`), as his
  guide asks; without it his simulation runs as before (his 1,263 tests and the parity build are unchanged). Every edit is
  listed in `docs/CALLOUT.md`.
- His paper ticket always trades at 1× (his design); the 50× cap matters in bouts.
- Tests: the desk (orders, server-side stops and liquidation, closes, brackets, reset, another person cannot touch a
  trade, the socket's origin check, a restart), the engine's seats that come and go, and the adapter driving his own
  ticket, close button and reset against a fake server.

## 25 Nov 2026 · Callout seam 1: prices and candles from our server

His Trade screen's market now has a real source; it reaches a page when `/home` switches.

- **Our markets, not his** (Daniel, 25 Nov): the server's list, names and order (Phoenix's perpetuals, kPEPE as it is),
  every one with the kit's neutral dot. His six simulated assets never reach a page.
- **Every timeframe his chart has** (1m to 1D) from our own record only: minutes kept 7 days as before, and each minute
  folded into its hour in a new `market_hours` table kept for good (migration `0017`). Long timeframes start short and
  grow; a paid history provider may come later.
- **Live prices for everyone:** `GET /v1/prices` (each market's live mid, its leverage cap and its volatility measured
  from our last day of record) and a public socket `/v1/prices/live` that sends only what changed, four times a second,
  under the live socket's connection limits. Rehearsal prices are never listed or sent; a book quiet for 15 s is marked
  stale.
- **The adapter** (`apps/web/src/lib/callout/market.ts`) fills his `PAIRS` and candle series and fires his `tick`; his
  code is unchanged. Candles roll on the server's clock.
- Tests: the hourly record and every fold, volatility, the list and the socket (server); the adapter against a fake
  server (web).

## 25 Nov 2026 · A Content-Security-Policy on every page, reporting first

Every page now says which addresses it may load from, connect to and frame (`apps/web/src/lib/csp.ts`): scripts only
from this site, connections only to our server, LiveKit, the broadcast's media hosts and Sentry, frames only from the
venues, no plugins, and no other site may frame ours. It is worked out once at build time, so pages stay static (a
per-request nonce would have rendered every page on each request); inline scripts stay allowed because Next.js writes
them, and the escaping already in the Callout library is what stops injected markup.

It ships **report-only** (Daniel, 25 Nov): nothing is blocked, and each would-be block goes to Sentry. The addresses
that differ per deploy are three build settings (`CSP_VIDEO_ORIGINS`, `CSP_MEDIA_ORIGINS`, `CSP_FRAME_ORIGINS`), and
`CSP_ENFORCE=1` turns blocking on once production runs clean (`docs/DEPLOY.md`). Checked on the production build: ten
pages and the Callout library (Trade, Live, You, at desktop and phone sizes) report nothing, and a deliberate outside
fetch and script are reported.

## 25 Nov 2026 · Callout parity is clean; two clock-dependent tests fixed

- **Parity: 90 screens, 697 controls, 0 missing, 0 extra, 0 errors.** The one design difference was ours: Tailwind's
  reset removed the browser's default heading margins his "New bout" header relies on (30 px shorter than the
  prototype). Inside `.callout` the reset is now rolled back to the browser's defaults (`globals.css`); his code is
  untouched. The 6 remaining size differences are data (which call happens to play first).
- **Server tests survived the end of Season 1.** The scoring and profile tests seed contests dated in Season 1, but the
  board reads "this season" from the real clock, so five of them failed once Season 2 began (16 Nov), on `main` too.
  Those tests now run the server on a clock inside Season 1 (`season1Clock()` in `apps/server/test/seed.ts`). No
  server code changed.
- **The founder's tick test no longer depends on machine speed.** Its pretend clock now starts from the real one; the
  one-line change and its reason are in `docs/CALLOUT.md`.

## 24 Nov 2026 · Callout: the founder's library is in, unchanged, and safe with real names

EarnDuel becomes Callout. The founder's Callout library (his V10 prototype rebuilt as React components: Trade, Live,
You) is copied into `apps/web/src/callout` exactly as shipped, with its assets (`public/callout`), its 1,257 tests
(`apps/web/tests`) and the prototype it was ported from (`apps/web/reference`). It is not on any page users can open
yet: the shipped app never runs its simulation, and `/home` switches to it only once Trade, Live and You run on our
server. Until then it can be seen on a test-only page that exists only in a `CALLOUT_PARITY=1` build.

- **Checked by its own rules.** His code keeps his compiler settings (`tsconfig.callout.json`, referenced from ours),
  and our formatter and linter skip it, so nothing in it was reformatted. His tests run beside ours in one `pnpm test`.
- **Parity check in our stack.** His Python comparison with the prototype is ported to TypeScript and Playwright
  (`apps/web/test/callout-parity`), with his recipes, inventory and in-page rules verbatim.
- **Security.** Where his code builds HTML from text, names, analysts, markets and messages are now escaped as they go
  in, so a name or a message can never become markup. Nothing changes on screen for ordinary text. The edits are listed
  in `docs/CALLOUT.md`.

## 24 Nov 2026 · TypeScript 7, Next 16.4.6, React 19.3.1

The founder's library is built on TypeScript 7, Next 16.4.6 and React 19.3.1; the repository moved to the same versions.
TypeScript 7 has no programming interface yet, so tools that need one (the linter, Next's own check) use the TypeScript
6.0 compatibility package under the name `typescript`, while `tsc` is TypeScript 7 (`@typescript/native`), as
TypeScript's release notes advise.

## 23 Oct 2026 · Cancel is the red button

The cancel mark on a pass was a bare icon. It is the danger button now, with the red border.

## 23 Oct 2026 · A pass is copied, opened and cancelled from icons

The line under the title repeated who was at the door, and each seat carried three worded buttons. The row already says where they are, and the actions are a copy mark, an open mark and a cancel mark.

## 23 Oct 2026 · A seat on the passes page shows a face

The passes list led with the seat code. Each person now shows their profile picture, and their initials when they have none.

## 23 Oct 2026 · The passes page is the seat list

The passes step stacked a door notice, a full-room notice and a boxed list, all saying the same thing. The seats are one list now, and the line under the title says who is at the door.

## 23 Oct 2026 · The pass leaves out the contest sheet

The invite, the wait before a set time, and the door repeated the contest, the format, the mode, the seat, the doors, the round and where it is. The player already has that from the host, so the sheet is gone.

## 23 Oct 2026 · A new pass takes the seat the cancelled one gave up

Cancelling a pass left its seat code on the pass. The next person was given that same code, so they joined this duel and showed on the board, and the round treated the seat as already gone. A cancelled pass no longer holds the code, and a seat is out only when nobody still in the room has it.

## 22 Oct 2026 · A host with the camera off keeps their picture

A host who was not in the field had no profile picture on the programme, so the lobby drew their initials once the camera was off. Their picture is loaded with the seats', and the chair uses it when there is no camera.

## 22 Oct 2026 · On air is the mark on the camera

The desk repeated “You’re on air” above the camera, and the show sent the same line again each time the director cut. The picture already carries that mark, so both are gone.

## 22 Oct 2026 · A picture stays five seconds

A trader's chart, a card, and the return to the faces were each held for ten seconds or more, and the spare time in a round was given to the faces, so a cut felt late. Every picture now gives way within five seconds.

## 22 Oct 2026 · A late frame still moves the clock

The program is drawn on animation frames. When those stop and the page does not count as hidden, the recording kept the last picture, so the clock sat still and then jumped to a later trader. The worker clock now paints whenever a frame is late. A person who is speaking gets moving bars on their camera or picture. A host who is not in the field is on the tape too, so their voice has a face.

## 22 Oct 2026 · The show length is the times the host set

The starting card added a fixed five minutes for a result the host never chose, so a five-minute round with no pre-show read as a ten-minute show. The length is now the rounds, plus a pre-show when one is set, plus a break between rounds when one is set. One trader still reads Solo.

## 22 Oct 2026 · The lobby after the bell is everyone who played

The chairs were the host and the winner, so a host who had also played was on the screen twice and the rest of the field was not. The lobby is one tile each: every trader in the duel, and the host when they were not already one of them. The winner is marked. A camera replaces the profile picture while it is on, and the mic moves only while that person is speaking.

## 22 Oct 2026 · The old split stays off a Paper round

Long or short, the fills, and every entry on the price were still the old broadcast: a card on the left and one round profile on the right. A Paper round does not air that. Those visits cut to the trader they are about, and the picture stays the tape of cameras with that trader's own chart under it. The race, the standings and the winner stay visits on that same picture.

## 22 Oct 2026 · A second place is not a loss-limit

The chair after the winner said the loss limit had sent the other trader home. That line is only for a seat the limit locked. Finishing behind the cut is the result, and the chair stays off. A race airs when one trader's realised profit has moved. A profit under a dollar is written in cents on the cameras, the same figure the standings use.

## 22 Oct 2026 · Realised and open profit, on the watch view

A new trade on Paper cuts to that trader so their chart is the picture under the tape. The old split, the chart beside a round profile, stays off the programme. The tape, the nameplate, the race, the standings and the winner show realised profit and open profit. Realised is what ranks. Open is on the screen and never ranked. The two take turns as the large figure on each camera, so a viewer who stays sees both. The count into a round, 3 then 2 then 1 then TRADE, sits on that same picture.

## 22 Oct 2026 · After the bell, the conversation stays on the programme

The watch view's after-show is the chairs: the host and the winner, then anyone the loss limit sent home, then who is next. A mic lights only while that person is actually speaking, so a trader still talking after the contest — including a host who is also the trader, and so is talking on both chairs — is the picture. The line under the name is the round's own result (realised profit, place, fills, and drawdown when the round recorded one). The demo's score, its scripted question and its copy button stay off the programme.

## 21 Oct 2026 · A dropped line, and a refresh, kept the mic looking on

A poor connection left the camera and mic buttons lit while the capture had ended or LiveKit had stopped sending it, so the room and the recording heard nothing. After the line is back, a capture that is still wanted and is not actually sending is restarted. The recording follows the new capture instead of the one that died. Refreshing the console during a show starts that copy again from the refresh; the show's own recording on the server is unchanged.

## 21 Oct 2026 · One @ on a handle

A seat stores the handle with its @ already (`@amdonatusprince`). The tape, the leaderboard and the winner card were adding another, so the broadcast read `@@AMDONATUSPRINCE`. Each of those now strips a leading @ before it paints one.

## 21 Oct 2026 · The leaderboard, the player camera and the final standings

- **The race stays on the tape.** While a Paper round has a screen on, the caller’s leaderboard is the preview’s panel over the chart: “The race”, each line one trader’s realised profit. The old card-beside-a-camera layout is what a venue room still uses.
- **A player’s camera stays on the tape.** A focus visit is that person’s picture, centred, with LEADER (or their rank) and their realised profit. The other cameras stay on the strip.
- **After the bell the board is the preview’s board.** Rank, picture, handle, a bar, the realised profit. First on a final takes the belt. The winner card reads “WINS THE BOUT · TAKES THE BELT”. There is no EarnDuel score on either.

## 21 Oct 2026 · The broadcast picture matches the watch view

- **The tape is the preview's tape.** Each camera shows the handle, the account (`$10.50K`), the profit and the open
  trade. The leader's camera carries `1 · LEAD`, and the one on air carries LIVE. The source line sits under that
  frame: whose screen, the price, the move, and PHOENIX. The nameplate is the seat, the account and the open trade.
- **The foot is the preview's foot.** Rules are the round length, the leverage cap and that the field is ranked on
  realised profit. The volt block is what is in the market, and after the bell it is the belt. These account figures
  ride the `screen` frame, which only the programme and the host receive.

## 21 Oct 2026 · The Phoenix feed was a dead socket, and the chart was a morning of gaps

- **A silent Phoenix socket is dropped and opened again.** The three sockets to Phoenix were still established and had
  stopped receiving (no frame since 11:09 UTC, while a new connection from this machine got a book at once). Nothing
  closed them, so the reconnect never ran. After five seconds with no frame the socket is cut and dialled again. Until
  it is, a live round keeps the last real book and, past 15 seconds, pauses trading on that market.
- **The on-air chart is the last hour of the clock.** The last 60 recorded minutes reached back through outages of 46,
  45 and 24 minutes, and spacing that span left a hole and pinched the recent candles. A minute inside the hour with no
  print stays empty. Rehearsal prices, which fill in while Phoenix is down, are not drawn on the programme.

## 21 Oct 2026 · The round switches again, and the chart is the hour

- **The caller is back during a round.** The watch view stays the picture between visits. A visit, a duel, the two-minute
  standings and a trader opening a trade (their chart, held 12 seconds) air again. Holding the screen for the whole
  round left the programme on one chart, which is not how the show ran before.
- **The on-air chart is the desk's chart.** It draws the last hour of one-minute bars from the recorded live book, with
  this session's bars on the end. A minute with no print is left empty. The tag says 1m. The last five minutes of
  five-second bars, packed edge to edge, read as a staircase and stopped whenever the book went quiet.

## 21 Oct 2026 · The watch view on the broadcast

- **A Paper round airs the trader's own screen.** The founder's watch view (Watch view v5) replaces the four tall
  cameras during a round. The main picture is one trader's chart, full frame: the last hour of one-minute bars, their
  open trade's entry, liquidation, stop and take lines, and the last price. A tag above it says whose
  screen it is. Their camera, name, position and banked profit sit bottom left.
- **Every camera rides a tape across the top.** The heat's cameras sit in 16:9 cells, best first by realised profit
  (the ranking stays the same; the watch view's EarnDuel Score is not used). Each cell shows the trader's banked and
  open profit and their fills. A volt ON SCREEN frame marks whose screen is on air and glides to the next one on a cut.
- **The server sends the screen.** A new `screen` channel carries the terminal of the seat on program (the director's
  cut, else the leader) once a second while a Paper round runs. It reaches the host and the stage only, never a seat or
  a viewer (rule 2). Without it (a venue round, or no prices yet) the round airs the four cameras as before.
- **The watch view's furniture.** The tape layout has its own furniture. The bug moves top left with LIVE and the
  watcher count. The round clock is top right. The foot carries the room's rules, the leader on volt, and the room
  with its sponsor. A lower third takes the foot while it is up, and the host's layer switches still turn each piece
  off. The host can force the layout from the director's controls (Watch · their screen).
- **Every countdown is LED digits.** The clock on the scorebug, the tape's clock and the bell's 3·2·1 use the design
  system's seven-segment digits. They are signal while running, amber in the last minute or when paused, violet on the
  break, and volt at the bell. The round starts on a volt TRADE slab instead of GO.
- **Alerts are a tag and a line.** An alert is now its kind on a chip in its colour with the line beside it, centred,
  one at a time. On the tape it drops in under the screen tag.
- **The standings and the result are the watch view's leaderboard panel.** Each row has a rank, the trader's picture
  in a ring, their name, and a bar of their result against the biggest on the board. Their banked figure sits beside
  it, with open P&L (or a venue's per cent) under it. A volt LEADER or green THROUGH pill marks the row. Rows still
  slide when a rank moves.
- **Between visits the screen is the picture.** The watch view is what airs when no card is up. A visit, a duel, the
  standings and a trader opening a trade still take the programme, then it comes back to the screen.
- **The bell's moments keep the furniture.** In a Paper room, the time, the standings, the result and the champion
  keep the camera tape, the bug and the rules bar around them. The clock reads the round that ended, OVER, at 00:00
  in volt.
- **The champion is the winner card.** It is centred: their picture in a volt ring, the call in volt, and the name
  large. Three cards come from the board: realised profit, place out of the field, and fills. A pill says how it was
  ranked, and the rest of the field sits under it.
- **The nameplate's open figure is the account's.** It shows the open P&L of every trade the trader has, the same
  figure as their camera cell.
- **The header shows the mark alone on smaller screens.** The EarnDuel wordmark appears beside it only when there is
  room next to the menu and the account controls.
- **The break shows who is up next.** When the next table is drawn, the break shows its title and each trader's
  picture with what they banked. The foot says who the last round sent home, then the table size, the round length,
  and how many go through. With no table drawn yet, the path to the final shows as before.
- **Time is a bump.** The round's name in volt sits over a large "Time" with a volt rule.
- Not carried over from the watch view: copy trading, the EarnDuel Score, the scripted pot and on-air chat. They have
  nothing behind them, and rule 3 keeps made-up facts off the screen.

## 19 Oct 2026 · Real prices, the host's camera, actions on the right, phones

- **Notifications can be deleted.** Each one has a delete control, and Clear all removes the list after a confirm. Only
  your own are removed. The bell count follows.
- **Cancelling a pass tells the person.** Someone invited by @handle gets the same bell and email as the invite:
  the host cancelled their pass, and the link no longer opens. A pass sent only by name has no account to tell.
- **A pass list matches the seats.** The handle box takes at most as many people as the contest has seats left, and
  says so. Send sits on the same line as the box. Each sent pass has Cancel: the link stops and that seat is free again.
- **Passes and the Lobby are steps now.** The steps read The room, Passes, Lobby (Go live left the stepper: it is in
  the console). The step you are on is volt; the ones after it are plain until you reach them. Continue moves Passes to
  the Lobby, and the Lobby to the console, where the show starts. Back, on the left, goes a step back (the Lobby to
  Passes, Passes to the room's settings when the room has them). The Passes and Lobby tabs, the
  "seats to fill · open seats never block Go live" line, and Back to the console are gone. Dashboard is outlined in
  volt.
- **Several people on EarnDuel in one go.** The handle box takes `@donatus, @ral`: each handle shows who it is and
  whether they can have a pass, and Send invites them one by one, so each gets the same bell and email as a single
  invite. Any the server refuses stay in the box with the reason. Send several at once is only on By name and email.
- **Passes in the Seats sheet is outlined in the primary color.** The arrow sits on the right of the lobby
  count and uses the same volt border as Back, so it reads as the way to the passes.
- **Back on the console is outlined in the primary color.** The border and the label use the same volt, so the way out
  is the marked control in that bar.
- **The program bar no longer names the picture.** PROGRAM, STANDBY (and ON AIR, OFF AIR, REC), and
  1920×1080 · 30 fps are gone. Back stays. The dock still shows when a recording is running.
- **The console has a Back control.** It sits in the program bar and returns to your contests, so leaving does not
  depend on the browser's arrow. On a phone it is the arrow alone.
- **A duel can be deleted before it goes on air.** More, under Standings, on the host console. The passes stop
  working and it leaves your contests. A show that has started stays; end that one instead.
- **The table panel is off the camera.** A trader's camera showed who else was on the call and a switch to stop
  hearing them. The mic already sends their own voice, so that panel is gone on the pass and on the desk. They still
  hear the host and the other traders. Message the host is gone from that card too. The host can still mute the
  seat.
- **Long lists are six at a time.** Notifications, recent results, the Hosting and Played lists, callouts, prediction
  lists, and the admin tables share one page control (Previous, the count, Next). A list of six or fewer shows no
  control. The leaderboard keeps its own page of 25, with the same control.

- **Practice prices are off on this machine.** The local server was set to rehearsal, a made-up walk, so a desk could
  show prices that were not the live book. It now asks Phoenix for the book (`ED_PAPER_FEED=phoenix`). Rehearsal stays
  in the code for tests and for a machine with no internet; it is not what this server uses.
- **The stand-in venue page is gone.** `/dev/vcp` and `/dev/vcp-widget` drew a made-up session and a fake venue widget.
  A real contest uses the venue's own page. The protocol client that talks to that page stays.
- **The host sees their camera on the desk.** A host who plays had the camera switches on the console dock, and the
  trading desk covered that dock, so they could not see or turn on their camera while the other trader could. The desk
  now shows their picture, with camera, mic and device choice, on the same connection the console already publishes.
- **The action sits on the right.** Save profile was already there. The same row is used for a new callout, a solo
  session, keeping a result, a rematch, taking a seat back, linking a venue, the broadcast, a profile's Edit and Share,
  and Try again when rooms do not load.
- **A phone can set up a contest.** The three steps stay on one line on a normal phone. The show drum keeps each column
  wide enough to read (Paper, 30 min) and scrolls sideways on a very narrow screen, instead of cutting the values down
  to a few letters. The desk's top row wraps instead of pushing the page sideways.

## 18 Oct 2026 · Beta feedback: one recording, the host's devices, faces for cameras that are off, Realised / Unrealised

- **Nothing downloads by itself.** Finishing the show used to download the host's copy on its own. Now it waits for
  **Save to this device** in the wrap-up. Finish with a copy never saved first says it will be lost
  (**Leave without saving**), and leaves on the second press.
- **One recording a show, from Go live.** A show could end with two files (1 min and 16 min): the server started its
  broadcast again at the bell whenever the first had ended or failed, and the host's copy could be stopped and started
  again from the dock. Now the server's broadcast starts by itself once a show, when the doors open
  (`ED_BROADCAST_START=bell`: at the bell's countdown), and is never started again by itself (`broadcast.autoStart`).
  The host's copy starts when the console sees the room go from draft to on air and runs to the end. **Record** no
  longer stops it; it only starts one when none is running (a console opened on a show already under way). A broadcast
  that crashes mid-show and comes back by itself still makes a second file: that is the restart that keeps viewers
  watching.
- **The host chooses their camera and mic**: **Devices** on the dock, switched live (a camera that is on changes at
  once), kept in this browser (`earnduel.host` `devices`). Like the trader's, the lists never ask for the camera or mic
  themselves; a device has a name once the host has allowed it.
- **A pass shows no web address.** The host's pass sheet had the link in a box; it is a **Copy link** button now, and
  the code on the pass carries the link. The pass email no longer prints the address in its footer (the button and the
  code on the pass open it; the plain-text email keeps the link, as it has no button).
- **A camera that is off shows the person's profile picture** on the broadcast (and so the host's program and the
  recording, callouts included) and on the host's seat tiles, instead of initials or a frozen frame. A camera switched
  off now counts as no picture (it drew its last frame). The pictures come by room and seat, so whose account sits in a
  seat still never leaves the server: `GET /v1/rooms/:id/faces` (the seats with a picture) and
  `GET /v1/rooms/:id/faces/:seat` (the picture, with CORS so the canvas can still be recorded). It is the picture the
  person shows everywhere on EarnDuel: the one they uploaded, else their Google one. A Google picture is fetched by this
  server (Google's addresses only), shrunk like an upload and kept in memory, because the canvas cannot draw a picture
  from Google's address without tainting the recording. A seat with neither keeps its initials.
- **Realised / Unrealised** on the trader's bout card, side by side, in place of "Realised profit: this is what ranks"
  and "Open trades … · counts when you close" (the meaning is in each figure's tooltip). The round summary says the same.
- **A callout’s console opens.** A room kept with an old difficulty (`easy` or `hard`) was refused by the strict room
  response, so the host page said the room did not load. That field is dropped when the room is read. Linking a pass
  writes `pass.kept`, and claiming a room writes `room.claimed`; the ledger now accepts both, so the console’s activity
  can load.
- **Save profile sits on the right** of the profile card in Settings.
- **A duel pass prints no web address, and no “Admit two · Duel”.** The page and the ticket already say it is a duel
  between those two. The stub is the code and the QR code, filling that side; the address stays in the QR.
- **The desk chart on rehearsal prices is that series alone.** 1 m and 5 m used to continue the recorded live book,
  then draw this session’s bars on the end. With rehearsal prices (a practice walk, not that book) the join was a
  spike, the scale blew out, and a gap in the recorded book showed as a hole. Rehearsal now draws this session only.
- **A loss is red, a profit green, everywhere.** The bout card's leader line was always the brand's yellow-green, so a
  leader at −$20 read as a gain; each figure there is now coloured by its own sign. Available to trade is no longer
  green (it is a balance, red only when below zero). A $0.00 result is neither (the round result, a profile's results
  and the venue board treated zero as a profit).

Tests: `broadcast.test.ts` "one recording a show", `profiles.test.ts` "the show gets a seat’s picture by room and
seat", `packages/stage/test/face.test.ts`.

---

## 18 Oct 2026 · The Predictions tab, the market pass, and no half-made markets

- **No "Being made" for a market only quoted.** Someone who got Panta's quote and stopped (not enough USDC, changed their
  mind) saw a card they could not open. A market is now shown only once its transaction was sent (then "Finishing", to its
  maker, while Panta registers it). They can start again at once. An unsigned quote holds the market from other makers for
  3 minutes (its transaction's blockhash lasts about one), a sent one for 10; a maker whose own sent transaction is still
  being registered cannot start a second (it would pay twice).
- **The cover is a market pass:** the boarding pass's artwork (the notched ticket, the holo strip, the mark, a stub with a
  QR of the duel's page) with the traders' pictures (their uploaded ones; initials otherwise), "VS" or "against the field",
  the question, and the contest, time and mode on the stub. **Fallback:** if it cannot be uploaded, a plain EarnDuel
  market pass is, uploaded once and its address kept (`app_settings`); only if both fail is the market held up. The
  cover's address is kept on the market (`prediction_markets.image_url`, migration `0013_market_covers`) and shown on the
  cards.
- **Play has two tabs: Duels and Predictions** (`/play?tab=predictions`). Predictions shows the open markets across every
  upcoming duel, soonest to close first, with YES / NO right on the card (the bet sheet opens in place) and a link to the
  duel; the upcoming duels to make a market on; and the activity: "@ebuka made a market", "@dina made a bet",
  "Resolved YES", with how long ago. A bet names who, never how much or which side. "My predictions" links /predict.
  New routes: `GET /v1/predictions/markets`, `GET /v1/predictions/activity`. Tests: `predictions.test.ts`.

---

## 18 Oct 2026 · Making a market: only what Panta needs, and the checks Nectar makes

- **Panta gets only what it needs:** the question, the short rule, one source (the result page, which links the signed
  JSON), the times, the picture, the type and the region. No title and no description are sent (Panta writes text into
  the create transaction, which has 1,232 bytes in all). The unused description is gone from the template.
- **The create transaction is held to what was quoted** (as the Nectar mobile server does): the build must name the same
  market address and the same fee as the quote, and the transaction must have exactly one Panta instruction, which names
  that market and is signed by the person's wallet. Anything else is refused before the wallet sees it. Test:
  `predictions.test.ts`.

---

## 18 Oct 2026 · A market's text fits on chain

- **Making a market failed:** "Panta's transaction was not passed on: it is 1735 bytes; the limit is 1232". The log
  (now with the transaction's makeup) showed Panta's instruction carrying 1,060 bytes: Panta writes the question and the
  rule into the create transaction. Ours were about 880 bytes together (the rule alone 788, or 1,080 in Hard), so the
  transaction could never have been sent: a v0 transaction is still capped at 1,232 bytes (only the new v1 format may be
  4,096, since 15 Sep 2026). Our check was right to refuse it.
- **The question** is shorter: `Will @alphar win EarnDuel's "Panta Test" on 18 Oct 2026?` (the market shows its own
  times).
- **The rule** no longer repeats the question. It says how the contest is decided and names the result page, which has
  the rules in full and the result:
  `Per the result at earnduel.com/r/rm_…: best realised profit after fees wins[; Hard mode, under 75% of a round with a
trade open is out]. A tie at the top has no winner. Not ended by 18 Oct 2026 15:03 UTC: NO.`
- **A budget:** question and rule together are at most 340 bytes (`TEXT_MAX`), measured from the refused transaction (the
  rest of it takes about 860). Every question fits with ordinary names in both modes; names too long to fit (a 48-character
  contest name with 21-character handles) are refused before Panta is asked (`text_too_long`).
- **The log** of a refused transaction now has its makeup (`shape`: format, size, signers, accounts, each instruction's
  program and data size).

---

## 18 Oct 2026 · The podium's colours, and one video button

- **The podium** coloured the winner's line green for being first, so a winner who finished down read "−$2.10" in green.
  Each line's colour is now its money's: a profit green, a loss red, nothing for even. A trader out under a Hard contest's
  time rule reads "Out" in place of a place.
- **No video downloads by itself.** Finish used to download the host's own copy on the way out; it no longer does.
- **One video, one button.** The wrap-up offered two (the server's recording and "on this computer"), and the console's
  top bar had a third. Now there is one, **Download the video**: the server's recording, the program as it aired with
  every graphic and the sound. Only when the server made none (no broadcast, or it failed) does the same button download
  the host's own copy, and the wrap-up says to download it before Finish. While the server is still writing the file it
  says so.

---

## 18 Oct 2026 · The desk's chart: holes, decimals and width

- **Hanging candles.** The recorded history had a 56-minute hole (the server was not running), and the chart library
  draws no gaps in time: it put the bars after the hole right next to the bars before it, so the price seemed to jump and
  the new candles hung above the old ones. On 1 m and 5 m a missing minute is now an empty place: a hole looks like a hole
  (up to 240 places; a longer hole is drawn that wide). Test: `apps/web/test/candles.test.ts`.
- **Decimals.** The axis and the price tag were rounded to two decimals, so JTO at 0.4485 read "0.45" twice on the axis.
  They now use the same decimals as the price over the chart (`priceDecimals`, next to `price` in `lib/format.ts`).
- **Width.** A history shorter than the chart's width at a readable bar width was pinned to its first bar and filled only
  the left part. It is now spread across the width.
- **History refreshed every minute** while the desk is open. It was read once, and the session keeps only its latest hour,
  so a desk left open longer would have had a hole between the two.

---

## 18 Oct 2026 · Easy and Hard modes replace the 75% mark

Every contest used to count how long each trader had a trade open, mark anyone under 75% on the final board and keep their
place, while the leaderboard put the same people last. The two did not agree. Now the host picks a mode (decided with the
owner, 18 Oct):

- **Easy** (the default): no time rule. Nothing is counted or shown; the best realised profit after fees wins.
- **Hard**: in each round a trader must have a trade open for at least 75% of the time (counted after the first two
  minutes). Under that they are **out of the ranking**: listed after everyone still in, with no place, never go through and
  never win. In a duel where the trader with more profit is out, the other wins; if everyone is out, nobody wins. Points are
  the same in both modes (an out trader gets no place points, as before).
- **Live meter (Hard):** the trader's desk shows "Open time 82% · need 75%", amber when under. It travels in the trader's
  own account frame, and in the host's book (the HUD's OPEN TIME cell); nobody else sees it (rule 2).
- **Where it is chosen:** the room form ("Mode", Easy preselected; editable until the doors open) and the callout form.
  Quick duels and solo sessions are always Easy. **Open Floor is always Easy**: its trades are on each trader's own
  exchange, so open time cannot be counted (the server refuses Hard there, `floor_is_easy`).
- **Where it shows:** the boarding pass, the rules sheet, the callout page, the show page and the duel cards; on the final
  board, the broadcast, the wrap-up and the result page an out trader shows "Out" and no place.
- **Prediction markets:** `RESULT_RULE` became `resultRule(mode)`; a market's rule names the mode and, in Hard, how an out
  trader counts for each question. The public result carries `mode`; an out trader's `place` is `null`; the winner is the
  best trader still in. Results published before modes keep their marks and places as they were.
- **Data:** `room.mode` (absent = Easy, so every existing room is Easy); `callouts.mode` (migration `0012_callout_mode`).
- Tests: `activity.test.ts` (Hard and Easy order), `api.test.ts` (defaults, Open Floor, fixed at the doors; who goes
  through), `results.test.ts` (Hard result, everyone out), `predictions.test.ts` (a Hard market's rule).

---

## 18 Oct 2026 · The trader's ticket above the camera

- On a desktop the trader's right column was the timer, the camera, then the ticket: the ticket sat below the fold. It is now
  the timer, the ticket and account, then the on-air note and the camera. A phone is unchanged (the camera is on the Seat tab).

## 18 Oct 2026 · Markets say they are about an EarnDuel contest

- **The question** names the contest: `Will @alphar win the EarnDuel trading contest "Panta Test" on Sun, 18 Oct 2026, 13:30 UTC?`.
  A market lives on panta.market, away from our pages, so it has to read on its own. The title says `@alphar wins EarnDuel's
"Panta Test"`; the cover keeps the short title, because it names the contest underneath.
- **The rule** (`RESULT_RULE`, also on the public result page) is written for someone outside EarnDuel who settles it: "trader"
  and "contest" in place of "seat" and "show", the 75% rule said in words ("had a trade open for less than 75% of a round"),
  no "as the broadcast crowns it", and the "not ended by" sentence said once.
- **`pnpm keys:gen --only result`** prints `ED_RESULT_KEY` alone, for a server that already runs with the other three keys.
- **The create sheet and market cards** say "EarnDuel contest starts …" in place of "event …".
- **No real market with private sources.** A market made from a local server named `http://localhost` pages as its source of
  truth: nobody outside can open them, so Panta could never settle it. Preview and create now refuse (409
  `private_sources`) unless the sources are public https addresses. A fake Panta (tests) or a `pk_test_` key may still use
  local addresses. Test: `predictions.test.ts`.

## 18 Oct 2026 · UI fixes from a review at phone width

- **Pass header on a phone:** the back-to-dashboard button and the seat pill pushed the show name off the bar. The button
  is an arrow only below `sm` (its label stays for screen readers), the seat pill shows from `sm`, and the name takes the
  room that is left.
- **Closing buttons on the pass** ("See the result", "Back to the main page") fill the width on a phone instead of
  hanging off to the right.
- **One upcoming duel** in the carousel was drawn at 86% of the width, as if more were hidden. A lone card is full width
  (up to 520 px).
- **The show page** (`/s/[room]`) says whether the host trades in it ("Hosted by @x, who trades in it too") and lists the
  traders ("Traders · 1 of 2", the host marked). `showView.hostPlays` carries it.
- **Callouts panel:** an accepted callout set for a time was listed twice on /home (in the panel and in the "starts in"
  banner). The banner keeps it.

## 18 Oct 2026 · A trader's duels on their own /home

- An invited trader saw nothing on /home for a duel they play in. Their dashboard now shows it the way a host's does: "You're
  playing · starts in 5 h 29 min", then "Doors open: take your seat", "On air: back to my desk", each leading to **their own pass**
  (their side of the show). The room list (`GET /v1/me/rooms`, `MyRoom.pass`) carries the address of the person's own pass in a
  room they play in (never anyone else's). Up to three duels, the most urgent first. Test: `upcoming.test.ts`.

---

## 18 Oct 2026 · The lobby after the show; a Dashboard button on every page before the console

- **The lobby after the round.** When the final round's clock runs out, the result is final and the show ends exactly as before
  (scoring, the public result, the broadcast's tail), but the **call stays open**: everyone who held a seat, and the host, can
  stay and talk until the host ends the show, or until `ED_LOBBY_MIN` minutes pass (default 30; 0 turns the lobby off). The room
  carries `lobbyUntil` while it is open. A host who ends the show mid-round, and a quick duel (no call), get none. Video access
  (`POST /v1/rooms/:id/realtime`) is allowed for a seat or the host while the lobby is open; the host's `close` (End the show)
  closes the lobby and deletes the call; a minute sweep closes forgotten ones (`closeDueLobbies`). Migration: none (a field on the
  room's document). Tests: `lobby.test.ts` (4).
- **Invitee**: a lobby screen (`guest-pass.tsx` `Lobby`) in place of "thanks for playing": their result card, the camera/mic and
  table-talk card, "See the result", and **Leave · back to dashboard**. It keeps asking the server while the lobby is open, so the
  end is heard. **Host**: inside the console's "The show is over" panel, a lobby block: who is on the call (and who is speaking),
  a mic to talk, and **End the show for everyone**. (The console's layout is otherwise untouched.)
- **A Dashboard button** (`account/back-to-dashboard.tsx`: Dashboard when signed in, Main page for a guest) on every page before the
  console: the contest pages (New contest, the room's settings, Passes and its Lobby tab; in the trail's end), the invitee's pass
  (in its header, every step), a callout's page, and a listed show's page. Not the console, the trader's desk or the result page.

---

## 18 Oct 2026 · Upcoming duels as a carousel (landing and Play); a real lobby; the invitee's upcoming screen

- **Upcoming duels** are one full-width card of duel tiles with arrows (and swipe on a phone): `DuelCarousel`
  (`components/duels/upcoming-duels.tsx`). On the **landing page** it sits right under the hero, read-only for guests ("Sign in
  to make a market"). On the **Play** page it is the first thing, for signed-in people: the duels they are not in, each with
  "Make a market · earn fees" where markets are on. It is gone from /home (the nav's Play tab is where signed-in people see them).
- **/home** no longer shows a "Continue setting up" card for a duel set for a time that has not gone live (it led to the console,
  which waits for the time); the scheduled notice with its countdown stays.
- **The host's Lobby tab** (Passes step) is a new panel (`host/lobby-panel.tsx`): a seat meter, then one card per seat (the host's
  own seat, then each pass) with where the person stands and, once the doors are open, Let in / Send back / Remove. The old tab
  reused the console's Seats sheet, which depends on console-only styles, so it was unstyled on this page.
- **The invitee's pass for a duel set for a time**: an upcoming screen (`guest-pass.tsx` `Upcoming`): the duel, a countdown to the
  doors, the seat (claim it, that is all), the facts, and **Back to dashboard** (Back to EarnDuel for a guest). No camera, video or
  door before the time; at the time the usual steps take over.

---

## 18 Oct 2026 · A scheduled duel cannot go live before its time; a countdown on the passes page; a notice on /home

- **Go live waits for the set time.** For a duel set for a time, the server refuses to open the doors earlier (`POST …/doors`
  answers 409 `too_early`), as it already did for the first bell. Before, only the bell waited, so a host could go live and land
  in the console hours early. The doors open at the set time, then the bell rings when the host is ready.
- **The passes page** (`/host/<room>/passes`): the Go live button is off until the time and reads "Goes live in 1 h 20 min"
  (a live countdown), with a notice saying when it unlocks; passes can still be sent meanwhile. The console's own controls (the
  slider and the doors bar) wait the same way, so opening the console directly does not get around it.
- **/home** shows a notice for each of your scheduled duels that has not gone live (the next two): "goes live in …", then "Time to
  go live" when it comes, leading to the passes page. The room list now carries `startAt` (`MyRoom`).
- Tests: `live.test.ts` "a show set for a time" (rewritten; doors and bell both wait) and "the bell is still refused if the host
  moves the start later".

---

## 18 Oct 2026 · Prediction markets on Panta (real USDC; off by default)

The spectator redesign (the plan: `~/.claude/plans/so-this-is-like-starry-pillow.md`). A spectator who is not in a duel can make
a market on it from a template and others can bet; Panta holds the money and settles from the duel's public result. It is
walled off from the paper game and does nothing unless `ED_PREDICTIONS=1`. Details: `modules/predictions/README.md`.

- **The public result** (`GET /v1/results/rooms/:id`, signed JSON; the plain page `/r/<room>`): frozen when first published,
  the places as the broadcast announced them (the 75% open-time mark shown, never moving a place), a tie or no show = no
  winner. Signed with a new `ED_RESULT_KEY` (kid `result-…`), published at `GET /v1/results/jwks.json` so the three keys
  NectarFi reads are unchanged. `keys:gen` makes it too.
- **A wallet registered to the account** (Settings → Account, and as a step when making a market or betting; sign-in is
  untouched and never needs a wallet): connect with ConnectorKit (`@solana/connector` 0.3.0, as in Metis) and sign one free
  message (or, for a wallet that cannot, a transaction that is never sent) to prove the address. One wallet, one account;
  replace or remove it any time.
- **Markets** (`modules/predictions`): templates (wins · beats · top N · ends in profit · wins by more than $N), made from the
  room's facts; one market per question; Panta's quote and unsigned create transaction; buy YES/NO while Panta's first phase
  lasts and before the duel starts; claim winnings and creator fees; a minute sweep reads the markets and tells holders and the
  maker when one resolves. Only for scheduled, listed duels and callouts; the people in the duel and blocked people are
  refused. Region block (`ED_PREDICT_BLOCKED_REGIONS`).
- **`packages/solana`** (new, no dependencies): base58 and the v0 transaction format written by hand, byte for byte the same as
  `@solana/web3.js` (golden test); the static checks a transaction must pass. The server builds with it and the browser checks
  with it. The browser also simulates every transaction and compares the wallet's accounts before and after
  (`apps/web/src/lib/solana`). `POST /v1/solana/rpc` is the only way to Solana (a few methods; a send only from the person's
  own wallet).
- **Web**: Markets on `/s/<room>` and a callout's page; Predictions (`/predict`: bets, claims, markets made, creator fees);
  "Make a market · earn fees" on upcoming cards; a Wallet card in Settings; terms gain a real-money section.
- A create whose browser closed before Panta was told is finished by the minute sweep (the transaction's signature is kept as
  soon as it is reported; migration `0011_market_signature`). Markets are read from Panta by id only, never by listing its catalogue.
- Migration `0010_predictions`. Tests: `predictions.test.ts` (12), `panta-client.test.ts` (5), `results.test.ts` (3),
  `packages/solana` (13), `solana-check.test.ts` (8).

---

## 18 Oct 2026 · A show set for a time cannot start before it

- The owner's rule: if a duel is scheduled, the bell cannot ring until the time the host set. The doors may open earlier
  (the pre-show); the first bell (`ring`, and the countdown that ends in one) is refused with 409 `too_early` until then. A
  show set to "now" has no wait. The doors bar shows "The bell can ring from 20:00" and keeps the bell off until then; New
  contest says so under the start time (it used to say a scheduled time only reminds the host).
  `rooms/service.ts` `tooEarly` (it now covers Go live too: see the next entry up). Test: `live.test.ts` "a show set for a time".

---

## 18 Oct 2026 · Upcoming duels (Panta, phase 1: no money yet)

The first step of the spectator redesign (the plan: `~/.claude/plans/so-this-is-like-starry-pillow.md`): a list of duels
coming up, a page for a listed show, and a switch for hosts. Nothing here touches money or Panta yet.

- **`GET /v1/upcoming`** (public): live and upcoming duels, on air first then by start time: accepted callouts' rooms and
  shows their hosts listed. Signed in, the person's own duels are left out. **`GET /v1/shows/:id`** (public): one listed
  show's page. Contract first (`contract/src/social.ts`, `upcomingRow`, `showView`).
- **Listing a show**: `room.listed`, set on New contest ("List this show publicly", under When, only with a set time) or in
  the room's settings; the server refuses it without a time (400 `list_needs_time`) and unlists a show moved to "now". A
  callout's room is listed by being a callout.
- **What a stranger sees**: handles and pictures (a private profile shows no name), the time, the format, the seats. Guests
  with no account are counted, never named. `social/upcoming.ts`; `rooms/involved.ts` is the one "is this person in this
  duel?" check (the host, a seat, a pass), which prediction markets will use to refuse anyone involved.
- **Web**: an **Upcoming duels** section on `/home` (below the callouts), the same list read-only on the landing page for
  guests (it replaces the callout-only list), and **`/s/<room>`** (a callout's room sends the visitor to `/x/<callout>`).
  `/s/` is kept out of search engines like `/x/`.
- Tests: `upcoming.test.ts` (6).

---

## 18 Oct 2026 · The trader's camera under the timer; each trader's chart in the console; the programme airs it on a new trade

- **The trader's screen (desktop).** The right column is now: the timer, then the on-air note and the camera, then the trade
  ticket and the account (the camera was under the account). A phone is unchanged (the camera is on the Seat tab).
  `guest/desk/trader-desk.tsx` (`bout`, `controls`, `media`).
- **The console has Charts** (a rail item and sheet, Paper shows only): one tile per trader with the market they are on,
  its candles, and their open trades as lines (entry, liquidation, stop, take-profit; a line far outside the candles is
  pinned to the edge with an arrow so it does not flatten them), and **Realised profit / Unrealised profit** beneath,
  green and red. `host/producer/trader-charts.tsx`, polled every 2 s while the sheet is open.
- **Route `GET /v1/rooms/:id/seats/:seat/chart`** (`seatChart`, contract first): the trader's terminal, for the room's host
  only (a seat's, a viewer's or no token is refused 403). It is the same facts the programme's `terminal` cue carries, now
  one schema (`terminalFacts` in `contract/src/live.ts`) used by both. Never on the live socket's seat channels, so rule 2
  holds: the host's console is the founder's exception (8 Oct 2026). `engine/actor.ts` `chartOf`.
- **The programme airs a trader's chart when they open a trade** (auto director only): cut to their camera, their window
  held 12 s, once a minute for each trader and once every 30 s for the show, replacing a rotating card but never a title,
  result or champion, and not while the host has pinned the director. `engine/director.ts` `onFill`.
- Tests: `live.test.ts` "a trader's chart is the host's alone", `director.test.ts` "a trader opening a trade airs their own
  chart", web `trader-chart.test.ts` (3).

---

## 17 Oct 2026 · A callout's margin when the opponent was marked out; the challenger can always open the console

- **The duel pass showed Margin "—".** The margin was the winner's profit over second place, but second place was taken
  only from seats not marked out (the 75% open-time mark), so a marked-out opponent left nobody to compare with. The
  margin now compares the winner (the best finish not marked out) with the best profit among the others, marked out or
  not; when the winner made no more than that, there is no figure (never a negative one). One function
  (`social/callouts.ts` `marginOf`) serves the result notification and the card. Test: `margin.test.ts`.
- **The challenger could not open the console** of a callout's room. The room is made when the other person accepts, but
  the account's room list (which carries the host key) was fetched once and never again, so a page opened before the
  accept had no such room and "Open the console" stayed disabled. `OpenConsole` now asks again on arrival and every 2 s
  while the room is missing; the console's gate (`HostAccess`) refreshes the list on arrival and waits for it instead of
  flashing "not the host".

---

## 17 Oct 2026 · Quick duels (no account)

Anyone can start a 1-on-1 Paper duel from the landing page with a name and a round of 5 or 10 minutes, send one link, and
play it. Practice only: it never scores (`scoring/results.ts` `realFinishes`), keeping a result is refused, and it is
not listed anywhere public.

- Contract: `POST /v1/duels` (`createDuel`), `duel` on the invite view, an optional `name` on `inviteJoin`, room origin `quick`.
- Server: `modules/rooms/duels.ts`. The server owns the room (nobody hosts it): 2 seats, no breaks, the doors open at once.
  A player who says ready is let in; the bell rings by itself (the usual countdown) when both are in; a duel nobody finishes
  joining closes after 30 minutes (the minute sweep). No broadcast or recording, and no video: the server refuses a duel
  seat's video pass (`no_video`) and the pass view says `realtime: false`. Limits per address `ED_DUELS_PER_HOUR` (6)
  and open at once `ED_DUELS_OPEN` (200; past it `createDuel` answers 503, declared in the contract).
- Web: the landing box (`landing/quick-duel.tsx`: the guest box's twin, the same card under it in For guests), and in the pass page the opponent's name field, "I'm ready" instead of
  the camera check, the link to send (copy, share, WhatsApp, X), the wait screen, no camera card on the desk, Rematch at the end.
- The end of a duel says the result is final and was practice (no replay is promised: a duel is not recorded); a duel
  that closed unstarted says why (no host closed it).
- A number setting left blank (a host's dashboard, a copied `.env.example`) now counts as unset and takes its default;
  before, a blank limit stopped the server at start.
- Tests: `apps/server/test/duels.test.ts` (3, with "a duel has no video").

---

## 16 Oct 2026 · One way in: Get started

- The landing page offered **Create an account** and **Sign in** side by side (in the header, the first screen and the
  closing section), which lead to the same place: one email code or Google, new or returning. Each pair is now one
  button, **Get started** (`landing/landing.tsx`).

---

## 16 Oct 2026 · Phoenix: a quiet market is no longer taken for a missing one

- **The flapping in production's logs** ("no live book, sending rehearsal prices" / "live book is back", over and over):
  Phoenix sends a market's order book only when it changes, and a quiet market's went up to 14.6 s without one
  (measured), so after 5 s the feed took it for missing and sent rehearsal prices until the next change. Its `market`
  channel, though, speaks for every market about every second. Now a market is live while Phoenix is heard from on any
  channel, and its last book, still its book, is said again when it has been quiet for 2 s (so it never goes stale
  either). Rehearsal prices come only when nothing is heard about a market for 5 s (its socket down, or no book ever),
  and a new market has those 5 s to hear first.
- **One socket per market was more than Phoenix allowed one address** (one of 51 kept failing, "socket error" every
  30 s): markets now share sockets, 20 to a socket (3 for 51), each subscribing its markets again when it reconnects.
  Checked against Phoenix for 60 s with all 51 markets: every market live with a book, no switch to rehearsal, no
  socket error.
- The log says which market switched, and a sign-in email that was not sent says why in the line itself
  (`sign-in email not sent: <why>`).

---

## 16 Oct 2026 · The chart has history, recorded from Phoenix's own book; no more jumpy loading

- **The server keeps each market's price history**: every market Paper lists is listened to all the time, show or no
  show, and each minute's mid (open, high, low, close) is a row in `market_candles` (migration `0009_market_candles`,
  runs at start), kept 7 days (`modules/feeds/history.ts`). Only the live book is recorded, never rehearsal prices.
  Phoenix has no public candle history, so nothing is backfilled from another venue: the history starts when this runs
  and fills from there (6 hours for 1 m, 2 days for 5 m).
- **The desk's chart** asks for it (`GET /v1/markets/:sym/candles?tf=1m|5m`, public, cached 15 s) and opens on 1 m: the
  recorded minutes, then this session's own bars from the latest one on. 5 s and 15 s are the session's own, with
  "This session · since 13:18" over the chart.
- **No jumpy loading**: until the market's first candles (and, on 1 m and 5 m, its history) are in, a skeleton holds
  the chart's place; the chart is framed once with the newest bars at the right, and once more when a short session
  becomes a long history. A short session sits at the right and grows leftwards instead of bunching at the left.

Tests: `history.test.ts` (2).

---

## 16 Oct 2026 · Prices on focus; the camera only on a click; ready for production

- **A desk gets only the market it watches**, plus the other markets' prices while its market list is open (all at
  once as it opens, then every 2 s); with the list closed, nothing else arrives. The desk says both in `focus`
  (`{ t: 'focus', sym, list }`), which now shares the socket's command budget (past it, it is dropped), so opening and
  closing the list cannot be used to make the server send frames. The page still gathers market frames and applies
  them together, which covers the list opening.
- **The camera and mic come on only when the trader clicks Camera or Mic.** The desk used to turn them on by itself when
  the browser already allowed them (after a seat check); it no longer does. After a reconnect, what the trader turned
  on themselves comes back. Nothing on the desk asks the browser for the camera or mic (see the device lists, below).
- Docs: the feeds, engine and realtime READMEs say how markets are listed and sent; the last lint warning (the host's
  take, a false positive) is cleared. `pnpm check` and `pnpm build` pass.

---

## 16 Oct 2026 · The desk: prices applied together, a tidy market list, no camera prompt

- **"Maximum update depth exceeded" on a trader's desk** (reported at `lib/live.ts`, the market frame). With 51 markets
  the server sends every market's price at once every 2 s, and the page stored each frame on its own: about fifty
  renders of the whole desk in one burst, on top of the watched market four times a second. Market frames are now
  gathered and put in the store together, at most ten times a second (`connectLive`); a hello drops any still waiting.
  It could not be made to happen here, so this removes the path rather than a proven cause; it also makes the desk much
  lighter.
- **The market list** stays inside its box and scrolls (it spilled over the chart: the list's row could not shrink).
  Each row: the market, its price, its session change in green or red, its maximum leverage; "paused" only for a market
  that is paused (it said "rehearsal prices" on every row).
- **No camera or microphone prompt when the desk opens.** The camera card's device lists used LiveKit's default, which
  asks the browser for both to read the devices' names; they no longer ask (until the trader allows them, a device is
  "Camera 1"), so nothing asks for the camera or mic until the person turns them on.
- The desk names where prices come from by the feed the server runs (Phoenix, Hyperliquid, or practice), not always
  Phoenix.
- Local note: "Video could not connect" on a desk is the local LiveKit server not running (`ws://localhost:7880`).

---

## 16 Oct 2026 · The Passes form checks the @handle before sending

- Typing in **Someone on EarnDuel** suggests people (as before); picking one, or typing a whole handle, now shows who
  it is (picture, name, @handle) and whether the pass can go, by the same rules as sending it: no such handle, the host
  themselves, someone either of them blocked, someone who already has a pass. **Send pass** waits for a yes. Route
  `GET /v1/rooms/:id/invites/check?handle=` (the host's token; writes nothing); the rules are one function in `app.ts`
  (`inviteCheck`), used by the check and by sending. A private profile shows its handle and picture only.
- In the @handle mode it reads as an invite: **Send invite**, "Invite sent", and the check says there is nothing to
  accept (the invite opens their seat; **Take my seat** on their pass seats them, as for any pass).

Tests: `social.test.ts` "the form asks first".

---

## 16 Oct 2026 · The contest pages sit inside the app

- **New contest, the room's settings, Passes and the result** now open under the app's own header (Contests · Play ·
  Leaderboard, with Contests lit), with where you are under it: Contests › the room › the step (the room links to its
  console). They have the dashboard's background. Their own header, with its separate way out ("Dashboard", "Console"),
  is gone: the trail is the way back (`host/contest-frame.tsx` `ContestFrame`, `ContestTrail`; `host/result.tsx`).
- The sign-in pages keep the same background as every other page (the plain one from earlier today is undone, now that
  the contest pages match the dashboard).

---

## 16 Oct 2026 · @handles on the show; the duel pass; buttons on the right; quicker boards

- **Everyone with an account is their @handle on the show** (the board, the broadcast, the console, the wrap-up and the
  results): the host's seat, a callout's two seats, a solo session, a pass sent by @handle. A guest who takes their seat
  signed in, or keeps their result afterwards, becomes their @handle from then on (`rooms.linkPerson` takes the name).
  A guest with no account keeps the name on the pass. Before this the host's seat was their display name, or "Host"
  without one, and a pass kept the typed name. Rooms already made keep their names.
- **The duel pass** (`social/card.ts`): a callout's card is now a ticket in the boarding pass's own artwork (the notched
  ticket, the holo strip, the mark, a stub with a QR of the callout's page and its code). Before the show it says who
  called out whom, the format and when; after it, who beat whom and by how much. It sits at the top of the callout page,
  and it is the picture a shared link shows on X, WhatsApp and Telegram (the page already asked for a large image). The
  share menu also has **Share the card image**: on a phone, the share sheet with the picture attached (for apps that show
  no link preview); elsewhere, the picture saved.
- **Action buttons sit on the right**: the side panels' footers (pass, several passes, rules), and the action rows of
  settings (email change, your data), the callout page (answer, rematch, share), the callout form, the guest pass's end
  and the host's result page (which the branch had centred). The main action is the one furthest right. The narrow
  sign-in and welcome forms keep their full-width button.
- **Remove picture** (it said "Use my initials").
- **The sign-in pages are plain dark**, like the contest pages, without the green glow.
- **Quicker reads**: the leaderboards ask for the page and the count together, and the viewer's place, profile and
  rating together; "my callouts" asks for the callouts and their players with handles together (one wait each, not
  three to five). Measured locally, a query to the Neon dev branch takes about 200 ms from here (Frankfurt), so a page
  is mostly waiting on that distance; in production the server sits next to the database (`docs/DEPLOY.md`).

Tests: `users.test.ts` "a guest with a handle who keeps the result is their @handle on the show", and the host-seat and
@handle-pass tests now expect @handles.

---

## 16 Oct 2026 · The trading terminal rearranged; 51 Paper markets; recording from Go live

- **The terminal, for traders and the host who plays** (`guest/desk/trader-desk.tsx`). Two columns: the chart and the
  positions, then the trade controls with the on-air note and the camera under them. The far-right column is gone: its
  "Your standing" card repeated the bout card (rank, realised profit, open trades, the gap to the leader); fills are on
  the Fills tab. On a phone nothing moved (the camera is on the Seat tab).
- **The chart's height is dragged** with the bar under it (mouse, touch, or the arrow keys; double-click resets it), from
  240 to 900 px, and kept in this browser.
- **Zooming out no longer thins the candles to hairlines**: it stops at 4 px a bar (the library allowed half a pixel), and
  the chart does not scroll past its first bar. A longer timeframe shows more time.
- **51 Paper markets** (`packages/paper/src/markets.ts`): every Phoenix crypto perpetual, all of which trade around the
  clock (52% of Phoenix's 99; its stocks and commodities keep market hours, and outside them the book stops, so they are
  not listed). Every market answered on Phoenix's live feed on 16 Oct; leverage is Phoenix's own. 28 have a Solana mint for
  the independent price check, each kept only where Jupiter's price matched Phoenix's within 1.5%; the other 23 trade
  marked "unchecked", as the engine already allowed.
- **Prices reach only the desks, and at the detail each needs** (contract `live.ts`, `engine/actor.ts`): the console, the
  watch page and the broadcast never read market frames, so they no longer get them. A desk says which market it watches
  (`focus`): that market's book and candles come at full speed, starting with its hour of candles; every other market comes
  as its price every 2 s. A desk's hello carries the first market whole and the others as prices. Before this, every
  market's full frame went to every socket, and a desk's hello carried an hour of candles for every market. Phoenix's
  market list is fetched once for all the markets' sockets, not once each.
- Prices from $1 to $10 show four decimals (a market near $1 moves there).
- **Recording from Go live again.** The host's own copy starts when the doors open (Go live), so the video has everyone
  arriving; Record on the dock stops it and starts it again. (The branch had made it wait for Record.) The server's
  recording already started at Go live.
- **The watch page's logo goes home**: it was the one page with no way out.

Tests: `live.test.ts` "a desk gets the market it watches whole and every other market as a price", and the seat-privacy
test now also says no viewer or host gets market frames.

---

## 16 Oct 2026 · `fix/charts-recording-winner` merged into `profile`

- The branch's work (the place is the result, recording on Record, chart timeframes, confetti and the crowd, the table
  talk, the passes and result tidy-ups, toasts at the top right) is in, beside the users work. Its entries follow the
  users entries below.
- Kept from `profile` where the two met: the start screen stays removed (`/home` lists your rooms); `docs/RULES.md` keeps
  its wording (the branch's two agent rules stay out of the repository); the watch page keeps the sponsor, now also on a
  finished show (the branch had moved it into the card that a finished show no longer shows).

---

## 16 Oct 2026 · A pass by @handle; a callout's room keeps what was agreed

- **Send a pass to someone on EarnDuel by their handle.** The Passes page's form has two ways: **Someone on EarnDuel**
  (type a name or an @handle and pick from what the search finds) or **By name and email** (as before). A pass by handle
  is theirs from the start: linked to their account (their result is kept, the room is in their rooms), under their bell
  ("@ada invited you to Friday duel", opening the pass), and by email when they take email about their rooms (Settings →
  Privacy now says "…calls me out or sends me a pass"). Their email address is never put on the pass, so the host never
  learns it. Refused: no such handle, the host themselves, someone either of them blocked, someone who already holds a
  pass to the room. The pass's name is their display name on a public profile, their @handle on a private one.
  Contract: the invite body takes `handle` (`name` is needed only without one); `app.ts` `inviteByHandle`; users service
  `byHandle`, `blocked`.
- **A callout's room keeps what was agreed, and so does a solo session's.** A room now records where it came from
  (`room.origin`: `callout` with the callout's id, or `solo`). Its settings are not editable: the server refuses an edit
  (409 `fixed_room`: "start a new callout to change it"), the console's dock hides **Edit contest**, the contest steps
  no longer link to the settings, and the settings page sends you to the console. Before this, the challenger could
  change the round length, the market or the time after the other person had accepted.

Tests: `social.test.ts` "a pass by @handle" (3) and "a callout's room keeps what was agreed".

---

## 16 Oct 2026 · Told when someone follows you; the callout form finds the person and checks first

- **A new follower is told** to the person followed, under the bell: "@ada started following you", leading to the
  follower's profile. Only a new follow is news (following again changes nothing), once a day per pair (unfollowing and
  following again cannot fill someone's notifications), and never by email (`app.ts` `followed`, through
  `modules/users/profiles.ts` `onFollow`).
- **The callout form's "Who"**: typing a name or a handle lists the people found (the same search as Find people);
  picking one shows who they are and **checks**, by the same rules as sending, whether they can be called out: you can;
  or they take callouts from people they follow or who follow them (with **Follow** right there, which checks again); or
  they take none, blocked, no such person, yourself. Send waits for a yes. Route `GET /v1/callouts/check?to=` (writes
  nothing); the rules are one function now (`modules/social/callouts.ts` `eligibility`), used by the check and by the
  callout itself.

Tests: `social.test.ts` "following tells the person followed", "the callout form's check".

---

## 16 Oct 2026 · One email, one account; one handle, one profile, in any letter case

- The database already refused a second account for the same email and a second profile for the same handle, but only as
  written: `Ada@Example.com` and `ada@example.com`, or `Ada` and `ada`, counted as different. Migration
  `0008_one_email_one_handle` adds unique indexes on `lower(email)` and `lower(handle)`, so the database refuses a case
  duplicate whatever writes it. Sign-in now stores every email lower-case when an account is made or its address changes
  (`modules/users/auth.ts`); handles were already stored lower-case. A profile's key is its account, so one account has
  one profile. Tests: `users.test.ts` "one email, one account; one handle, one profile".

---

## 16 Oct 2026 · New contest, Passes and the console: tidied; a sponsor's logo and website; quieter colour and type

The owner's direction: remove what is misplaced, does nothing or reads badly; do not redesign the views.

- **New contest (`/new`).** The format (Paper, Open Floor, a venue) is the drum's first column again, with its line under
  the drum (the three cards are gone). The run of show sits under the on-air preview. "You in this contest" is a switch,
  **I take a seat**. **Sponsor** is No or Yes; Yes opens the sponsor's **name**, a **logo** upload and a **website**. The
  footnote "Invite-only. Markets and house rules use the house defaults." is gone.
- **The sponsor** (`room.sponsor`: name, optional logo and website). A logo is uploaded first (`POST /v1/logos`, signed in;
  the server checks it, fits it inside 600×240 as PNG, transparency kept; table `logos`, migration `0007_sponsor_logos`)
  and a room accepts only a logo this server keeps (never another site's picture). It shows on the opening title (the
  preview) and on the broadcast's "Starting soon" screen above "Presented by". The website must be https and is linked on
  the watch page.
- **Passes.** Removed the seat tiles (they listed the same people as the passes list, and the heading already counts the
  seats), the "2 of 3 · The passes" line and the footer's Settings (both repeated the steps above). Send pass is no longer
  a second volt button beside Go live.
- **The console.** The top strip shows the trading numbers (P&L, open, fills, at risk) only once trading has begun, not as
  dashes before it; "NOT STARTED" appears once on the timeline, not twice; the dock's "Settings" was a menu of Your
  contests and Standings: it is **More** now.
- **Colour.** The teal (`signal`) now marks only what means something (live states, verified, the operator's area);
  labels, links, step pills, borders, the preview card, the run of show and the console's timeline, clock and toggles are
  neutral. The lime (`volt`) is the one main button, the bell and the champion; selected options, checkboxes, icons and
  the top-three ranks are neutral. The landing page keeps its brand colour.
- **Type.** One step smaller across the app: the kit's display styles (72 → 56 px, 40 → 32 px) and every page's big
  heading; the drum's values; the run of show's total.
- **Fixes on the way:** a profile picture over 64 KB was refused (the server's body limit): the two upload routes now take
  up to 3 MB, every other route still 64 KB. A host page now asks for the account, its rooms and the room at once rather
  than one after another.

---

## 15 Oct 2026 · Find people; whole rows open profiles; no typed text on callouts; a room never changes account

- **Find people** (owner's request): a search in the header (the button, or "/" anywhere). It finds people by handle
  (anyone, its start) or by name (public profiles only); ten at most, the exact handle first; people who blocked you, or
  whom you blocked, are not found. Each result opens the person's profile, to follow them or call them out. Route
  `GET /v1/users?q=` (declared in `packages/contract/src/profiles.ts`), limited per address.
- **Whole rows open profiles**: a leaderboard row and a callout's player row open that person's profile from anywhere in
  the row (only the name was a link).
- **No typed text on callouts** (owner's decision): the "trash talk" line is gone from the form, the page, the share card,
  the notification and the contract; its moderation code and `ED_BLOCKED_WORDS` are gone; migration `0006_callouts_no_text`
  drops the column. A callout's words are made from its facts: who, how long and when.
- **Bug: one account's room showed in another's.** Signing in claims the rooms this browser made, which is meant only for
  rooms made before accounts. The check let a room hosted by an account move too when the browser still held its host
  token: two people taking turns on one browser swapped rooms, and the result went with the room. Now a room an account
  hosts never moves (`modules/users/people.ts`, tested), and signing out (or deleting the account) clears the browser's
  list of rooms.

---

## 15 Oct 2026 · Beta review: one header, a calmer dashboard, settings in tabs, nothing that does nothing

A review of every signed-in page for the beta, against `docs/RULES.md` (no made-up facts; tokens only) and the house rules
(one volt button per view; nothing on screen that does nothing).

- **One header on every page** (`components/account/shell.tsx` `AppHeader`): the mark, **Contests · Play · Leaderboard**
  (a row under it on a phone), the bell and the account menu. The pages had each drawn their own header, and Play and the
  Leaderboard were only reachable from the avatar menu. The menu is now the person, their profile, settings, sign out.
- **The dashboard** (`/home`) puts what needs you first: callouts waiting for an answer or coming up, then the show in
  progress, then the standing (only once there is one), then the rooms, eight at a time with **Show more**. Removed: the
  streak strip (Play is in the header), the "your rating starts with…" card for people with no contest yet, an empty "No
  other rooms" box with a third New contest button, and the Hosting/Played tabs when there is nothing to list.
- **Settings** in three tabs, **Profile · Privacy · Account** (the tab is in the address: `#privacy`, `#account`). Removed:
  "Email me EarnDuel news" (no such email exists) and the plain Sign out (it is in the account menu; Sign out everywhere
  stays). The email switch says what it does: "Email me when someone calls me out" (the one notification emailed). Social
  links fold under "Social links"; every choice has a visible label; card headings that repeated the tab are gone.
- **Smaller fixes:** a profile's results said the field twice ("of 4 · 4 traders"); the private-profile note promised a
  tier that is not shown; "Open the share card" (a raw image) left the share menus; a callout accepted reads "Accepted",
  not "On"; the leaderboard pages are Previous/Next; Play shows the two ways to play before the streak and hides "Best: 0";
  notifications show twenty at a time with **Show more**; `/u/…` and `/x/…` read their address inside Suspense (Next.js
  warned it slowed navigation).
- **Faster pages:** a person's standing, a profile and a callout ask their independent database reads together instead of
  one after another (locally against Neon: standing 2.2 s → 0.66 s, a callout 1.9 s → 0.84 s).
- Deleted: `components/play/play-strip.tsx` (no longer used).

---

## 15 Oct 2026 · The dashboard (/home), redesigned; signed-in pages answer faster

- **`/home` is a working dashboard**, not a second landing page. The title "Your contests" with **New contest** beside
  it; the show in progress first, as one card with its one button (Back to the console, Open the console, Continue
  setting up); then **Hosting · n** and **Played · n** as tabs, each room one row you can press anywhere (running rooms
  first, then the newest). A first-time host sees how a contest goes in three steps and one button instead of empty
  lists; "Joining someone's show?" (the pass link field) sits only where it helps: there, and on an empty Played tab.
  One volt button per view.
- Removed: the oversized "Start a contest" hero, the second avatar, the separate Settings link, the always-open pass
  link box. **The account chip is now a menu** on every page: name and email, Your contests, Settings, Sign out.
- **Faster signed-in requests.** A person and their profile (and whether Google signs them in) are one query; a
  person's rooms and their host tokens are one query, not one read per room; the session is kept in a signed cookie
  for a minute (Better Auth's cookie cache), and every route that reads the session now sends the cookies Better Auth
  sets (which also keeps an active person's session renewed). Signing out elsewhere takes effect within that minute.
  The dashboard asks for the account and the rooms at once. Locally against Neon: `/v1/me` 2.9 s → 0.26 s,
  `/v1/me/rooms` 4.2 s → 0.5 s.

---

## 15 Oct 2026 · The front door: a landing page, and the producer behind sign-in (users plan, phase 1b)

- **`/` is a landing page** for everyone who is not signed in (`apps/web/src/components/landing`): what EarnDuel is,
  **Create an account** and **Sign in** (both open `/signin`, one flow), how it works in three steps, the show, who it
  is for, and "Got a pass or a watch link?" for guests. It says only what the product does today: no made-up numbers,
  quotes or logos; the hero's broadcast picture carries no names or prices. Its own title, description and share image
  (`app/opengraph-image.tsx`); `robots.txt` lets search engines see only `/`, `/terms` and `/privacy`.
- **The producer is behind sign-in.** The start screen became `/home`, the dashboard, joined with the account's rooms
  (`/me` now opens `/home`). `src/proxy.ts` (Next.js 16's middleware) looks at whether the session cookie is there
  before a page draws: signed in, `/` goes to `/home`; signed out, `/home`, `/new`, `/me…`, `/host/…` and `/welcome` go
  to `/signin` and come back after. The server still decides every call; a cookie it no longer knows is cleared and
  the person sent to sign in.
- **A console opens only for the room's signed-in host.** `/host/…` checks the account's rooms; on a device with no
  host token it takes the one the account gives, and a room this browser made before signing in is claimed first.
- Guests' pages (`/pass`, `/w`, `/link`), the recorder's `/stage` and `/admin` are unchanged.
- Decided with the owner: solo play is 2 sessions a day; callouts carry a line of trash talk (short, moderated).

Tests: `apps/web/test/front-door.test.ts`.

---

## 15 Oct 2026 · Accounts: sign in with an email code or Google; any signed-in person hosts (users plan, phase 1)

The users plan was approved by the owner on 15 Oct. Phase 1 is identity: a person exists beyond one room.

- **Sign-in and sign-up are one screen** (`/signin`): an email field (a 6-digit code is emailed, with a button that
  signs in on the device that opens it) and **Continue with Google** below it. The same address by either way is one
  account. Better Auth runs inside the server (`apps/server/src/modules/users`), with its tables in our database
  (`users`, `sessions`, `accounts`, `verifications`; migration `0004_users`). Why Better Auth: the users live in our
  Postgres next to the rooms and results, the server stays the one place that decides, and there is no per-user bill.
- **The session is an httpOnly cookie**, SameSite=Lax, Secure in production, shared on `earnduel.com` so `www.` and
  `api.` both have it. The server moves to `api.earnduel.com` for this (a cookie from `up.railway.app` is third-party and
  Safari drops it); see `docs/DEPLOY.md`, "Sign-in". Room capability tokens (consoles, seats, the live socket) are
  unchanged.
- **The host code is retired.** Any signed-in person who has chosen a handle (and said 18+ and accepted the terms) can
  create a room; it is theirs (`room.host` is their id) and opens from `/me` on any device. `HOST_ACCESS_CODE` is no
  longer read. Locally, `ED_ANON_HOSTS=1` lets an anonymous browser host (the simulation); production refuses it.
- **The rooms a browser made before** move to the account at sign-in (each proven by its host token; not while a show
  is on).
- **Guests still need no account.** At the end of a show the pass offers **Keep this result**: signed in, one press
  links the pass and its seat to the person (`pass.person`, `seat.person`); a guest already signed in is linked when
  they take the seat. One account, one place in a room; a pass is kept by one account.
- **Profiles:** a handle (unique, reserved words refused), name, bio, social user names (never links), public or
  private, which emails come. **Settings:** change email (by a code to the new address), connect Google, sign out,
  sign out everywhere, download my data, delete my account (results stay in their rooms, tied to no one).
- **Limits:** codes per address per hour (`ED_SIGNIN_PER_HOUR`) and 5 per email address per hour; each code 10 minutes
  and 5 tries, stored hashed; sign-in only from the web app's origin.
- `/terms` and `/privacy` are plain summaries of what the product does today, marked as awaiting legal review.
- Not in this phase: public profile pages (`/u/<handle>`), avatars upload, scoring, callouts (phases 2–4).

Tests: `apps/server/test/users.test.ts` (16).

---

## 15 Oct 2026 · Cancel this pass sits on the right

The button that cancels a pass, at the bottom of the pass, sits on the right.

## 15 Oct 2026 · One code on a pass, not two

A pass in the host's passes page showed a QR code and a line about scanning it, under a boarding pass that already
carries its own code. The extra QR code and the line are gone; the pass link stays, ready to copy.

## 16 Oct 2026 · The table on the trader's camera card

Under the camera and mic switches, a trader now sees the table: everyone else on the call (the other traders and the
host), whose mic is open, and who is talking (a yellow edge while they speak). "Hearing the table" turns the others'
voices off and on for this trader only; the choice stays in the browser. The page takes microphones only, never another
trader's camera. A line says that the broadcast carries the traders playing now, and that headphones stop the echo.

## 16 Oct 2026 · Traders can hear one another

Only the host could hear the traders. A seat's video pass now lets it receive, so the traders hear each other and the
host, and the banter is live. A seat still shares only its camera and mic (never a screen). Charts and accounts are not
video tracks, so rule 2 is unchanged: they still never reach another trader.

## 16 Oct 2026 · The crowd cheers the champion and boos the rest

When the champion comes on, the fanfare plays and a crowd cheers for five seconds. As the rest of the field comes on the
card, the crowd boos them. A solo show is cheered and nobody is booed. The crowd is synthesised like every other sound of
the show (no recordings), and it plays on the broadcast, in the host's console when the host has the show's sound on,
and on each trader's desk after the final: the champion is cheered, everyone else is booed.

## 16 Oct 2026 · The champion gets confetti

The champion card on the broadcast (and so the host's preview and the recording) throws five seconds of confetti in the
kit's colours. About two seconds in, the rest of the field comes in under the champion: rank, name and result, up to
three, then "+N more". The champion's own desk and a finished show's watch page throw the same confetti. Anyone whose
system asks for less motion gets no confetti on the web pages.

## 16 Oct 2026 · The page buttons wear the brand's yellow

On the room list, the page button you can press has a yellow border. The one that does nothing keeps the gray border.

## 16 Oct 2026 · Room list pages four at a time

Your rooms on this device stay in this browser, not the database (the newest 30). The start screen shows four of them at
a time. Previous and Next appear when there are more.

## 15 Oct 2026 · The host result drops the extra winner line

The result page said who finished first and then the card said they won. The sentence is gone. New contest and Start
screen sit in the centre of the page.

## 15 Oct 2026 · The finished watch page says the result once

On a finished show the watch page was repeating the ending: the champion picture, a "show is over" card, the same format
again, then each trader's card and the same names in a round list. A finished show now keeps the picture, one line for
how long it was, and the place list: rank, name, result. The trader cards are not repeated under it. A show that
has not started still has the coming-up cards.

## 15 Oct 2026 · Toasts sit at the top right

Every page's notices sit at the top right, clear of the controls along the bottom.

## 15 Oct 2026 · Record only when the host asks

The host's copy no longer starts when the doors open. Record on the dock starts it, and Record again stops it.

## 15 Oct 2026 · Save the show on this computer

A local run has no R2 bucket, so the server recording cannot be stored. The host's copy is the recording: it stays in
the browser through the show, and the wrap-up offers **Save to this device**, which downloads the file. In development
React was stopping that copy the instant it started, so the button never appeared. Leaving the console still stops it;
the development restart does not.

## 14 Oct 2026 · Hydration warning on the page shell

Grammarly writes `data-gr-ext-installed` onto `<body>` before React hydrates, and Next reported that as a server/client
mismatch on every page. `<html>` and `<body>` now carry `suppressHydrationWarning`, which only covers those two tags.
A real mismatch inside a page still reports.

## 14 Oct 2026 · Chart timeframes, recording start, and the final place

- **1 m and 5 m candles.** The desk chart fitted itself once, on the first 5-second candles, and kept that view. Folding into
  1-minute or 5-minute bars left them outside it, so those timeframes looked empty. Each timeframe now frames itself after
  layout (a readable bar, the latest bars in view). Folding also sorts first, and a bar the chart would reject (a repeated
  second, a high below a low) is merged instead of blanking the series.
- **Recording starts with the show.** The host's own copy waited on a 500 ms timer that the console's redraw cleared, so it
  often started late or not at all. It now starts as soon as the doors are open and the program canvas is up. The broadcast
  page tells Egress to record the moment LiveKit connects, not 1.2 s later.
- **The place is the result.** A seat under 75% open time was moved below every seat that met the rule, so a trader at
  −$205 who kept a position open finished above traders at +$23 and +$22, and the wrap-up never said why (it also painted
  that loss green). The highest result now wins. Paper ranks by realised profit after the round closes every trade; a venue
  room ranks by P&L (equity − start). The 75% share is still shown and no longer moves anyone. A seat put out by the 25%
  loss limit, or who left, is still last. The wrap-up says which figure ranked the show.
- **Commits.** `AGENTS.md` now requires Prettier and `pnpm check` before a commit, and that a commit is authored as the human in
  git config. The Cursor agent is not a contributor and is never a `Co-authored-by`.

## 9 Oct 2026 · Loss limit 25%, and the 75% open-trade rule at the end of a round

- **The drawdown lock moved from 15% to 25%** of the peak, open trades counted (`PAPER_HOUSE.ddLock` in `packages/contract/src/show.ts`
  and the Paper engine default). Every message, rule sheet, doc and test that named 15% now says 25%. In a NectarFi room it is still
  EarnDuel that measures it and sends `seat.out`.
- **The activity rule.** A trader should have a trade open for at least 75% of a round. It never locks anyone and nothing on screen
  changes during the round. `apps/server/src/modules/engine/activity.ts` counts, while the round's clock runs, whether each seat has a
  trade open (Paper: the engine; NectarFi: the exposure on the venue board). A host pause and the first two minutes of a round are not
  counted. At the end of the round a seat under 75% is **disqualified**: it ranks below every seat that met the rule (seats put out
  stay last), does not go through, and keeps its P&L on the board. The final board, the result card, the recap and the saved round
  result carry `openPct` and `dq`. The count is saved every 10 s, so a restart mid-round does not lose it.
- Not built, by the founder's decision: an open-position chart for NectarFi seats on the stage.
- Open: a market outage while a trader is flat is not excluded from the count (only a host pause is).

## 9 Oct 2026 · Owner decisions: on-air P&L, one key per purpose, a fixed IP, a paper-only frame

Checked with `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` (server, stage, web, contract).

- **On-air P&L, and the live board ranks by it** (a venue room). P&L is equity − start, open positions included: the
  venue's last `balance.snapshot`, moved between snapshots by each fill (its realised less its fee, and the change in
  open P&L) and by every mark a fill gives the other seats on that market (`Account.drift`, reset by the next snapshot).
  The board ranks by it while a round trades or is paused (`board.scoring: 'live'`). The round's end flattens every seat,
  pulls the venue's last events and marks the room settled (`scoring: 'final'`): from then until the next bell the rank is
  the final score, realised after fees, which equals P&L once flat, so nothing reshuffles. A seat whose two figures still
  differ by more than a cent keeps its final score and is named in the host's audit. The round's result is the final
  score, as before. Shown as "P&L" with its per cent of start on the stage board, ticker, data cards and solo stats, the
  host's venue board (P&L ranks; realised after fees and open beside it) and director sheet, the watch page and the
  desk's standings; the rules say how it ranks. A slower board read can no longer replace the settled one.
  This supersedes 8 Oct's "a seat's equity is not on the public standings": its P&L is now, by the owner's decision.
  **Paper is unchanged** (realised profit ranks, open shown, never ranked); the test venue follows the venue rule.
  docs/RULES.md has no ranking rule, so it is unchanged. Contract: `standingRow.pct`, `standingsState.score`, `score` on the
  `standings` and `card` cues; `boardRow.live`, `pnl`, `pnlPct`; `board.scoring` (all optional).
- **One signing key per purpose.** `ED_LAUNCH_KEY` (`launch-…`) signs launch tokens, `ED_ASSERT_KEY` (`assert-…`) the OAuth
  client assertion, `ED_CONTROL_KEY` (`control-…`) our RFC 9421 control calls; each path uses only its key and sends its
  kid; all three are published at `/v1/launch/jwks.json`; only a launch key verifies a launch token. A kid without its
  purpose prefix, or one key in two roles, stops the server; production will not start without all three
  (`EARNDUEL_SIGNING_KEYS` is no longer read, and the error says so). Local runs derive the three from
  `ED_DEV_KEY_SEED`. NectarFi enforces it (`ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict`). `docs/DEPLOY.md` section 6.
- **Launch prerequisite: a dedicated static outbound IP.** NectarFi allowlists one /32 for our server and refuses wide
  shared ranges, so production must send from an address no one else shares (a host or plan with static egress, or a NAT
  gateway). Render's regional outbound ranges do not qualify. Hosting is unchanged; `docs/DEPLOY.md` section 6.
- **The venue frame is for paper contests only.** NectarFi refuses a partner launch for a real-money competition. Its
  venue now says paper funds (it said "paper or real: NectarFi decides"); `VENUE_NECTARFI_FUNDS=real` takes it off the
  venues hosts can pick, and a room made before gets no frame (`venueForPass.frame: false`, the desk says to trade in
  NectarFi's app) and no launch token (`409 paper_only`).

## 8 Oct 2026 · NectarFi as the venue: a real show's trades on the broadcast, and four blockers fixed

Checked with `pnpm typecheck`, `pnpm lint` and `pnpm test` (server, stage, web, contract).

- **B1 · the last fills of a show were thrown away.** `close()` ended our trading window before asking NectarFi to close,
  so the venue's flatten fills landed outside it and every seat that held a position ended "held". The venue is now
  told first and its last events are pulled before the window ends; and, more importantly, a fill is refused only when it
  is a player's own **open** outside every window. A reduce or a close always counts (the flatten, a seat put out, a stop,
  a take profit, a liquidation, which NectarFi can fire while trading is locked). `counts.late` says how many came late.
- **B2 · trading followed the host's button only.** The room's actor now opens trading at the bell (`room.bell`,
  `heat.bell`, a resume) and locks it on a pause. At the round's end it settles the venue first: flatten while trading is
  open, pull the venue's last events, lock; the round is scored from that board. The host's buttons stay as overrides.
- **B3 · lost updates.** A room's venue state is changed through one queue per room on a server and written with a
  version (`room_docs.ver`, compare-and-set, re-run on a conflict), so parallel pushes, the host and a second server never
  overwrite each other. Migration `0002_venue_cas`.
- **B4 · market names.** VCP names markets by bare symbol (`SOL`, `BTC`); `VENUE_NECTARFI_MARKETS` is normalised
  (`SOL-PERP` reads as `SOL`) and validated, and so is every market in an event.
- **Replay nonces** of NectarFi's signed events are kept in the database (`venue_nonces`, 15 minutes), so a restart or a
  second server cannot accept a replay. The key set cache stays in memory (it is a cache, not a guard).
- **Announcements** are one line of at most 100 characters (NectarFi refuses more); the host's field says so.
- **A held score is not an elimination.** A seat whose fold disagrees with the venue's books stays in the round, flagged
  "under review"; only a seat put out (the drawdown, or it left) is out or locked for the cut.
- **What the broadcast now shows of a venue room.** Fills fold into each seat's exposure between the venue's snapshots
  (side from NectarFi's buy/sell and effect: an open buy is LONG, a closing sell closes a LONG; size-weighted entry; every
  position on a market re-marked at its latest fill) and into a room tape (30 lines). The programme's `floor` cue (host
  and stage only, docs/RULES.md rule 2) now airs for a venue: long or short per market with entry → mark and open P&L, the
  tape (OPENED LONG, STOPPED SHORT, LIQUIDATED LONG lit, TAKE PROFIT), and the danger board from each seat's drawdown.
  The director hears the venue's moments: a stop, take profit or liquidation (`stopped`, a liquidation goes straight to
  air), a big win (`bank`), a big loss and a flip from long to short (trade lower thirds), the drawdown (`out`), and the
  on-air trader's own fill in words. A burst of events is one board read (300 ms), never a wait in the frame loop.
- **Rank moves.** Standings rows carry `prev` and `movedAt` for 5 s after a change; the stage's board slides the row
  from its old place and the board and ticker show ▲ or ▼; the web standings show the arrow.
- **Contract.** `boardRow` gains `exposure` and `drawdownPct`, the board `tape` and `counts.late`; `standingRow` gains
  `held`, `prev`, `movedAt`; the `floor` cue's entries gain `sym`, `qty`, `mark` and its tape `sym`, `pos`, `action`,
  `trigger` (all optional). A seat's equity is **not** on the public standings (it is an account figure): the broadcast
  shows realised (ranks) and open P&L; the host's venue board shows equity, positions and the tape.
- **NectarFi's `posSide` and `trigger` on `order.filled`** (their b4800289) are read first: `posSide` is the position's
  side (the buy/sell + effect reading stays as the fallback for an older venue), and a fill whose `trigger` is the venue's
  (flatten, seat out, stop, take profit, liquidation) always counts, whatever its effect. A partial stop or liquidation on
  a reduce is labelled on the tape and alerted at once. Contract: `venueTrigger` and `vcpFillData`.
- **An incomplete flatten** (`503 flatten_incomplete`, `Retry-After`) at a round's end is asked again with the same
  Idempotency-Key after the wait it gives (at most 10 s, 3 tries) before the round is scored; if it still is not flat,
  the venue board's audit says so.
- **Not done: one key per purpose.** Done 9 Oct 2026 (above).

## 7 Oct 2026 · The audit: trading integrity, privacy, video, load, and the founder's trade panel

Found by reading the server, the engine and the client end to end. **Written without running the checks; run them before
trusting any of it** (`pnpm typecheck && pnpm lint && pnpm test`).

- **Leverage could be passed by speed.** The engine ignored orders still in flight when it checked leverage, so ten orders
  sent inside the 250 ms latency each saw an empty account (about 50× at a 5× cap) and rank is realised profit. Fixed, and
  at most 10 orders in flight per seat. Replaced the same day by the next item.
- **Paper now trades the founder's R303 model** (`trade-panel-v2.html`): every order that opens is its own trade with its
  own leverage, margin (value over leverage), liquidation price (`entry × (1 − 1/lev + 0.5%)`), stop and take. A long and a
  short on one market are two trades. Free margin is equity less margin held less margin promised to orders in flight.
  Trades close whole, in part (`frac`) or by market (oldest first); liquidation, stop and take close only their trade. The
  chosen leverage is now real (it sets the margin); `margin` replaces `leverage` as the refusal for "does not fit".
  Ranking is unchanged: realised profit after fees. Journal: the `fill` op carries `reduce`, `target`, `lev`, `trade`;
  snapshot v2 holds the trades and reads a v1 snapshot as one trade per open position. Contract: `accountState` gains
  `used`, `available`, `trades`, `stats`; `close` and `brackets` take a `trade` (and `close` a `frac`).
- **A player's venue fills were public.** `GET /v1/rooms/:id/events` answered anyone with each `venue.fill` (seat, market,
  side, size, price). Anyone but the host now gets the event with empty `data` (the chain's numbering is whole).
- **A revoked pass mid-round** kept its seat in the engine and could go through to the next round. It is now locked and
  closed flat, and counts as gone for the cut.
- **Host token** lasted 12 h with no refresh and locked the host out of a show scheduled for a later day: now 7 days, or a
  day past the scheduled time.
- **Video.** One LiveKit connection per guest page (the camera card was on three screens, each opening its own under the
  same name; LiveKit let one in at a time, so they pushed each other out and the camera flickered). The guest's camera and
  mic choice is put back after any reconnect. A muted mic is released (`stopMicTrackOnMute`) so the browser's light goes
  out; a host mute is sent to the guest so it is not undone. The camera tile follows the track's muted state. A host who
  plays gets video for seat C-01 (the route asked for a pass and refused them). The producer has a self-view tile.
- **Viewer count.** The watch page pings every 25 s; the host's HUD shows WATCHING (the clock frame carries `watching`).
- **Results.** A card for each player at the end of a round (place, net, through or out, champion), a per-player ring that
  drains with the round (amber in the last minute, red in the last ten) and a count over the desk for the last ten seconds;
  Winner / Through / Did not advance on the watch page (new `result` in the watch answer) and the host's Result page; a
  Summary tab (closed trades, wins, best, worst, fees, deepest drawdown).
- **Load.** A rate limit per socket (a burst of 40, then 20 a second); caps on sockets per address and viewers per room; each
  frame is serialised once however many sockets hear it; finished or draft rooms with nobody connected release their engine;
  viewer tokens are rate-limited per address; a broadcast stuck in `starting` for 120 s becomes `failed` (and its egress is
  stopped); a Postgres advisory lock warns when a second server runs on the database (`ED_ONE_SERVER=1` refuses to start).
- **Web** sends `X-Frame-Options`, `Referrer-Policy: no-referrer`, `nosniff` and a `Permissions-Policy`.
- **The desk follows the founder's trade panel v2** (his `trade-panel-v2.html` is a design reference only and is not shipped;
  its look and behaviour are rebuilt in `apps/web/src/components/guest/desk/`): a 400 px column of four cards (the bout with
  the seven-segment clock that turns amber in the last minute and red, blinking, in the last ten; the ticket with the order
  value ruler, 25/50/75/Max, the leverage ruler, stop loss and take profit in dollars with their price and share of margin;
  the account with equity, in trades, available and the usage bar; the open trades, each with its own expanding close by
  dollar amount) and, on the left, a market picker with search, the PAPER and source pills, timeframe chips (5 s to 5 m,
  folded from the server's 5 s candles) and an OHLC line; each trade's entry, stop, take and liquidation price are drawn on
  the chart. A stop, take or liquidation is said to its seat as a toast. The headline is realised-after-fees plus open
  (equity change), with the split under it, so the two always add up.
- **From the first local run of the new desk:** the producer's self-view moved into the dock (it floated over the timeline
  and the clock); a host who plays is now on the programme and in the standings graphic, with their own camera
  (`stage-input.ts` took only `player` seats and `seat:` cameras); the ticket says so when an order would open a trade
  against one already held (Short while Long does not close the Long); the bout card says the rank counts realised profit
  after fees and that open P&L does not rank; the watch page's title card no longer says LIVE and SOON after the show.
- **The end-of-show cards.** Everyone (the watch page and the host's Result page): a card per trader built from the public
  result only (place, net after fees, return, round by round, Champion / Through / Did not advance). Each trader, on their
  own pass page: their performance card (place, net, return, rounds, trades closed, won and lost, best and worst, fees,
  deepest drawdown), read with their seat token, so a trader's trades are never in the public card. The result modal now
  reports the last round a seat played, not the first.
- **The founder's director kit, ported** (V7 `ed-producer.js`, `ed-auto.js`, `ed-stagegrid.js`). Director state now carries
  `layers`, `hold`, `queue` and `layout` (all optional: absent means as before); new `director` commands `layer`, `hold`,
  `alert` (fire or skip one held alert), `layout` (force a layout, or null for the director's own) and, on `fire`, a
  `champion` moment and a lower third's own `line`. Console: **source tiles** under the program (every camera in the heat,
  live, with TAKE and PIN, the one on program wearing the tally; a host who plays is a source), the Director sheet's
  **L1 bug, L2 scorebug and ticker** toggles, **L3 lower thirds** (standing, name, or a line of the host's own: a fact,
  60 characters, advice such as "buy now" refused as in V7), **L4 moments** (title, standings, result, champion), the
  **L5 alert queue** (hold alerts, then fire or skip each), and the **layout take**. The stage honours the layers and a
  forced layout (a graphic on air still wins). State is saved with the room and survives a restart.
- **The round caller, ported from V7 (`ed-stagegrid.js` roundCue, R266–R270), public board only** (`apps/server/src/engine/caller.ts`;
  the cards in `packages/stage/src/cards.ts`). The program's home is the Quad of the heat's faces; the old 20 s rotation
  through single cameras is gone. A **plan per round** (V7's numbers: about 2/5 of the main part is visits, at most 14; the last
  part is 30% of the round, at most 5 minutes; faces stay at least 20 s, 30 s in the last part) sets the rhythm; it is made at
  the bell and again if the clock moves by more than 12%. A visit is a new `card` cue (graphic layer, 12 s each) with the camera
  it is about: **focus then gap** (the trader, then where they stand against the line above, the line below and the cut),
  **race** (every net over the last minutes), **board**, **ended** ("if the round ended now", the cut line and its gap), **hot and
  cold** (two minutes), and the **cut-line duel** (16 s). Event rules, held and cooled as in V7: a new leader is news only after
  2 s, $5 clear and $10 up or down or $20 clear, none in the first 20 s, at most one every 45 s, a 12 s spotlight then back to
  the faces; the cut line moved (5 s hold, $5 gap, 30 s in, 45 s cooldown); the last minute (once, a big "ended" card); a quiet
  room (no net moved in 40 s: hot and cold); a trader on a run (three rising 20 s stretches: focus, once in 2 minutes). New
  `data` layout (card left, camera right: V7's `geo('data')`). The host's cut or pin ends a card; a card gives way to every other
  graphic. **Left out under rule 2:** V7's window, tape and risk cards and the Paper split, which drew a trader's terminal.
- **From the founder's walk-through (8 Oct): numbers, countdown, sound, assets.**
  - **No fees in Paper.** What a trader makes is what they realise, and that one number ranks. The engine's taker fee is 0 and
    the feed's own fee is ignored (`marketFees` is off); the ticket, the fills table, the summary and the cards show no fee,
    "after fees" is gone from every screen, and "Realised profit" is the headline of the bout card (open trades are shown
    smaller as "counts when you close"). The trader's account card shows only _In trades_ and _Available_. Dollar figures
    in the result lists now show cents like the cards (they rounded to whole dollars and disagreed).
  - **Slide to ring the bell** (the host's doors bar). **A countdown for everyone:** when the bell's 15 s starts, the host and
    every trader see a full-screen count on the server's clock (with a tick at 3, 2, 1 and a GO); the last ten seconds
    before the next heat count the same way.
  - **Sound, ported whole from V7** (`work/v5/ed-sound7.js` → `packages/stage/src/sound.ts`): the 15 cues (S0 sonic logo, S1
    stinger, S1s swish, S2a to S2c ticks, S2go, S3 closing bell, S4 new leader, S5 big fill, S6 stopped out, S7 tapped out,
    S8 combo, S9 cut line, S10 upset, S11 reveal ticks, S12 champion, S13 hold, S14 caller line), the 3 beds (pre-show, break,
    tension), voice ducking, the sting budget (2 s apart, 6 a minute in a round, P0 cues always) and the limiter at −1 dBTP.
    V7 had no recorded files: it is synthesised. The stage page (which Egress records) plays them from the director's cues, the
    countdown ticks, segment stingers and the beds; a trader's desk and the host's console play the countdown, the closing
    bell, their stop and take, being tapped out and the reveal. A trader hears them by default, the host does not (a speaker
    next to a live mic feeds back, as V7 found); both can toggle.
  - **The founder's brand kit** is in `docs/brand/` (templates: credentials, placard, share cards, thumbnail, stickers,
    lockups) with what is wired and what is not; the lockups, icon and mark are in `apps/web/public/brand/`.
  - **A button back to the main page** at the end of a trader's show; requests give up after 60 s with a clear message, and
    the create button says when the server is waking up.
- Not done (director): the 20 V7 cue rules that need a player's account (drawdown-danger, combo, copy wave) are held back by rule 2; the numbered pre-show cues Q1–Q9, the split of a player with their shared screen, the caller desk, a non-playing host's camera as a source, and the Social, Sponsors, Motion, Clips and Show kit tabs are not ported.
- Not done: the director's remaining V7 rules and layouts (`ed-auto.js`, `ed-stagegrid.js`), and cutting to the producer's
  camera. Rule 2 stays strict: no player's account or positions on air.

## 7 Oct 2026 · The founder's console, the lobby, ending an event, and the loop

- **The live console is the founder's V7 console again** (`apps/web/src/components/host/producer/`, from tag `v7-final`:
  `ed-producer.js`, `ed-rail`, `ed-doors`, `ed-session7`): the HUD band (the room, or the seat on program), PROGRAM with its
  ON AIR tally and the take, the 1920×1080 program, the timeline of the run of show with its playhead, the bell bar, the
  dock (Camera, Mic, Screen, Record, End event, Settings) and the rail (Show, Watch, Seats, Director, Terminal) with its
  sheets and the seven-segment clock. One screen, no page scroll on a desktop; it scrolls on a phone. The old Go live page
  is gone: Go live, the doors and the bell are here. The Director sheet has the tabs that have a server behind them
  (Director, Room, Seats, Ledger, Stage; Venue for a venue room); Social, Sponsors, Motion, Clips and Show kit wait for theirs.
- **The bell is a 15 s countdown on the server's clock** (`ED_BELL_COUNTDOWN_SEC`, 0 in tests), shown the same on the host's
  console, the program and every guest's page; round one opens by itself at the end. Heats after a break start on their own
  at the break's time (V7: no bell per heat); the host can start one sooner. Close the doors (`POST /close-doors`) goes off
  air before the bell. A room with nobody let in will not start (V7, R409).
- **The slider:** slide to go live, slide again to ring the bell, slide back to end (or close the doors). Before Go live the
  bell bar has a real Go live button where a bell that could not ring used to sit greyed out.
- **The Lobby tab** on the Passes page (and the Seats sheet in the console): each guest's live camera, a Setup line (camera,
  mic, video), and Let in, Send back with a reason, Mute, Camera off, Remove (which also takes them off the video).
  Go live from the Passes page opens the doors and lands in the console.
- **Ending an event is one act on the server** (`endEvent`, for the REST route and the socket command): the round on is closed
  flat (every position at the market), scored and written into the saved room (round and heat `done`, `through`, `result`),
  the room is ended, the venue told, and the video room closed, which stops every camera, mic and screen. Before, only a
  state flag changed and the heat stayed "live" in the record. The host's console then saves the take, stops its own media
  and opens the **result page**, which reads the server's saved result (it works an hour later, from the start screen).
  The start screen asks the server every time it opens or regains focus, so an event that just ended says Ended.
- **The loop:** `GET /v1/invites/:token` ran through the room's write path and saved and broadcast the room on every poll even
  when nothing changed; a guest page that refetched on every room update made a loop of hundreds a second, and the host's
  console crashed with "Maximum update depth". A change that changes nothing now writes nothing and tells no one (with a
  test); the guest refetches only when the show moves.
- **The guests' pages now follow the show live** (socket, with the poll as the fallback, also in a hidden tab): the
  countdown and the move to the trading desk arrive the moment they happen.
- **Cameras:** the page never asks for the camera or mic on its own (the seat check, a click, is where the browser asks;
  the seat camera connects with both off and turns them on only where the browser has already said yes). LiveKit's connect
  effect depends on the `onError` callback and was getting a new one every render, so it reconnected every render (the
  flicker and "already connected" floods); the callbacks are stable now. The host's trader pictures on the program were
  frozen because the host's room used `adaptiveStream` (it sizes, and pauses, a picture by its element, and the program's
  elements are hidden); it is off, as on the broadcast stage, and the elements live in the page. A returning guest whose
  saved camera is gone gets the default one. The video connection shows as one line in the camera card, never a toast per retry.
- **Privacy (R270):** the host's HUD figures (balance, open positions, notional at risk) go on a new host-only `book`
  channel; the public standings rows carry none (tested on the viewer's and the stage's sockets).
- Tests: engine (several positions, adding to one, closing one and all), the bell countdown, ending mid-round, the book
  channel, the no-op poll. 155 tests across the repo.

---

## 7 Oct 2026 · From the first local run: the camera, the lobby, the form

- **The guest's camera flickered and could not be turned off.** Two causes. The server signs a fresh seat token on
  every pass poll (every 2.5–8 s); the camera took each new token as a new connection and reconnected. The pass page
  now keeps one token per seat (it lasts 12 hours). And the camera's settings were new objects on every render, which
  LiveKit re-applies: each poll switched the camera back on. They are made once now; the switches report a refusal.
- **Go live crashed** ("No participant provided") when a seat was not on the video yet: the tile asked LiveKit whether
  a missing person was speaking. Only a connected seat asks now.
- **The lobby.** Go live is one lobby instead of a text list, a separate camera grid and an "in the room" list: a card
  per guest with their camera, who they are, their devices and every action on them (let in, send back with a reason,
  mute, camera off, remove from the show), the host's own mic and camera on top, and who is not at the door yet below.
  **Remove** cancels the pass and now also takes them off the video (`lk.remove`).
- **New contest:** the Where block (online or in person) is gone. The break shows None for a field of 4 or fewer (one
  round has nothing to break between; it showed the default 5 minutes, which read as a minimum). The test venue is
  listed only where it runs (locally, or a server that sets `VENUE_REFERENCE_URL`), never as "Soon" to the public.
- **Go live is one screen, with no page scroll.** Removed from it: the run of show (on New contest and the console), the
  broadcast panel (going on air happens in the console, after the bell), the opening-title preview (on New contest and
  Passes) and the facts box (its start time and show length are one line under the heading). Left: the heading, the
  lobby and the action bar. The lobby takes the rest of the screen and scrolls inside itself only when more guests are
  in than fit (four across on a wide screen); who is not at the door yet is a row of chips. `ContestFrame` has a `fill`
  mode for this.
- **Toasts leave on their own:** 4 s, errors 7 s. Radix paused its timer while a window was not focused, so with
  several windows open they stayed.
- **The host pages** (`/host/[room]/…`) set `instant = false`: they load the room in the browser with the host's token,
  so Next.js cannot render them ahead of a navigation (its "dropped segment" warning).
- **The start screen:** "Start a contest" on one line from tablet up, sized to the screen. **The mark:** the strokes
  inside the ring are clipped to it (two tails stuck out past the circle) and the ring has room at the edge.

---

## 7 Oct 2026 · Main is the rework; the clean-up

- **`main` is the rework.** V7 is kept whole in tag `v7-final` (`ba71c07`); a merge joins its history to the rework's
  and keeps the rework's files, so main moved forward without rewriting anything.
- **Render, not Railway.** `railway.json` is gone and `docs/DEPLOY.md` now describes what runs: Vercel (web), Render
  (server), Neon (database), deployed from `main`. Comments and settings that said Railway say Render.
- **The parallel-track scaffolding is gone.** The `---- Track A · M2 ----` markers (65 lines across 13 files) came from
  the two-agent build and said nothing a reader needs; the descriptions they carried stay. `docs/handoff/` (the briefs
  for those tracks) is removed; the work it described is done and in this log.
- **Unused code removed:** `serverNow` (web), `FIELD_SIZES` and `fieldWords` (contract), `lerp` (stage). Nothing
  imported them. Comments that said the live socket was "not built yet" now say what the fallback is for (a server
  that cannot be reached). A doubled comment on `trustProxy` is one comment.
- **The env examples say what is needed.** `apps/server/.env.example` is grouped (required in production, emails, video,
  storage, prices, venues, rarely changed), each with what to put there. `apps/web/.env.example` keeps only
  `NEXT_PUBLIC_API_URL`: `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_LIVEKIT_URL` and `NEXT_PUBLIC_SENTRY_DSN` were never read
  (the socket uses the API's address; LiveKit's comes from the server).
- **Kept on purpose:** the "ported from `work/v5/…` at v7-final" notes (where each piece came from; the tag now
  exists), the `…Service` and `…View` type aliases (each module's public type), and every dependency except `motion`.

---

## 7 Oct 2026 · Deploying the server on Render, and the fixes from the first full run

- **Render as well as Railway.** `docs/DEPLOY.md` section 2b deploys the server to Render: one always-on web service
  from the repository root (a Free instance sleeps and drops every room, so Starter or above), auto-deploy off so a
  deploy never lands mid-show. The install forces the build tools in, because `NODE_ENV=production` would skip them.
- **Webhooks answered 415 again, fixed.** The routes had been moved into a plugin scope to quiet a Fastify warning; a
  scope copies the body parsers when it is made, so LiveKit's `application/webhook+json` parser, added later, never
  reached the webhook routes. The routes are back on the app; the warning (FSTWRN004) is harmless.
- **`trustProxy` as a function.** Fastify's types take no number there; the function trusts the same hops.
- **The drum** keeps whether a finger is dragging in state, not in a ref read while drawing (lint).

---

## 7 Oct 2026 · The host's mic, a stronger connection, loading and scrolling

- **The host's mic and camera:** the console joined the video room without publishing anything, so the host could not be
  heard or seen on the broadcast. The console now has Mic and Camera switches (off until the host turns them on); the
  stage page already plays the room's audio, so the host's voice reaches the broadcast.
- **A stronger connection** (`apps/web/src/lib/live.ts`):
  - **No doubled orders on a flaky line:** a command in flight when the connection drops is no longer failed; it is
    re-sent with the **same id** once the socket is back, and the server answers a known id from its memory instead of
    acting twice. It still fails after 12 s, saying it may yet go through. Test: "a command in flight…".
  - **A dead socket is noticed:** pings every 15 s, and 40 s with nothing from the server closes the socket so the
    reconnect runs (a Wi-Fi switch or a sleeping laptop used to leave a frozen desk).
  - **Back at once:** the browser's `online` event and the page coming back to the front reconnect immediately instead
    of waiting out the backoff.
- **Loading and scrolling:** every route has a loading screen in the shape of the page that is coming (`loading.tsx`
  for the start, New contest, the host's room, the trader's desk and the watch page; the broadcast page loads blank, so
  a skeleton never goes on air); skeletons shimmer; an error screen with Try again and a not-found page; smooth
  scrolling, a short fade as each screen arrives, and a stable scrollbar gutter (all off under reduced motion).

## 7 Oct 2026 · Review corrections (after the M0–M5 integration)

- **A host who plays now plays.** "Play · I take a seat" made seat C-01 but the bell only seated players who came in
  through a pass, and the console had no terminal. Now the bell puts the host's seat in the field first; the host asks
  for a seat capability for C-01 (`POST /v1/rooms/:id/host-seat-token`, host only, refused with `host_not_playing` in a
  host-only room); the live socket accepts it only for this room's own host when `hostPlays` is set; and the console's
  **My terminal** opens the same trader desk a guest gets (no Leave, no second camera). Their account, orders and
  ranking go through exactly the guests' rules. Tests: `live.test.ts` · "a host who plays".
- **The drum is back** (the owner's call): New contest sets the show on the drum (V7's cryptex): the venue (when the
  format is a venue; a partner that is not ready is greyed, tagged Soon and refused with its reason), the field, the
  pre-show, the round and the break. Drag, wheel or trackpad, tap, or the arrow keys. `components/ui/drum.tsx`.
- **The trader's tab bar on every size** (the owner's direction: one main screen, the rest as screens): the terminal is
  the main screen; Show, Activity, Seat and Rules are tabs on desktop too (a floating bar), not only on a phone.
- **Security:** the server trusts exactly `TRUST_PROXY_HOPS` proxies (default 1, Railway's) instead of every
  `X-Forwarded-For` hop, so a caller can no longer fake their address past the per-address limits. Production now
  refuses to start with NectarFi configured but no `EARNDUEL_SIGNING_KEYS` (a key made at start-up would change on every
  restart and break every launch token the venue holds).
- **Open, for the owner:** fields of 8 and 16 play heats of four (V7's show halved the field each round); every round
  after a break waits for the host's bell; each heat starts with fresh balances. Kept as built until decided.

## 7 Oct 2026 · Remove GitHub Actions CI for the owner's push

- Removed `.github/workflows/ci.yml` at the owner's request after GitHub rejected the HTTPS push for missing
  `workflow` scope. The branch no longer contains a GitHub Actions workflow.
- Updated `docs/DEPLOY.md` to require the existing local checks before pushing/deploying instead of remote CI.
  The test, lint, typecheck and build scripts remain available; GitHub no longer runs them automatically.

## 7 Oct 2026 · Tracks integrated for the framework-port parent

Track B includes Track A through `aeaa380` (M5 Egress). The integration is carried into
`Codeindeed/framework-port`; `main` remains the V7 app. These changes supersede the earlier Track B proposals below.

- **One server-driven show:** the run of show, titles, rules and pass artwork follow the room's heats and tables of
  four. Stage cues render cuts, graphics, alerts and lower thirds; the director sends mode, cut, pin, unpin, fire and
  clear intents. The guest desk uses its account's trading state and each fill's reason.
- **Video and broadcast:** host mute uses the server route; seat presence follows the server's video state. The watch
  page gets HLS from `/v1/watch/:id/stream` and standings through a viewer capability. The obsolete optional watch
  `broadcast` field is removed. The recording template reads `?st=` (with the older `?live=` accepted). The host's
  console now has broadcast destinations, start/stop and status, plus recordings with expiring download links.
- **Private seat messages:** the realtime grant declares the host's LiveKit identity in the contract. Messages target
  that identity instead of broadcasting data to the room; the API test verifies it matches the host's actual grant.
- **Durability:** failed engine journal writes stay queued, reject acknowledgements and block snapshots until recovery.
  Further trading intents flush previous work first. Snapshot failures remain retryable, shutdown still cleans up,
  and finished-room persistence failures are logged instead of becoming unhandled rejections.
- **Elimination and edits:** locked players cannot qualify from an undersubscribed heat. Switching Paper/Open Floor
  before the bell replaces the actor's engine/subscriptions and refreshes connected desks.
- **Reconnects:** a replaced seat, revoked capability or finished show disconnects once with an explanation; transient
  server/network failures still reconnect. This prevents two tabs repeatedly displacing each other.
- **Build and deployment:** the start greeting waits for hydration, allowing Next's production prerender. CI runs for
  all rework branches; Railway watches shared Paper source and root configuration. `docs/DEPLOY.md` maps each service,
  environment variable and provider check, including single-process hosting and private recording access on R2.
- **Validation:** 153 tests cover the contract, Paper, API/engine, reference venue, stage and web reconnects, with new
  regression coverage for journal recovery, blocked snapshots, format edits and locked qualifiers. Frozen install,
  formatting, lint, type checking and production builds are checked on Node 24. Stage golden frames cover the layouts.
  The compiled server also passes a create/invite/seat/admit/bell smoke check and restores a live room after restart;
  the production web server serves the start, new, host, watch, stage and pass routes.
  Real provider credentials, Postgres/pg-boss and a complete broadcast require the deployed rehearsal in the guide.

Both tracks stopped at M5. M6 venue protocol, M7 verified Open Floor fills/screenshare and M8 load/operational checks
remain in the plan; this integration does not claim those milestones are finished.

## 7 Oct 2026 · Track B: M3 screens, M4 video, M5 stage (and the venue screens of M6)

Branch `Codeindeed/track-b`, from the M0/M1 base. Everything on screen; the server's live socket, engine and director
are Track A's (`docs/handoff/TRACK-A.md`). Until Track A's live socket answers, every screen works over REST and says
plainly what is waiting for it.

### M3 · Host and guest screens (main's design language, V7's audit fixed)

- **The design system** on the kit's tokens: one button, fields, option cards (radio groups), segmented choices, the
  stepper, **one sheet** that slides from the right (bottom on a phone) and one modal (V7 audit B2: four sheet styles
  became one), toasts at the top centre (S6), skeletons for every load (B6), and a **layering scale**
  (`--ed-z-*`, B1). The kit's fonts are self-hosted under their own names, so the tokens and the server-drawn
  boarding pass use them as they are.
- **Start screen** (A6): no console chrome until a room exists; New contest, Continue (the room in progress), your
  rooms on this device with their state from the server, and "Have a pass or watch link?".
- **New contest** (A2): where it trades first (Paper, Open Floor, a venue with the server's venue list and why one is
  not ready), then the show as real choices instead of the drum (field, pre-show, round, break), the run of show and the
  on-air title following every change, you in the contest, when (with a date and the zone), where (Online or in person:
  never a default city), sponsorship, and a sticky Create. A half-typed contest survives a refresh. The host code is
  asked for only when the server needs it.
- **Editing really edits** (A1): the same form, filled in, saved with a new route, `PATCH /v1/rooms/:id` (name, Paper ⇄
  Open Floor, times, when, where, sponsor). The field, a venue and the host's seat stay fixed, each with its reason;
  after the bell nothing changes. "Start a different contest" closes the room after a confirmation (S13).
- **Passes**: the seat grid (every seat, its pass and where it is), one pass or several at once, each pass in a sheet
  with its link, QR code, the boarding pass the server draws, and how the email went; cancelling frees the seat.
- **Go live and the door**: open the doors; whoever says ready waits at the door with their devices and camera; let one
  in, let everyone in, or send one back with a reason they read. The bell asks first and says what it means: "3 of 4 in:
  the show runs for the 3 who are in, 1 round instead of the 2 planned" (S2). Scheduled times only remind: every bell
  is the host's (C4).
- **The console** during the show: the segment and countdown in server time, the run of show with progress, pause and
  the next bell (over the live socket), standings (realised profit after fees; open P&L shown, never ranked), who is in,
  dropped or left, and what happened from the room's own ledger; End event, then the result.
- **The guest's pass** is one flow driven by the server's view of their pass: welcome with their boarding pass → take
  the seat → (a venue account) → the seat check (camera preview, mic level, device choice) → at the door → let in, or
  sent back with the host's words and "I'm ready again" → the desk at the bell. Missed the bell, left (back before the
  bell, final after it) and the end each have their own screen. Only their own pass and the room's facts reach it.
- **The Paper desk** (as `r426` on main): market header, chart (lightweight-charts 4.2.3, the same as V7), the ticket
  (Long/Short, order value with 25%/50%/Max, leverage, stop and take presets, margin, fee, the lock line, and plainly why
  an order cannot go in), positions, fills, standings, the book, the paper account, your standing, your camera and
  activity. On a phone it becomes tabs: Terminal · Show · Activity · Seat · Rules.
- **The rules** ("How this contest works") are built only from the room, as V7's R425, for players, the host and
  watchers alike.
- **One run of show and one set of house rules**: `showPlan()` and `PAPER_HOUSE` live in `packages/contract`, so the
  screens, the passes and the engine name and time rounds the same way and state the same limits. **Open for Track A:**
  V7's server modelled 8 and 16 as tables of four (the `heats` in a room), while the show itself (V7's Producer and
  passes) halves the field each round; the screens follow the halving show. The engine should run `showPlan()` and the
  room's heats should be brought in line with it.
- The **watch page** shows the room's public facts and plays the broadcast with hls.js once the server sends it (a new
  optional `broadcast` field on `GET /v1/watch/:id`, for Track A to fill in with Egress).

### M4 · Video (LiveKit, screen side)

- A seat publishes its camera and mic from the door on (so the host sees who is waiting), with camera and mic
  switches, a device choice, the host's mute (a data message the seat obeys) and a private message to the host.
- The host's console holds one LiveKit connection for the room, shared by the seat grid and the program preview: who is
  connected, who dropped (announced), who is speaking, a mute and camera-off per seat, and the seats' messages. One
  connection, because a second one under the same identity would throw the first out.

### M5 · Stage, director and the broadcast page

- **`packages/stage`**: the program on one 1920×1080 canvas, framework-free, ported from V7's stage grid: the zones of
  each layout (starting soon, walk-in, the field, every camera, spotlight, duel, the bell, the path, standings,
  champion), the scorebug, the bug, the standings ticker, director alerts, a lower third, the stinger on a change of
  segment, tiles that morph between layouts, and a locked or out tile. Motion follows the kit's tokens and is computed
  from start times, so any frame can be drawn again.
- **The brain** (V7 R250) picks the layout with a reason when the server's director has not spoken: the bell's count
  and "TRADE", every camera (the top four, re-picked at most every 10 s), a lead change only when it is news (held 2 s,
  $5 clear and $10 up or down, or $20 clear; at most once per 45 s, for 12 s), and the cut-line duel near the end of a
  round. The server's `layout` cue leads; `auto` hands back.
- **Sound**: short synthesised cues on changes of state only (the bell, the end of a round, a new leader, a lock, the
  result), on one compressed bus set for steady loudness.
- **`/stage/[room]`**: the page Egress records (`?live=<stage capability>&url=…&token=…`): the cameras and audio, the
  program, the sounds, and the start and end of the recording. **The host's console** shows the same program (the same
  renderer), what is on air and why, the director's log, and the overrides (Auto, every camera, the leader, standings,
  the path, the field), sent as `director` commands.
- **Tests**: the brain's rules, the canvas colours against `tokens.css`, and golden frames of every layout with the
  kit's fonts (the first run writes the reference PNGs in `packages/stage/test/golden/`: look at them, then commit them).

### M6 · Venues, screen side (built early, alongside the desk)

- The venue's screen inside the desk over **VCP 1.0**: a private MessageChannel, a fresh single-use launch token on every
  load and every hello, the contest config, our clock and trading state, standings, a heartbeat (a fault after 9 s), and
  clear states for opening, not answering, "open in another window" and a version mismatch.
- The **venue board** in the host's console: the venue's signed numbers ranked by realised profit, held seats flagged,
  the trading window (open, closes only, lock), flatten everyone, and a line for every player's venue screen.

### Formatting

The repository is formatted with Prettier (`pnpm format`); this branch formatted the base files too. Track A formatting
the same files gives the same result, so the two branches merge without conflicts from formatting alone.

---

## 7 Oct 2026 · Track A · M5 · the broadcast (Egress) and recordings

- **The broadcast is composed by LiveKit Egress**, not the host's laptop: a RoomComposite egress loads the stage page as
  its template, `APP_ORIGIN/stage/<room>?st=<stage capability>` (LiveKit adds its own `url` and `token` for joining the
  video room), and sends what it draws to RTMP (at most three destinations: the address and key the host pastes), HLS
  on R2 (4 s segments; `live.m3u8` for the watch page) and an MP4 on R2 (the recording), at 1080p30.
- **Through the job queue:** `POST /v1/rooms/:id/broadcast` (`{ rtmp, hls, record }`) records the request and sends
  an `egress-start` job; `POST …/broadcast/stop` sends `egress-stop`; `GET …/broadcast` reads it. **When the show ends
  the broadcast runs on** for `ED_BROADCAST_TAIL_SEC` (30 s) so the result and the champion air, then stops (a delayed
  job: `JobQueue.send` gained `delaySec`, pg-boss `startAfter`).
- **LiveKit's egress webhooks** (the same signed `/v1/livekit/webhook`) say when it is live, when it failed (with
  LiveKit's reason) and what it recorded.
- **Stream keys stay on the server:** they are kept beside the room (`room_docs`, kind `broadcast`), never in the room
  document, and the host's view shows each destination with its key hidden but for the last four characters.
- **The watch page's stream:** `GET /v1/watch/:id/stream` gives `{ live, hls }`, the public address of the live
  playlist (`R2_PUBLIC_URL`), only while the broadcast is live.
- **Recordings:** `GET /v1/rooms/:id/recordings` (the host) lists each with its length and size and a download link
  signed for an hour (`aws4fetch`, S3 signature v4 against R2).
- **The stage capability** is the `stage` token from M2 (`POST /v1/rooms/:id/stage-token` for the host's preview; the
  egress job mints its own).
- **Settings:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET`, `R2_BUCKET`, `R2_PUBLIC_URL`, `ED_BROADCAST_TAIL_SEC`
  (in `apps/server/.env.example`). Without R2 only RTMP can run; without LiveKit the broadcast is refused (501).

### For Track B

- The stage page reads `st` (our stage capability: open the live socket with it) and LiveKit's `url` and `token` (join
  the video room as the hidden recorder) from its address. It must draw at 1920×1080 with no UI.
- The cues it draws are in `live.ts` (the section above); a reloaded stage gets the director's state and the cues on
  air in its `hello`.

---

## 7 Oct 2026 · Track A · M5 · the director's cues (contract) and the auto-director

- **The cue payloads are settled in `live.ts`** (Track B draws them in `packages/stage`): each cue has a `kind`, a
  `layer` (`program`, `graphic`, `alert`, `l3`, `state`), the `seat` it is about, `holdMs` (how long it stays; null:
  until replaced or cleared) and typed `data`. Kinds: `cut`, `title`, `bell`, `lastMinute`, `time`, `standings`,
  `result`, `break`, `champion`, `lead`, `bank`, `out`, `comeback`, `photoFinish`, `video`, `hold`, `lowerThird`,
  `clear`, `director` (the director's state: mode, on air, pinned).
- **The host's `director` command is typed** too: `mode` (auto or manual), `cut` (a seat, or null for the wide stage),
  `pin` / `unpin`, `fire` (title, standings, result, lower third), `clear`.
- **The host's and the stage's `hello`** now carries the director's state and the cues on air now, so a reloaded stage
  draws the same frame. Seats and viewers get `null` and `[]`.
- **The auto-director** (`apps/server/src/engine/director.ts`) is V7's auto-producer (`ed-auto.js`) moved to the
  server and cut to what a Paper, Venues or Open Floor show needs. It cuts the program between the heat's cameras
  (every 20 s; a new leader first; never for less than 8 s; never to a camera that has dropped), and fires the title at
  the doors, the bell, the last minute, a photo finish, time, the result and the cut, the break or the champion, a new
  leader, a comeback, a big bank (a realised profit of $100 or 1% of the start), a seat out (the 15% lock, or it left),
  a seat's video dropping, and the host's pause. Alerts go one at a time (4 s apart; up to three wait their turn), with
  a cooldown per kind and seat. The host's controls override it; a host cut holds for 30 s; manual mode fires nothing
  on its own. The mode and the pin are saved (`room_docs`, kind `director`).
- **A seat is told when it is on air** (notice `onAir`, "You're on air: the director has cut to you", as V7's desk
  said), and the board's `onAir` flag marks it.

### Changed from V7, and why

| V7                                                                 | Now                                                                                 | Why                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 cue rules, including Reveal's cards, copy waves and the caller  | The rules a Paper, Venues or Open Floor show needs                                  | Reveal is shelved (M1); the rest had no source in the new show.                                                                                                                                               |
| Stopped out, drawdown danger, combos                               | Not cued                                                                            | They come from a player's own account; a cue reaches the broadcast, and a player's account is never shown to another person. A big bank and a seat out are cued because they show on the public board anyway. |
| The auto-producer ran in the host's tab and drew the program there | It runs on the server; the stage page (Egress) and the host's preview draw its cues | The host's laptop no longer makes the broadcast.                                                                                                                                                              |

---

## 7 Oct 2026 · Track A · M4 · video, server side

- **LiveKit's webhooks** (`POST /v1/livekit/webhook`): the signature is checked (a JWT from the LiveKit project's key over
  the body's SHA-256; a forged or altered body is refused), each event counts once (LiveKit retries), and an older event
  never overwrites a newer one (they can arrive out of order).
- **Each seat's video state is in the room** (`seat.media`, new in the contract): `on`, `left` (they closed it
  themselves, or the host removed them), `dropped` (the connection was lost: any other LiveKit disconnect reason), and
  whether the camera and the microphone are published. A change writes a `seat.media` ledger event (new in the
  contract's event types) carrying what it was before. A seat that reconnects from another tab (LiveKit's "duplicate
  identity") is not a departure.
- **The host's console hears it** on the live socket: `room` frames with the seat's `media`, and notices `video.left`
  ("Ada left the video"), `video.dropped` ("Ada dropped: the connection was lost") and `video.back`.
- **The host mutes a seat** (`POST /v1/rooms/:id/seats/:seat/mute`, `{ mic, camera }`) through LiveKit's server API.
  LiveKit lets an admin mute a published track but never unmute it: the guest unmutes themselves.
- **To switch it on:** in the LiveKit project's settings, add the webhook URL `https://<server>/v1/livekit/webhook`.

### Changed from the brief, and why

| Brief                                  | Now                                                                               | Why                                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "track muted" webhooks                 | Camera and mic **published / unpublished**                                        | LiveKit sends no webhook when a track is muted, only when it is published or unpublished. A muted-but-published mic is visible to the host's LiveKit client directly. |
| Leaving the video and leaving the show | Kept apart: `seat.media` is the video; `pass.left` (M1) is still leaving the show | Closing a tab or losing Wi-Fi must not take a player out of the contest.                                                                                              |

---

## 7 Oct 2026 · Track A · M2 · the engine and realtime

The show now runs on the server. The host's browser no longer holds the Paper engine or the clock.

- **`packages/paper`**: the founder's V7 Paper engine (`ed-paper-core.js`, `ed-paper-feed.js`) in TypeScript, with the
  same rules: market orders filled after 250 ms at the worse of the arrival and due books, walking the levels; at most
  25% of the visible side; the market's taker fee; the room's 5× cap, never above the market's maximum; brackets; the
  15% drawdown lock counting open trades (the seat goes flat); flat at the close; ranked by realised profit after fees
  (open P&L shown, never ranked); every event simulated. It is deterministic (the clock is injected, `tick()` drives
  it), so tests, replays and the server run it the same way. 19 unit tests.
- **The room actor** (`apps/server/src/engine`): one per live room, in memory. The clock is read from the room document
  (the round's `from`/`to`, a paused round's time left), so the server's wall clock is the authority and a restart
  keeps it right. When a round's time is up the actor closes it flat and hands the standings to the room service, which
  writes the result, makes the cut (top 2 of each heat, the winner of the final) and opens a break. **Every bell is the
  host's**: a break waits for the host, and nothing starts on its own (V7 audit C4).
- **The show's rules in the room service:** a field of 8 plays two heats of four, then the final; 16 plays four heats,
  two semi-finals, the final. `endRound`, the next heat's bell after a break, `pause` and `resume` live beside the M1
  rules. REST (`/doors`, `/ring`, `/close`, `/admit`) and the socket's host commands call the same service.
- **Durability:** every change to the accounts is an engine op, written in order to a new, private, hash-chained
  table (`engine_ops`, migration `0001_engine_ops`) **before the order is acknowledged**; a snapshot every 2 s
  (`room_docs`, kind `engine`). At start-up every live room is reloaded from its snapshot plus the ops after it: no fill
  is lost and the clock is right (tested by restarting a server mid-round on the same database).
- **The live socket** (`apps/server/src/realtime/gateway.ts`, `@fastify/websocket`): capability tokens, channels per
  role, **a seat's account only to that seat** (tested, and every message in the tests is checked against the
  contract), resume from `seq` (a buffer of the last 2,000 frames per room), one ack per command id (a retry is
  answered, not repeated), heartbeats every 20 s, backpressure (a socket behind by 512 KB stops getting market frames;
  by 4 MB it is closed to reconnect and resume). On a restart every socket is told `4012` (come back).
- **Prices** (`apps/server/src/integrations/phoenix.ts`): one Phoenix socket per market, shared by every room trading
  it, with backoff and the `SOL` → `SOL-PERP` retry; fees and maximum leverage from Phoenix's market list; Jupiter's
  price as the independent check every 10 s. While Phoenix can't be reached the feed sends rehearsal prices, labelled
  so, and **a room takes them only before its bell**. After the bell a missing book goes stale (15 s) and trading on
  that market pauses. `ED_PAPER_FEED=rehearsal` uses rehearsal prices throughout (local runs, demos, the simulation).
- **The simulation** (`apps/server/src/sim`): 16 bot seats (V7's momentum, fader and scalper) run a whole show through
  REST and the socket: create, invite, seat, ready, let in, doors, the bell, four heats, two semi-finals, the final,
  the host ringing every bell after a break. `pnpm --filter @earnduel/server sim` runs it in-process on a virtual clock
  in seconds (also a test); `-- --url http://localhost:4000` runs it against a running server in real time.

### Changed from V7, and why

| V7                                                                                                | Now                                                                                                                                               | Why                                                                                                                         |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| The engine and clock in the host's tab, snapshots relayed over LiveKit data messages every 250 ms | On the server; the live socket sends frames as they change (market at most 4/s, accounts on every fill and every second while a position is open) | The plan's first rule. A hidden or busy host tab no longer stalls trading or the timer.                                     |
| Engine state kept in the host's browser storage to survive a reload (R420)                        | A snapshot every 2 s plus a journal of every op in Postgres                                                                                       | It survives a server restart, and no fill is lost between snapshots.                                                        |
| Paper fills in the room's public ledger (`fill.paper`)                                            | Fills stay in the private journal; the public ledger gets each round's result (`round.end`)                                                       | `GET /v1/rooms/:id/events` is public; a player's trades are never shown to another person.                                  |
| House bots inside the engine                                                                      | Removed; the simulation drives real seats through the socket                                                                                      | The server's engine should only hold people's seats; the simulation tests the real path.                                    |
| Each round continued the same accounts                                                            | Each heat starts level: fresh accounts for its seats                                                                                              | Heats are compared to decide who goes through; a final between seats from different heats is fair only from the same start. |
| Rounds after a break followed the run of show on their own                                        | The host rings each one                                                                                                                           | V7 audit item C4.                                                                                                           |
| Uppercase engine messages ("NOT ENOUGH SIZE IN THE BOOK")                                         | Sentence case, with a code (`depth_cap`, `leverage`, `trading_paused` …)                                                                          | The screens show the server's words; a code lets them react without parsing text.                                           |

### Also

- `@fastify/websocket` and `ws` added to the server; the server's `ED_PAPER_FEED` and `JUPITER_API_KEY` settings.
- The lint errors that were already there are fixed: the control-character checks are intended (marked so), and two
  needless assignments are gone. A missing `!` in a venue test made the server's typecheck fail; fixed.

---

## 7 Oct 2026 · Track A · M2 · the live contract

Branch `Codeindeed/track-a` (from `Codeindeed/framework-port`). The WebSocket messages in
`packages/contract/src/live.ts` are settled first, so the screens (Track B) and the engine build against one shape.

- **How a connection runs** is written at the top of `live.ts`: a capability token in the address, a `hello` with a
  snapshot of what the role may see, then `frame`s on channels; `resume` after a reconnect; one `ack` per command id.
- **`seq` is the room's, not the connection's.** Every frame the room sends takes the next number; a connection gets only
  the frames its role may see, so a client sees gaps. That lets one replay buffer per room serve every reconnect.
- **Who gets what** is in the contract (`LIVE_CHANNELS`): `account` to its own seat only (never the host, viewers or
  the stage), `cues` to the host and the stage, `notice` to the host and seats.
- **Close codes** (`LIVE_CLOSE`): bad token, forbidden, no room, bad message, too slow, replaced, over, restart.
- **New REST routes for the two read-only roles:** `POST /v1/watch/:id/token` (a viewer token, for anyone with the watch
  link) and `POST /v1/rooms/:id/stage-token` (the host asks; Egress uses it in M5). Host and seat tokens are unchanged.

### Changed from the draft, and why

| Draft                                                                       | Now                                                                                                | Why                                                                                                                                               |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Orders `market` or `limit`, a `cancel` command, working orders with a price | Market orders only; no `cancel`; `orders` lists the pending ones (filled after the 250 ms latency) | The V7 Paper engine has only market orders. A limit book would be a new feature, not a port; it can be added later without breaking these shapes. |
| `clock` had no word on the next step                                        | `next`: what the host's next bell starts (`{ heat, label }`)                                       | Every bell is the host's; the console needs to say what the bell will start without working it out.                                               |
| `standings` was a list of rows                                              | adds `heat` and `final`                                                                            | A Fours or 16-player show runs heat by heat; the board says which heat it is and when the rows are its result.                                    |
| `account` had no trading state                                              | `trading: { state, why }`                                                                          | The desk says why it can't trade (before the bell, paused, locked, out) in the server's words.                                                    |
| `fill` had no reason                                                        | `why` (manual, close, stop, take-profit, drawdown lock, flat at the close, left the room)          | The desk and the activity list say why a position closed.                                                                                         |
| `notice` had no seat                                                        | `seat`                                                                                             | The host's console announces "Ada left" against the seat.                                                                                         |
| `ack` carried only ok/error                                                 | adds `result` (an order's fill)                                                                    | The desk confirms the fill price without waiting for the next account frame.                                                                      |
| Host commands had no "send back"                                            | `sendBack`                                                                                         | The door's three actions (admit, send back, accept all over REST) all exist on the socket.                                                        |

## 7 Oct 2026 · M0 foundation and M1 server API

Branch `Codeindeed/framework-port`, started as a fresh history (an orphan branch) at the owner's request; the V7 code
is read from `main` and ported, not copied in. `main` was tagged `v7-final` first.

### M0 · Foundation

- **Monorepo** (pnpm workspaces + Turborepo): `apps/web`, `apps/server`, `packages/contract`, `packages/ui`,
  `packages/eslint-config`, `venues/reference`. Strict TypeScript everywhere, ESLint + Prettier, one `pnpm test`.
- **Web:** Next.js 16.4 (App Router), React 19.3, Tailwind CSS 4 with the kit's tokens (`packages/ui`), the kit's own
  fonts (Unbounded, Geist, Geist Mono) loaded locally. For now one page, which reads the server's health through the
  typed contract: the proof that client and server are wired. The host and guest screens are M3.
- **CI:** `.github/workflows/ci.yml` runs format, lint, typecheck, tests and both builds on every push and pull request.
- **Deploys:** `railway.json` (server) and `docs/DEPLOY.md` (Railway and Vercel, step by step). Not yet deployed: the
  Railway and Vercel projects need the owner's accounts.
- **Two tracks from here.** Track A (server, engine, integrations: `docs/handoff/TRACK-A.md`) and Track B (everything
  on screen) build M2–M8 in parallel on their own branches. The live socket's contract,
  `packages/contract/src/live.ts`, was drafted now so both build against one shape; Track A owns it from here.

### M1 · Server API (port of `server/` at `v7-final`)

- **Fastify 5 + ts-rest:** every route is declared once in `packages/contract` with zod and checked on both sides;
  responses are validated before they leave the server.
- **Drizzle on Postgres** with migrations (`apps/server/drizzle/`); PGlite locally and in tests, so the tests run the
  real SQL. The same four tables as V7 (rooms, pass_tokens, events, room_docs).
- **The room service** is the V7 rules, unchanged in behaviour: passes move forward only, a seat is reserved when the
  pass is made, the door (ready → admit / send back), the bell starts with whoever was let in, leave before and after
  the bell, revoke frees the seat, the field fixed at creation, the hash-chained ledger. New: changes to one room run one
  at a time, and each write carries the version it read, so a second writer can never overwrite the first.
- **Hosting is open with no sign-in, behind a host code:** `HOST_ACCESS_CODE` (sent as `x-host-code`) replaces V7's
  `ED_OPEN_ROOMS` / `ED_ALLOW_DEV_HOST`; per-address limits (rooms and passes per hour) use `@fastify/rate-limit`.
- **Pass emails go through a job queue** (pg-boss on Postgres, in-process locally): an email is retried and survives a
  restart. The pass says `queued` until the job has run. The email and the boarding-pass image are the V7 artwork.
- **Tokens:** room capabilities are now standard JWTs (HS256, `jose`); LiveKit tokens come from `livekit-server-sdk`;
  launch tokens are EdDSA JWTs with a fresh `jti` each, signed from a key set (`EARNDUEL_SIGNING_KEYS`) that can hold
  several keys, so keys can be rotated.
- **Venues:** the registry, control calls, signed events (HMAC for now), gap pulls, the trading window and the board
  ranked by realised profit after fees, ported as they were. M6 moves signing to RFC 9421 (Ed25519) per VCP 1.0.
- **Tests:** the V7 contract suites, ported to Vitest and run against the app itself (`app.inject`) on PGlite: the room
  from creation to close, the door, roles, refusals, fixtures, pass emails, venues against the real test venue, launch
  tokens and key rotation.

### Changed from V7, and why

| V7                                                                                    | Now                                                                                | Why                                                                                     |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Pass link `/#contest=…&role=seat&pass=…`                                              | `APP_ORIGIN/pass/<token>`                                                          | The new client has real routes; the token stays the only capability.                    |
| A separate public pass site (R301)                                                    | One API; the invitee routes need no sign-in, the host routes need the host's token | The split existed to get around Vercel's team protection; a server on Railway has none. |
| Host relays the clock (`POST /clock`) and the watch state (`POST /watch`)             | Removed; the server's clock and the live socket replace them (M2)                  | The plan's first rule: the server decides, the browser only shows.                      |
| Cloudflare Stream live input, WHIP from the host's browser (`/stream`, `/recordings`) | Removed; LiveKit Egress composes and records on the server (M5)                    | The host's laptop no longer uploads the broadcast.                                      |
| Viewer and "program" LiveKit tokens for a `.watch` room                               | Removed; the watch page plays the Egress HLS (M5)                                  | The same reason.                                                                        |
| `play: reveal` accepted by the schema                                                 | Gone from the contract                                                             | Reveal is shelved; a new contract need not carry it.                                    |
| An in-memory store beside Postgres                                                    | PGlite only                                                                        | One store implementation, and the tests run real SQL.                                   |
| `EARNDUEL_LAUNCH_PRIVATE_KEY` (one PEM)                                               | `EARNDUEL_SIGNING_KEYS` (a JWKS)                                                   | Key rotation without downtime, as M6 needs.                                             |

### Versions chosen

- **Next.js 16.4**, not the plan's 15: the current release, and nothing had been written for 15.
- **zod 3.25**, not 4: ts-rest 3.52 (the current stable) requires zod 3.
- **TypeScript 5.9:** the line Next.js and typescript-eslint support.
- **ESLint 10 + Prettier**, not Biome: Next.js ships its lint rules for ESLint.

## 8 Oct 2026: the founder's on-air displays (rule 2 amended: programme only)

Decision: a trader's own chart, trades and risk may go on the broadcast programme and the host's console, as in V7
(`ed-stagegrid.js` Split · screen, R270). Another trader still never sees them. docs/RULES.md rule 2 now says exactly that.

- **Contract** (`packages/contract/src/live.ts`): layouts `screen`, `solo`, `desk`; a `terminal` cue (chart candles, open
  trades with entry / liquidation / stop / take, last fills, realised, open, in trades, available, drawdown against the
  limit); alert cues `stopped` (V7 C10) and `combo` (C11); lower-third `kind` (trader, trade, stat, market, proof);
  director `fire` takes `terminal` and a lower-third `kind`. `terminal` rides the `cues` channel (host and stage only).
- **Server**: `Director` gets a `terminal(seat)` feed from the actor (`terminalOf`: the market the seat trades, its
  trades, fills and risk). The caller's focus visit airs the trader's window when it has prices (the public focus card
  is the fallback). New rules: C10 stop / take / liquidation alert, C11 three winning closes in a row, C8 trade alert
  lower third for the trader on air (45 s cooldown), C13 drawdown lower third from 60% of the limit (2 min cooldown).
- **Stage** (`packages/stage`): Split · screen (terminal card beside the camera), Solo (the winner, realised first),
  Caller desk (the top three on camera, the standings, what is next; now the break's default), lower-third kickers by
  kind, sounds for the new cues.
- **Host console**: layout buttons Split · screen, Solo, Caller desk; "Their terminal" beside the lower-third buttons.
- **Tests**: `director.test.ts`: the window reaches the stage and no seat; the old "no account in cues" check now
  excludes the `terminal` cue and asserts no seat receives the `cues` channel.
- **Not yet ported from V7**: see the next entry for what was added; still open: Q8 (they have met, needs earlier rooms on
  the ledger), C15 as its own race bar (the cut-line duel covers it), C20 poll (needs a crowd), C28 to C30 venue cues,
  and the host's own camera as a source.

## 8 Oct 2026: the pre-show sheet, the remaining cue rules, rehearsal traders

Checked against the first import (`b18c5c2`, V7): `work/v5/ed-stagegrid.js` (`CUES`, Q1 to Q9), `ed-auto.js` (C1 to C30),
`ed-paper-core.js` (`addBot`, personas), `ed-room7.js` (rehearsal joins marked SIMULATED).

- **Pre-show cue sheet** (`apps/server/src/engine/preshow.ts`, contract cue `preshow`): while the doors are open and nothing
  else is on air, Q1 Starting soon (20 s), Q2 Lineup (12 s), Q3 Bracket, how it works (when there is more than one table),
  Q4 Full bracket, then per snake-seeded table of four Q5 lineup, Q6 Quad (two or more ready), Q7 each ready player (never
  an unready one), Q5 bracket with the table lit; the sheet repeats until the bell (Q9 is the bell cue). Q8 is skipped and
  logged. The host's hold stops it. The stage draws each cue as its V7 layout.
- **Moments** (cue `moment`): C19 the trade of the round (best closing profit of the heat, aired before the break or the
  champion), C2 the table's faces (versus) in the break after "up next", C21 the podium and the recap after the champion.
  All lines come from the room's results.
- **Lower thirds**: C17 up next (break), C23 the caller's line under a colour card (2 min cooldown), C25 market move
  (at least 0.5% in two minutes, 5 min cooldown); kinds `caller`, `next`.
- **Rehearsal traders**: added, then removed the same day (8 Oct 2026): the host did not want simulated traders. The route,
  the service method, `engine/bots.ts`, the doors-bar button and their test are gone.
- **Tests**: `apps/server/test/preshow.test.ts`.

## 8 Oct 2026: the broadcast that starts by itself, and the end-of-show wrap-up

What the host's test showed (LiveKit dashboard, Render log, console): the Egress started and joined the room, but its duration
was 0 s and it recorded nothing; the broadcast stayed "starting" until the server's own 120 s timeout stopped it; and the
server received no LiveKit webhook at all (no `POST /v1/livekit/webhook` in the log, the request ids had no gaps). So there
were two faults: LiveKit was not delivering webhooks (a LiveKit Cloud setting, not an environment variable), and the stage
page never told Egress to start recording.

- **Go live starts it** (`services/broadcast.ts` `autoStart`, hooked to `room.doors`, with the countdown and the bell as
  backstops): the watch page and a recording start by themselves with the outputs the host chose before, or the defaults.
  Nothing starts when LiveKit is not set up; a broadcast the host stopped on purpose is not restarted by the bell.
  The host's panel no longer has "Go on air": it shows the state, offers "Start the broadcast" or "Try again" when it is
  off or failed with the doors open, and "Add a streaming service" before the doors (`arm`: remembered, used at Go live).
- **The stage page** (`stage-page.tsx`) starts recording as soon as it is connected to LiveKit (after 1.2 s), or after 12 s
  without LiveKit (the program is recorded anyway), instead of waiting for a first frame. It reports how far it got
  (`POST /v1/rooms/:id/broadcast/beacon`, stage capability: loaded, connected, recording, error), so a broadcast that does
  not start says where it stopped (in the panel and in the failure message).
- **No dependence on webhooks**: while starting, live, stopping, and after it until its files are found, the server asks
  LiveKit (`listEgress`) at most every 3 s (`refresh`): active makes it live, failed or complete-before-active makes it
  failed with the reason, and the finished MP4 is read from LiveKit and listed. The starting timeout is 120 s, measured
  from the ask (`askedAt`). The webhook still works and records the same things.
- **Downloads** save instead of playing (`response-content-disposition` on the signed link, a named file).
- **The wrap-up** (`producer/wrap-up.tsx`, `GET /v1/rooms/:id/recap`, `services/recap.ts`): ending the show no longer sends the
  host away at once. A window shows the champion, every round's order and profit, the duration, and the video: the server's
  recording ("Save the video", ready about a minute after the show ends) and the host's own copy ("Save my copy"). Finish
  takes the host to the result page, which now also lists the recordings.
- **The host's own copy** starts by itself when the doors open, and a tab with an unsaved copy asks before it closes.
- **Viewers**: the watch page shows "N watching now" (the live socket's count, which the host console already showed) and
  asks for the stream every 5 s until it is up.
- **Tests**: `broadcast.test.ts` (Go live, the beacon, LiveKit asked when no webhook comes, a manual stop, the recap).
- **Not done**: a WHIP stream from the host's browser (the founder's other path).

## 8 Oct 2026: the founder's steady 30 fps MP4 for the host's own copy

V7 R220 (`ed-rec7.js`), ported: `producer/take.ts` records with a worker clock (`lib/ticker.ts`, not slowed in a background
tab) at 30 frames a second on a fixed grid (a late tick repeats the last picture, so nothing is dropped and the length is
exact), WebCodecs H.264 High (6 Mb/s, a keyframe every 2 s), the room's sound mixed here and encoded as AAC (or Opus), and
mp4-muxer writing a fragmented MP4 built as a Blob of chunks (a long show is not one big array). A browser without WebCodecs
or `MediaStreamTrackProcessor` (Firefox, Safari) falls back to the MediaRecorder WebM. The program canvas
(`stage/program.tsx`) also draws from the worker clock while the tab is hidden, so the picture does not freeze.
New dependency: `mp4-muxer` in `apps/web` (`pnpm --filter @earnduel/web add mp4-muxer`). Not verified: the remote cameras'
video elements may stop updating in a hidden tab (a browser decision); the picture, the sound and the clock keep going.

## 8 Oct 2026: "Host left the video" when people were admitted

Cause (from the host's report and the LiveKit session log: the host's connection left as CLIENT_INITIATED and joined half a
second later): the host's lobby page (`passes-step.tsx`) and the console (`producer.tsx`) each made their own LiveKit
connection under the same name, so going from admitting people to the console closed one just before opening the other. It
only showed once LiveKit's webhooks started arriving, and the server reads a `host:` connection as the host's own seat, so it
told the host "Host left the video", then "back".

- **One connection for the host's area** (`host-room.tsx` now holds `HostVideoRoom`; the console and the lobby only use it):
  moving between host pages no longer disconnects. `HostVideoRoom` always renders the same LiveKit component (it connects
  when the grant arrives), so the pages under it are not rebuilt when it does, and it makes no grant for an ended room.
- **A grace period** (`ED_VIDEO_GRACE_MS`, default 5 s, 0 in tests): a video connection that leaves and comes back inside it
  (a reload, a page change, a blip) changes nothing and tells no one; one that stays gone is reported after it.
- **No notice about yourself**: the host is no longer told "left the video", "dropped" or "back" about their own seat.
- **Tests**: `video.test.ts` (back inside the grace is not news; gone is said after it).

## 8 Oct 2026: the founder's feedback: the GO moment, the race chart, more data and fewer faces

- **GO moment** (`stage/draw.ts` `bell`): one word centred in its ring ("GO", the countdown digits before it), the label
  directly under it, an expanding ring; it airs 1.8 s, not 5 (`HOLD.bell`), and the scorebug, lower third and ticker stay off
  it (`renderer.ts`). Before, "TRADE" filled the ring edge to edge, its label sat 300 px above, and the scorebug showed over it.
- **Race chart** (`cards.ts`): labels are 58 px apart (a name and an amount are about 56 px) and kept inside the card. A race
  where fewer than two traders have moved is not aired (the leaderboard airs instead).
- **Rhythm** (`engine/caller.ts`): faces about a fifth of a round, data four fifths. A face stretch is 5 s (6 s in the last
  part), a card 10 s, a visit two cards, then faces again. Visits: focus (the trader, where they stand), mix A (every entry on
  the price, the P&L race), mix B (long or short, the tape), mix C (the danger board, the leaderboard), "if it ended now".
  The cut-line, last-minute, quiet and run rules are unchanged.
- **The trading floor** (cue `floor`, `engine/actor.ts` `floorOf`, `engine/director.ts`, `stage/cards.ts` `floorCard`): four new
  data cards. Battle: every open trade's entry as a line on the market's candles, one colour per trader. Long or short: the
  split of open value, and each trade. Danger board: each trader's drawdown against the loss limit. Tape: the latest fills
  with realised profit. They go on the `cues` channel only (rule 2); a venue room or a room without prices airs the
  leaderboard in their place. The candle chart is one helper shared with the trader window.
- **Camera views switch** (`DirectorState.cameras`, command `cameras`, "CAMERA VIEWS" in the director's layers): off keeps
  the program on data cards, one after another (each card is held 1.5 s past its slot, so no flash of faces). It changes only
  what airs: nobody's video connection and no recording is touched.
- **Cleaned**: the pre-show log nothing read; `.tmp/` ignored (`git rm --cached .tmp/t2/venue.json` still to run); the venue
  spec's status line for VCP over a `MessageChannel` (built on our side).
- **Tests**: `caller.test.ts` (the new rhythm, the data share, cameras off).

## 8 Oct 2026: aligned with NectarFi's audit of their built backend

New: `docs/venues/nectarfi-integration.md` (the user story, how it fits together, a 25-row comparison, what EarnDuel builds and in
what order, what NectarFi's frontend must build (their `/link` popup and `/earnduel` iframe page with the VCP handshake), what
our own frontend needs, what each side needs from the other, the revised checklist, and answers to their open questions).
`vcp-1.0.md` changed to NectarFi's built shapes: control paths `/arena/v1/venues/earnduel/…`, snake_case on the contest create,
the token exchange at `/arena/v1/oauth/token`, spectator tokens and region dropped from v1, API addresses left as
`<EarnDuel API>` until decision A, and the status table rewritten. No code changed: the signing (RFC 9421), the OAuth link and
the path and field changes are the next build.

## 8 Oct 2026: the traders' GO, labelled tables, and open P&L kept out of the order

- **Traders' countdown** (`show/bell-countdown.tsx`, `.css`): after the 15 s count the ring said "TRADE" at 120 px, wider than the
  320 px ring. It now says "GO" (two letters, about 180 px in a 300 px circle) with "Trading is open" as its label. The stage's
  own GO (`stage/draw.ts`) was redesigned the same way earlier.
- **Labelled tables** (`stage/cards.ts`): every data card has a line under its title saying what the numbers are (the race: each
  line is one trader's realised profit; the leaderboard: ranked by realised profit, open P&L shown never ranked; if it ended now;
  hot and cold: change in realised profit over two minutes; every entry: candles are the market, each coloured line is one
  trader's entry; long or short; the danger board: drawdown from peak equity, locked at the limit). The leaderboard has OPEN P&L
  and REALISED column heads; the tape names its columns (AGO, TRADER, SIDE, SIZE @ PRICE, REALISED ON A CLOSE).
- **Open P&L never ranks, and never breaks a tie** (`paper/engine.ts`): ties on realised profit used to fall to equity, which
  includes open P&L; they now share the realised profit and are put in seat order. The host HUD's "RETURN / RISK" used realised
  plus open; it is now "REALISED / RISK". Founder's answers: at the bell, open trades close at market and that result counts
  (unchanged, as NectarFi's flatten does); Paper ranks by realised profit only, open shown beside it.
- **NectarFi** (`docs/venues/nectarfi-integration.md`): decisions recorded: the API stays on Render, venue rooms show fees, and
  we adopt NectarFi's shapes everywhere (trigger strings included).

## 8 Oct 2026: the traders' feedback: one-click close, 50× leverage, positions in the tabs

- **Close is one click and always 100%** (`guest/desk/trade-panel.tsx`): the amount field, slider, 25/50/75/Max chips and the
  confirm step are gone. A trade's Close closes the whole trade; "Close all" (with more than one trade) closes every trade,
  without a "Yes / Cancel". The server still accepts a part (`frac`); nothing in the desk asks for it.
- **Leverage cap 50×** (`PAPER_HOUSE.leverage`, `paper/engine.ts` `DEFAULTS.leverage`; was 5×), still never above a market's own
  maximum. A new `defaultLeverage` (5×) is where the ticket's ruler starts and what an order that names no leverage gets, so
  nothing opens at 50× by accident. At the cap a trade is liquidated on about a 1.5% move against it, before the 15% lock can
  fire; the ticket shows the liquidation price live. Paper tests updated (cap tests now refuse 60×).
- **Positions tab** (`desk-panels.tsx`): the open trades are the first tab, with a count (Positions · Fills · Summary · Standings
  · Order book), each with its own Close; the separate Open trades card is gone from the ticket column.
- **In trades and Available to trade** moved from their own card to the end of the market bar (`market-bar.tsx`); the account
  card now shows only the near-the-limit and locked warnings.
- **Cleaned**: 14 CSS rules of the old amount-to-close panel, the confirm and the account card.

## 8 Oct 2026: corrections after reading NectarFi's backend source

Read `mobile-server/src/arena` (branch `emmanuel`). Two things in the earlier alignment were wrong, because their audit's prose
paraphrased their code: the contest body is `startBalance` and `roundMin` on the wire (the Rust fields are snake_case but serde
renames them to camelCase), and the `position.closed.trigger` words are exactly ours (`player, stop, take_profit, liquidation,
flatten, seat_out`). Neither needs a change on our side; the doc and `vcp-1.0.md` are corrected. Also found: their signature label
is `sig1`, the content digest is covered only when there is a body, the signed target address is built from their
`ARENA_PUBLIC_BASE_URL`, the client assertion's audience is their token endpoint, and our one key serves launch tokens, client
assertions and control calls (so a second key is optional). `docs/venues/nectarfi-integration.md` gained section 10 (what each
side configures, every key and secret, the story step by step, and how to keep it running).

## 8 Oct 2026: NectarFi on our side (VCP 1.0 as their arena is built)

- **Signing** (`lib/httpsig.ts`): RFC 9421 with Ed25519 in their exact shape (label `sig1`, covered `@method`, `@target-uri` and,
  with a body, `content-digest`; a hex nonce; `alg="ed25519"`). Our one key (`EARNDUEL_SIGNING_KEYS`, first key) signs launch tokens,
  the client assertion and every control call, so it needs no second key. `launch.ts` exposes `signer` and `assertion`.
- **Control calls** (`integrations/venues.ts` `call`): on `<api>/arena/v1/venues/earnduel/…`, signed, with an `Idempotency-Key`; the
  contest body stays `startBalance`/`roundMin`; the seat account carries `player`; `seat.out` is its own call (`seatOut`), sent
  when a seat leaves a live show and when it crosses the 15% drawdown (measured from the account's peak equity, once).
- **Their events**: checked against their key set (fetched from `VENUE_NECTARFI_JWKS_URL`, kept 10 min, refetched once in 30 s on an
  unknown key id) at the address they signed for (`ED_PUBLIC_API_URL` + `/v1/venues/nectarfi/events`), with the 5-minute clock rule
  and a nonce seen once. The test venue keeps its HMAC.
- **Linking**: `POST /v1/invites/:token/venue/link/start` (the address of their `/link` page with our client id, the exact
  redirect address, a state tied to the pass, a PKCE S256 challenge) and `POST /v1/venues/:venue/link` (the code and state:
  the code is traded at `/arena/v1/oauth/token` with an EdDSA client assertion, then the seat's account is made for that
  player). Web: the pass opens the popup inside the click and waits (it also asks again every 2 s), and `/link/<venue>`
  hands the code to the server, tells the pass and closes.
- **Venue room screens**: rules say market orders, at most three positions, ranked after the venue's fees; the host board says
  "after fees"; the venue board ranks by realised profit and no longer breaks a tie by equity; a seat that is out sorts last and
  shows as locked in the standings. Every room's rules now say the show is streamed and that trades and risk may be on air; the
  "a tie goes to the higher account value" line is gone (open P&L never breaks a tie).
- **Settings**: `VENUE_NECTARFI_CLIENT_ID`, `_JWKS_URL`, `_AUTHORIZE_URL`, `_REDIRECT_URI`, `_MARKETS` and `ED_PUBLIC_API_URL`
  (see `apps/server/.env.example`). NectarFi shows as ready to hosts only when all of them are set.
- **Tests**: `httpsig.test.ts` (the format, built again by hand), `venue.test.ts` (a stand-in NectarFi that checks our signatures
  and assertion independently: the popup link, the signed account, the launch token, signed events accepted and replayed,
  changed, unsigned, unknown-key and old ones refused, and `seat.out` once at the drawdown).

## 8 Oct 2026: EarnDuel's side of the venue iframe, finished and testable without NectarFi

- **The desk's frame** (`guest/venue/venue-frame.tsx`): it now connects even if the frame loaded before the host existed or the host
  was made again (the old code connected only on a `load` event it could miss, and was rebuilt whenever the invite object was
  fetched again); it sends everything VCP 1.0 asks of the host: `overlay.zones` (one full zone: nothing of ours covers their
  page), `account.update` (this seat's realised profit, open P&L, rank, fills, out, from the board), `focus` (on air), and
  `announce` (the bell, and being put out), besides the clock, trading state and standings it already sent.
- **A stand-in venue page and a dev page** (`/dev/vcp-widget` and `/dev/vcp`, 404 in production): the stand-in does what NectarFi's
  `/earnduel` has to do (accepts `vcp.connect` only from EarnDuel's origin, answers `vcp.hello` with `vcp.ready` at once, answers
  pings, shows the token, clock, trading state, account, standings and announcements, and can send intent, refresh, fault and
  "opened elsewhere"). The harness page runs the same iframe attributes and VCP host as the desk against it. It is also the
  reference for NectarFi's team.

## NectarFi screen gets the whole desk (8 Oct 2026)

- A venue room's Terminal tab now shows only the venue's own screen at full width (and taller on large screens). The bout
  timer, the standing and the camera moved to the Seat tab; the Show tab keeps the timer and the board.
  Files: `apps/web/src/components/guest/desk/trader-desk.tsx`, `apps/web/src/components/guest/venue/venue-frame.tsx`.
- Found in the sandbox: NectarFi's widget calls `/arena/v1/competition/*` with an `authorization` header, which their CORS
  (`build_cors`) does not allow, so every preflight returns 400. Their side to fix; nothing changed here.

## Switching assets reloads the chart (8 Oct 2026)

- A trader reported the chart did not load after switching SOL → ETH. The chart is now rebuilt per market (`key={sym}`), frames
  its price range and time span on the market's first candles, and says "Waiting for this market's prices…" while a market
  has none, instead of staying blank. Files: `guest/desk/trader-desk.tsx`, `guest/desk/price-chart.tsx`.

## Production hardening, phase 1: stop the crashes (9 Oct 2026)

Why: Render showed `Instance failed: exited with status 134` (a V8 heap abort) several times a day on 8 Oct, and every restart
left players on "Your pass did not load". Plan: `.claude/plans/steady-percolating-squid.md` (phase 1). Nothing here has been
run yet: the user runs the checks.

- **Memory.** The paper engine kept 512 book snapshots per market with no depth cap; it now keeps at most 128 and none older
  than 5 s but the one in force at the window's start (`bookHistory`, `bookWindowMs`, `packages/paper/src/engine.ts`), and a
  side is at most 50 levels and never throws on a malformed feed (`book.ts`). A `hello` carries an hour of candles for seats
  only (the only roles that draw a chart), shared for a second; viewers and the stage get two (`engine/actor.ts`). The live
  snapshot is written every 10 s instead of 2 s (the journal still covers every operation after it). `flushAccounts` no
  longer copies every socket per seat.
- **Rooms.** A restart reloads only the rooms whose clock runs (`live`, `break`); a room with its doors open is made when
  someone connects, and let go after 15 min without anyone (`engine/hub.ts`).
- **Crashes.** Feed listeners are isolated (one room's error no longer stops the others), a malformed Phoenix frame is
  dropped and logged, the rehearsal timer is guarded, the gateway has a catch on every command and a process-wide socket cap
  (`ED_MAX_SOCKETS`, default 10000). `index.ts` handles `unhandledRejection` (log, keep serving) and `uncaughtException` (save
  the rooms, exit), has a 10 s shutdown deadline, and restarts cleanly past 90% of the heap limit instead of aborting (exit
  134). Jupiter and Phoenix REST calls have timeouts; Jupiter's 429 backoff resets.
- **Deploys.** The server opens its port first, holds the rooms until it owns the database lock, and waits for the previous
  server to release it (`ED_LOCK_WAIT_MS`); live sockets get a "starting" close in the meantime (`hub.hold()`, `app.startEngine()`).
  `ED_ONE_SERVER=1` must stay unset on a host that overlaps deploys (docs/DEPLOY.md).
- **Probes.** `GET /v1/ready` (contract first): database answers, rooms running, heap/rss/sockets. `vitals` is logged every minute.
- **Client.** Reconnect jitter grows with the wait (`apps/web/src/lib/live.ts`) so a restart is not a wave of simultaneous hellos.
- Tests added: `packages/paper/test/book.test.ts`. Existing tests that may need a look: any that expected a viewer's `hello` to
  carry 720 candles, a `doors` room to be reloaded at boot, or a snapshot within 2 s.

## Production hardening: video quick wins (9 Oct 2026)

Nothing here has been run yet. From the video review in `.claude/plans/steady-percolating-squid.md`.

- **Broadcast load.** The stage page (the page Egress records) joins the video room with `autoSubscribe` off and receives only
  the seats it needs: the heat on now, the seat the director has on air and any seat a cue is about (`wantedSeats` in
  `lib/stage-input.ts`, `useTrackVideos` in `components/stage/track-videos.ts`). It used to decode every seat's camera at full
  quality (up to 16) to draw at most four. A room of four seats or fewer wants everyone. Seats' sound follows the same rule.
- **Canvas.** The program canvas draws at most every 30 ms (it drew on every animation frame, 60 a second, for a 30 fps encode).
  The background is not yet cached: that changes the golden draw calls in `packages/stage`, so it waits for a run with goldens.
- **Seats.** A seat publishes 720p at 30 fps, VP8, with simulcast (`components/video/seat-video.tsx`); a seat can no longer
  publish a screen share (`integrations/livekit.ts`).
- **Quality.** The guest sees a line when their own connection is poor; the host's seat tiles say "Weak connection".
- **Watch player.** Sits two segments behind live, catches up at up to 1.1x, recovers from network and media errors, says
  "Reconnecting to the broadcast…", offers "Go live" past 12 s behind and "Tap for sound" (`components/watch/watch-page.tsx`).
- **Broadcast.** A broadcast that fails while live restarts by itself, up to 3 times in 10 minutes (`services/broadcast.ts`).
  `ED_BROADCAST_START=doors|bell` chooses when it starts on its own (default doors, as before). The video room is no longer
  deleted at the end of the show until the tail has aired (it cut the recorder off), and the stage page's own end-of-recording
  is now a 15-minute safety net, so the tail is one setting (`ED_BROADCAST_TAIL_SEC`).
- Docs: R2 lifecycle rule for `live/` (DEPLOY), 90 s → 120 s in earlier entries.
- Not done (needs a measurement or a decision): shorter HLS segments (LiveKit's preset keyframe interval decides), host
  tiles on a low layer (the host's room takes every seat at full quality because the program preview draws from hidden
  elements), hearing the host in the seats, the viewer-stream provider adapter.

## Production hardening: parts as folders, and tooling (9 Oct 2026)

Nothing here has been run by the assistant except the two read-only scripts named below. The plan is in
`.claude/plans/steady-percolating-squid.md` (phase 1b).

- **Server restructure (moves only, no behaviour change).** 26 files moved with a script that rewrote every relative import
  (115 imports in `src` and `test`, all verified to resolve afterwards): `core/` (env, errors, crypto, paths) and
  `modules/{engine,realtime,rooms,mail,venues,video,storage,feeds}`. `app.ts`, `index.ts`, `db/`, `jobs/`, `sim/` stay.
  Every module has a README. Old → new: `env.ts`→`core/env.ts`; `lib/{errors,crypto,paths}.ts`→`core/`; `engine/*`→`modules/engine/`;
  `realtime/gateway.ts`→`modules/realtime/`; `services/rooms.ts`→`modules/rooms/service.ts`; `services/recap.ts`→`modules/rooms/recap.ts`;
  `integrations/resend.ts` + `lib/pass{card,email,facts}.ts`→`modules/mail/`; `integrations/venues.ts`→`modules/venues/service.ts`;
  `lib/{httpsig,launch}.ts`→`modules/venues/`; `integrations/{livekit,egress}.ts` + `services/broadcast.ts`→`modules/video/`;
  `integrations/storage.ts`→`modules/storage/r2.ts`; `integrations/phoenix.ts`→`modules/feeds/phoenix.ts`.
- **Not moved yet:** the large files are still large (`app.ts`, `actor.ts`, `service.ts` of rooms and venues, `director.ts`,
  `packages/paper/src/engine.ts`): they split next. The web app is already organised by feature under `components/`; it is
  mapped in `docs/MAP.md`, not moved.
- **Tooling.** `pnpm check`, `pnpm boundaries` (`tools/check-boundaries.mjs`: web cannot import server or paper, contract
  imports nothing, paper and stage import the contract only, core imports no module, no module imports the app; prints who
  imports whom), `pnpm env:check` (`src/tools/doctor.ts`), `pnpm probe` (`src/tools/probe.ts` on `modules/admin/probes.ts`, which the
  admin page will reuse), `pnpm loadtest` (`src/tools/loadtest.ts`), `pnpm gen:module` (`tools/gen-module.mjs`). `docs/MAP.md` is the map.
  Ran by the assistant: the restructure script and `pnpm boundaries` (both read the code, neither runs it).
- Not added: CI, pre-commit hooks, `knip`, CODEOWNERS (each needs a dependency or names to install or fill in).

## Production hardening: the admin area (9 Oct 2026)

Nothing here has been run by the assistant. Plan: phase 3.

- **Server** (`modules/admin/`): `POST /v1/admin/login` (one operator, email + scrypt-hashed passcode, a token with its own
  secret and issuer, 12 h; five failures per address or email lock both for 15 min; the passcode is hashed whether or not the
  email matched), and read-only `GET /v1/admin/{overview,providers,metrics,rooms,errors}`, declared in the contract first.
  Off (503) unless `ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH` and `ADMIN_SIGNING_SECRET` are all set (`core/env.ts` refuses a partial set in
  production). `pnpm --filter @earnduel/server admin:hash` makes the hash from standard input. A host's, seat's or viewer's token
  is not an admin token. Providers are probed from the server at most every 20 s (`modules/admin/probes.ts`, shared with `pnpm probe`).
  Vitals (heap, rss, event-loop delay, sockets, rooms) are sampled every 15 s into a 6-hour ring buffer; recent errors (request,
  unhandled rejection, uncaught exception) into another, scrubbed of tokens. `store.recentRooms`/`roomCounts` feed the room views.
- **Web** (`/admin`, `components/admin/`, `lib/admin.ts`): sign in, then Overview, Providers, Rooms, Performance (graphs with the
  heap limit marked), Errors. noindex. The token lives in sessionStorage.
- Tests: `apps/server/test/admin.test.ts` (off by default, login, host token refused, lockout, rooms list, error scrubbing).
- Not done: admin actions (end a room, evict an engine, resend a pass) and their audit log; metrics that survive a restart (they
  would need a table: a migration, which `db:generate` makes); a first-party cookie through a web-side proxy instead of
  sessionStorage; Sentry's own link-out from the page.

## Redux Toolkit and RTK Query replace TanStack Query (9 Oct 2026)

Nothing here has been run. **Run `pnpm install` first** (the web package now depends on `@reduxjs/toolkit` and `react-redux`,
and no longer on `@tanstack/react-query`; the lockfile changes).

- `apps/web/src/store/`: `api.ts` (one RTK Query API, `rest`, over the typed ts-rest client: `fakeBaseQuery` + `queryFn`, so the
  contract stays the only definition of routes and response types; errors are plain `Failure` objects; reads retry twice on a lost
  connection or a 5xx, never on a 4xx, never on 501), `index.ts` (store, typed hooks, focus/reconnect listeners), `hooks.ts`
  (`useHostRooms`: the start screen's several rooms), `provider.tsx` (`StoreProvider`, in `app/providers.tsx`).
- 20 endpoints replace 19 `useQuery`/`useQueries` call sites in 15 files: health, venues, invite, inviteCard, watch,
  watchStream, watchToken, realtimeGrant, hostRoom, hostSeatToken, broadcast, recordings, recap, venueBoard, roomEvents and the
  five admin reads. Reads of one room share a cache entry whatever token asked. `setQueryData` became `upsertQueryData`;
  `invalidateQueries` became `invalidateTags` (host room) or `refetch`. Polling that depended on the data (the broadcast every 2 s
  while starting, the invite every 2.5 s once ready) reads the cached value with `useQueryState` and sets `pollingInterval`.
- `lib/admin.ts` is now `lib/admin-session.ts` (the sessionStorage token only). `lib/api.ts` gained `statusOf` (works on a thrown
  `ApiFailure` and on a cached `Failure`); `messageOf` reads both.
- Left outside Redux on purpose: the live socket's frames (`lib/live.ts`, an external store: prices arrive four times a second) and
  the browser-kept settings (`lib/host.ts`, `lib/guest.ts`, zustand with persistence).
- Also fixed: the host console's `useTrackVideos()` call broke when the stage page's version took arguments; they are optional now.

## Price feeds: Hyperliquid adapter and `pnpm bench:feeds` (9 Oct 2026)

Nothing here has been run. Plan: phase F. The user chooses the primary feed from the benchmark's numbers.

- `packages/paper/src/feed.ts`: `parseHyperliquid` (l2Book → book, trades → trade, subscription answers), `parseHyperliquidMeta`
  (maximum leverage), `hyperliquidCoin` (KPEPE → kPEPE), tested without a network in `test/hyperliquid.test.ts`. Jupiter's perps
  API is not usable (a work in progress, no book): see the plan.
- `apps/server/src/modules/feeds/hyperliquid.ts`: `hyperliquidFeed`: one shared socket for every market and room, l2Book + trades per
  market, ping every 25 s, backoff reconnect, the same rehearsal fallback and stale-after-the-bell rule as the Phoenix feed.
  `ED_PAPER_FEED=hyperliquid` selects it (default stays phoenix). The engine's market list is still SOL/BTC/ETH: more markets in
  Paper (and the broader NectarFi symbol list in the engine) is a separate step.
- `pnpm bench:feeds -- --seconds 30 --symbols nectarfi` measures Phoenix, Hyperliquid (through the adapters) and Pyth (Hermes, as the
  oracle reference): coverage of the symbols, first-message time, updates per second, spread, depth, the longest silence, how far each
  is from the others' median, Pyth's publish lag; `--csv file` for rows. Run it on the production host to get the numbers that matter.
- Unconfirmed: Hyperliquid's exact limits and how builder markets (stocks, gold, oil) are named; the benchmark reports which
  symbols it can and cannot find.

## Production hardening: provider hardening (9 Oct 2026)

Nothing here has been run. Plan: phase 2.

- **`core/retry.ts`** (`isTransient`, `withRetry`, `withTimeout`) and **`core/seal.ts`** (AES-256-GCM, key derived from the server's
  secret with HKDF and a purpose string). Tests: `apps/server/test/hardening.test.ts`.
- **Pass emails.** Resend gets an `Idempotency-Key` (one per request to send, not per retry: a retry after a timeout cannot deliver
  the pass twice). A failure of the network or the service (timeout, 5xx, 429) is marked `retryable`; the job records the failure on
  the pass and throws, so pg-boss retries it (five times, 10 s doubling); a refusal of the message is not retried. A later success replaces the status.
- **Egress.** Starting asks LiveKit up to three times (1 s, 2 s) on a transient failure before the broadcast is marked failed; stopping
  likewise. Every LiveKit server-SDK call (start, stop, list, mute, delete, remove) is bounded (10–15 s), since the SDK takes no abort signal.
- **Streaming keys** are sealed the moment they arrive and opened only when Egress starts; the stored plan and the restart-on-failure
  path hold sealed values; values stored before this are still read. Changing `ROOM_SIGNING_SECRET` makes stored keys unreadable
  (the host enters them again).
- **NectarFi.** Control calls (`register`, `setTrading`, `flatten`, `close`, `seatOut`) ask again on no answer, 5xx or 429
  (400 ms doubling), with the same Idempotency-Key on every attempt and a fresh signature each time. A seat-out the venue still
  does not take is kept in its own document (`venue-outs`, apart from the venue state the event ingest rewrites) and asked again every 5 s
  while the host's board is read, up to 12 times. `seat.out` for a drawdown and for a seat that left both use it.
- **Postgres.** `connect_timeout` 15 s and a 30 s `statement_timeout` (no max_lifetime/idle_timeout: the connection holding the
  one-server lock must live as long as the server).
- **Price feeds** log, and note for the admin page's error list, when a market loses its live book (rehearsal prices) and when it comes back.
- **Railway.** `railway.json` (build, start, health check `/v1/health`, restart on failure, one replica). Verify the schema keys in
  the Railway dashboard; set the deploy overlap and draining seconds as service variables there (not in this file).
- Not done: `ADMIN`-visible venue audit for retried seat-outs; `Retry` for the Phoenix/Jupiter REST calls (best effort by design);
  encrypting other stored secrets (there are none: venue keys live in the environment).

## Cloudflare Stream carries the broadcast to viewers (9 Oct 2026)

Nothing here has been run. Plan: video provider adapter; decided with the user (Cloudflare Stream; LiveKit stays for seat and host video).

- `modules/video/cloudflare-stream.ts`: creates a live input per broadcast (`POST /accounts/{id}/stream/live_inputs`, recording on only
  for low-latency HLS, deleted after 30 days), returns its RTMPS address and the playback address
  (`https://customer-<code>.cloudflarestream.com/<uid>/manifest/video.m3u8[?protocol=llhls]`). Env: `CF_STREAM_API_TOKEN`,
  `CF_STREAM_CUSTOMER_CODE`, `CF_STREAM_ACCOUNT_ID` (default `R2_ACCOUNT_ID`), `CF_STREAM_LOW_LATENCY` (default on).
- `modules/video/broadcast.ts`: when Stream is set up, the egress gets one more RTMP output (the live input's) next to the bucket HLS and
  the MP4. Viewers play Stream's address; `GET /v1/watch/:id/stream` also returns `fallback` (the bucket's HLS). If Stream cannot be
  reached the broadcast still starts with the bucket stream.
- Watch page: low-latency mode for `llhls` addresses, and a move to the fallback after the first address's network error (two quick tries).
- Admin Providers/`pnpm probe` check the token. `docs/DEPLOY.md` has the setup and the cost arithmetic.
- Unverified: Cloudflare's live-input response fields beyond `uid` and `rtmps`, the `?protocol=llhls` option and the customer-subdomain
  playback pattern follow their documentation as read on 9 Oct 2026; the first test show is the check. Live inputs are not deleted
  after a show (Cloudflare keeps the recording for 30 days when it is on).

## Production hardening: error reporting and request logs (9 Oct 2026)

Nothing here has been run. Run `pnpm install` (the web package gains `@sentry/browser`).

- **Request logs** (`apps/server/src/core/log.ts`): the request line is scrubbed (query credentials and token-shaped path segments
  masked, room ids kept), authorization, cookie, host-code, `Arena-Proof` and signature headers are redacted, every request has an id
  (the caller's `x-request-id` when it is a plain token, else new) returned as `x-request-id` and on the log lines. Test in `hardening.test.ts`.
- **Browser errors** (`apps/web/src/instrumentation-client.ts`, `app/error.tsx`, `lib/scrub.ts`): Sentry in the browser when
  `NEXT_PUBLIC_SENTRY_DSN` is set; no tracing, no replay, no personal data, address scrubbed; connection noise ignored. Test: `test/scrub.test.ts`.
- **Uptime:** the two Better Stack monitors to make are in `docs/DEPLOY.md`.
- Decision recorded: hosting stays on Render (Dedicated IPs for NectarFi's allowlist); the Railway migration is dropped
  (`railway.json` is kept but unused).

## NectarFi through a fixed-address forward proxy (9 Oct 2026)

Nothing here has been run. Run `pnpm install` (the server gains `undici`). Why: NectarFi allowlists one dedicated /32; Render's
default ranges are shared and its Dedicated IPs add-on is $100 a month on top of Pro.

- `VENUE_NECTARFI_PROXY_URL` (`core/env.ts`): when set, every NectarFi call (control calls and event pulls, the OAuth token exchange,
  its key set) goes through that HTTP(S) forward proxy (`core/proxy.ts`, undici's `ProxyAgent`); nothing else does. The admin
  Providers page and `pnpm probe` ask NectarFi the same way. `pnpm env:check` lists the variable.
- `docs/DEPLOY.md` "A static address for NectarFi": a $4-6 a month server with its own address running tinyproxy, locked to
  NectarFi's host as the only destination and to Render's ranges at the firewall, with the exact commands and checks.

## NectarFi launch readiness tools (9 Oct 2026)

Nothing here has been run.

- `pnpm keys:gen [--suffix 2026q4]` (`apps/server/src/tools/keys-gen.ts`): makes the three Ed25519 signing keys with their key ids,
  loads them through the server's own loader first, prints the three `ED_*_KEY=` lines on stdout (private) and the key ids and public
  halves for NectarFi on stderr.
- `pnpm env:check` loads the three keys the way the server does (a bad JWK, a wrong prefix or one key in two roles is named before a
  deploy) and shows the forward proxy's address.
- `docs/DEPLOY.md` points at the generator.
- Renamed the environment checker from `doctor` to `env:check`: pnpm has a built-in `pnpm doctor` that ran instead (found when the assistant ran its own tools, 9 Oct).

## Run end to end by the assistant (9 Oct 2026)

Lint, typecheck and all tests pass (server 133, paper 41, contract 39, stage 30, web 11). Also run: `pnpm boundaries`, `pnpm keys:gen`
(private keys discarded), `admin:hash`, `env:check`, `probe`, `bench:feeds`. Found and fixed while doing so:

- `pnpm doctor` is pnpm's own command: the checker is now `pnpm env:check`.
- Hyperliquid stocks and commodities live in builder markets (`xyz:TSLA`, `xyz:GOLD`): the feed now reads the venue's catalogue and
  resolves each symbol (main market first, then builder markets in dex order); metadata is read once, not per market.
- Pyth's public Hermes answers "unauthorized" and names feeds `Crypto.BTC/USD` (no `base`): the benchmark matches on that and reports it.
- A provider status page that has not updated in days (Cloudflare's) is shown as degraded/unreliable, not as an outage.
- The benchmark subscribes in batches (a burst of 94 sockets was measuring rate limits). `docs/LAUNCH.md` is the user's runbook.

## Admin v2 and the rest of the list (9 Oct 2026)

Checked by the assistant with lint, typecheck and the test suites (see the end of this entry).

- **Admin actions and audit.** `POST /v1/admin/rooms/:id/end`, `.../evict`, `.../passes/:pass/resend`, `GET /v1/admin/rooms/:id` (passes, addresses masked)
  and `GET /v1/admin/audit`, contract first. Each action is audited (who, what, whether it worked, why not) in a new `admin_audit` table;
  `hub.evict` stops an engine whoever is connected (sockets reconnect, a fresh engine restores from the snapshot and journal). The Rooms tab
  has the buttons (each asks twice) and a passes drawer; an Audit tab lists them. Handlers moved to `modules/admin/routes.ts`.
- **Cookie session.** `apps/web/src/app/api/admin/[...path]/route.ts`: a same-origin proxy that keeps the admin token in an httpOnly, Secure,
  SameSite=Strict cookie; the page knows only "signed in until <time>" (`lib/admin-session.ts`); only the admin paths are forwarded; POSTs must
  come from the site. The RTK admin endpoints call `/api/admin/*` through `lib/admin-api.ts`.
- **Graphs survive restarts.** Vitals are written to `admin_metrics` (migration `0003_admin_audit_metrics`), seven days, and the last six hours are
  loaded at start.
- **Stale limit.** `ED_PAPER_STALE_MS` (default 15000) sets how long a Paper market may go without a book update before trading pauses; the benchmark
  saw Phoenix go 17 s. Carried to the engine as `ActorDeps.paper`.
- **Cloudflare Stream inputs.** `CF_STREAM_DELETE_INPUT=1` deletes a show's live input when its broadcast stops (off by default: whether Cloudflare
  keeps the recording was not verified).
- **Canvas background** is painted once per drawing context into an OffscreenCanvas and copied (the radial gradient was shaded 30 times a second);
  where there is no OffscreenCanvas (the golden tests) it is painted directly, so the pixels are identical.
- **Venue seat-out bug found by the new test:** a 5xx answer to `seat.out` counted as success, so a refused seat-out was never queued. It now throws
  (`venue_unavailable`) and is queued; other refusals throw `venue_refused`.
- **Splits.** `modules/venues/service.ts` 1375 → 1134 lines (`registry.ts`, `types.ts`); the admin handlers left `app.ts`. `actor.ts`, `director.ts`,
  the rooms service and `packages/paper/src/engine.ts` are still large.
- **Tests added:** admin actions and audit; venue retries (same Idempotency-Key, fresh signature) and the persisted seat-out queue; the Redux store
  (ledger merge and cap, cache upserts, refusals as data, 5xx retried); `apps/web/vitest.config.mts` gained the `@` alias.
- **Docs.** `docs/venues/nectarfi-integration.md` opens with the current decisions (P&L ranking, three keys, the proxy address, paper only, the market cap, their widget).
- Not done: more symbols in Paper (waits on the feed choice), Pyth (needs a key), browser smoke tests (CI is parked).

## Env files tidied

- `apps/server/.env.example` rewritten from `src/core/env.ts`: four groups (local run, production-required, features, tuning), every variable the
  server reads and none it does not. Dropped the unused `VENUE_NECTARFI_SECRET` and a duplicated NectarFi block; added what was missing
  (`DATABASE_URL`, `ROOM_SIGNING_SECRET`, `HOST_ACCESS_CODE`, `CF_STREAM_*`, `ED_PAPER_FEED`, rate limits, `PORT`, `HOST`, `SENTRY_RELEASE`).
- `apps/web/.env.example` lists `NEXT_PUBLIC_API_URL` (the only one needed) and the optional `NEXT_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_RELEASE`.

## Users phase 3: the scoring engine and boards (15 Oct 2026)

- **`modules/scoring`** (new, with README): what finished rooms recorded becomes a skill rating (OpenSkill, Plackett-Luce), season points,
  badges and boards. One `results` row per real person per room (a seat with a linked account, not simulated), read from the room's heats;
  everything else is derived from those rows and can be rebuilt (`recompute`). Pure engine in `fold.ts`, every number in `rules.ts`.
- Rating needs 2 or more real people in a room; the board takes people with 5 rated contests, by mean − 3σ (σ grows by idle week), shown as
  `1000 + 40 × that`, tiers Bronze to Master. Points: mode weight (solo 0.2, ladder 1, match 2, hosted 3, callout 3, final 5) × field factor
  (1 for two people, +0.25 per doubling, max 2) × strength factor (beating a stronger field earns more) × repeat factor (callouts and matches
  only) × place points, plus 5 for taking part. Seasons: six weeks from Monday 5 October 2026 (UTC).
- Badges: first contest, first win, podium, three wins, regular. `user_badges.source` separates engine badges from ones an operator grants.
- Runs as a job (`score-room`) when a room ends; a guest keeping a result or a host claiming a finished room re-scores it; a deleted account
  rebuilds the book (`score-rebuild`). A Postgres advisory lock serialises writes. In order and new: applied to the people in the room;
  otherwise rebuilt. Both paths use `applyRoom`, and a test asserts they give the same book.
- Anti-gaming: same address or same address and browser in one room is flagged (a signal for the operator, no score change); simulated seats
  never score; operators void or restore results (`/v1/admin/results`, `/v1/admin/results/void`, audited) and everything is rebuilt.
- Migration `0005_scoring`: `results`, `ratings`, `seasons`, `season_points`, `user_badges`, `score_events`.
- Routes (contract `scoring.ts`): `GET /v1/leaderboard` (global or season; a private profile ranks under its handle with no name or
  record), `GET /v1/me/standing`. Web: `/leaderboard`, a standing card on `/home`, a Leaderboard item in the account menu.
  `/leaderboard` is not indexed.
- Tool: `pnpm --filter @earnduel/server scoring:backfill` (score every ended room once after the first deploy).
- Not done here, by design: boards for people you follow and by tag (they need follows and tags, phase 2; added there); solo, ladder, match
  and callout modes (their phases write `results` with their own `mode`).
- Tests: `scoring.test.ts` (19): rules, reading a room, the engine, rooms on the database, applied equals rebuilt, late rooms, a late
  "keep this result", flags, voids, a deleted account, the live path, the board and its privacy, standing, the operator's routes.

## Users phase 2: profiles (15 Oct 2026)

- **Public profile** `/u/<handle>` (`GET /v1/users/:handle`): a public one shows name, picture, bio, links, interests, member since, followers and
  following, rating, board place, season points, record, badges and recent results (each linking to the show's watch page); a private one is
  the handle, picture and tier, nothing else (its owner always sees their own in full and is told it is private). Link previews carry the
  card (`generateMetadata`); the page is not indexed.
- **Follows** (`follows`): follow and unfollow (signed in, with a handle, not yourself; 120 an hour); a private profile hides its counts.
  Boards by circle: `GET /v1/leaderboard?scope=following` (you and the people you follow) and `scope=tag&tag=…` (people who chose an interest).
  A circle takes anyone with one rated contest and shows a tier only to people on the global board.
- **Interests** (`user_tags`): up to five from a fixed list (`TAGS` in `packages/contract/src/profiles.ts`), chosen in Settings through
  `PATCH /v1/me/profile` (`tags`).
- **Pictures** (`avatars`): the page crops and shrinks to 512 px; the server checks it is a JPEG, PNG or WebP (sharp, 24 megapixel limit),
  crops square and shrinks to 256 px WebP, and keeps it in the database, served at `/v1/avatars/:id` with an immutable cache (the address
  carries a version). `users.image` points at it; "Use my initials" removes it. 10 uploads an hour per person.
  _Plan said R2; the database keeps it working locally and needs no storage setup (see the status file's decisions)._
- **Share cards**: `GET /v1/users/:handle/card.png?size=wide|story` (1200×630, 1080×1920), drawn with the pass's resvg kit (`mail/passcard.ts` now
  exports it). Only what a stranger sees; a private profile's card is its handle and tier. The shared link carries the sharer's handle as `?ref=`
  (counting referrals is phase 6).
- **Operator badges**: `POST /v1/admin/badges` (verified, verified creator, partner; audited); the engine's rebuild never touches them. Admin
  gets a **People** tab: flagged results with Void / Put back (asks why) and the badge form. The admin proxy forwards `results`, `results/void`, `badges`.
- Account export gains interests, who the person follows, follower count and their standing.
- Migration `0006_profiles`: `avatars`, `user_tags`, `follows`. New dependency: `sharp`.
- Web: `/u/[handle]`, picture and interests in Settings, Following and Interest boards, names on the board link to profiles, "Your profile" in
  the account menu.
- Tests: `profiles.test.ts` (12: public and private, follows, interests, picture checks, cards, circle boards, operator badges, export) and
  `apps/web/test/profile-links.test.ts`; `test/seed.ts` shares the user and room seeding with `scoring.test.ts`.
- Not here: the **Call out** button (phase 4 builds callouts), followers and following lists (counts only), avatars on R2.

## Users phase 4: callouts (15 Oct 2026)

- **`modules/social`** (new, with README): a person calls out one to three others (people they follow, who follow them, or who take
  callouts from anyone: `profiles.callouts` = connections / anyone / off; never a blocker). They accept, decline, or (one to one)
  suggest up to three other times; the challenger picks one; **the last answer makes the room** (the challenger hosts and plays,
  each player has a pass linked to their account). The room going on air makes the callout live and tells the players and their
  followers; it ending writes the winner, no-shows (accepted but never seated) and a result notification with the margin; closing
  it cancels the callout. Rematch after a result. A page `/x/<id>` for anyone with the link, a share card (wide and story), a
  calendar file, share to X, WhatsApp and Telegram.
- Limits: 5 open callouts, 10 an hour, a time 10 minutes to 14 days ahead, trash talk 140 characters with no links, contact details,
  markup or runs (`ED_BLOCKED_WORDS` adds words); block (also unfollows both ways) and report (callout or profile) to the operator,
  who dismisses or cancels the callout in the admin People tab (audited).
- Notifications (`notifications`): in the app (a bell with the unread count, `/notifications`) and, for a person's own events, by
  email if their "activity" setting allows it. Reminders 15 minutes before a set time, expiry of unanswered callouts and of shows
  nobody came to, and a retry of room-making all run in one sweep once a minute.
- Scoring: a callout's room is a `plays` row with mode `callout`, so its results weigh 3 and the repeat factor (same two people
  within a day: 1, 0.5, 0.25, 0.1) runs on real data; badges Callout king (5 wins) and Undefeated (3 wins, no loss).
- Migration `0007_callouts`: `callouts`, `callout_players`, `callout_replies`, `notifications`, `blocks`, `reports`, `plays`;
  `profiles.callouts`. Routes in `packages/contract/src/social.ts`.
- Web: `/x/new`, `/x/[callout]` (link previews carry the card), `/notifications`, a callouts panel on `/home`, a **Call out** button,
  Report and Block on profiles, "Who can call you out" in Settings, the live and upcoming list on the landing page. `/x/new` and
  `/notifications` are behind the front door; none is indexed.
- Tests: `social.test.ts` (18): the trash talk, who may call whom, the answers, counters, three-way, the sweep, cancel, the live
  show and result, no-shows, rematch and the repeat factor, lists, calendar, notifications and email, reports and the operator.

## Users phase 5: play every day (15 Oct 2026) — most of it taken out again, see "Trimmed before launch"

- **`modules/play`** (new, with README). **Solo sessions**: a one-seat paper room, 10 minutes on the live market, started by the
  server (doors and bell at once); `ED_SOLO_PER_DAY` a UTC day (2); a few season points (5, doubled for a profit), no rating
  change, no record; a session in progress is resumed. **Find a match**: `match_queue`; the longest waiter is paired with people
  within a rating window that widens with the wait (100 points, +20 every 10 s); a four-person room goes ahead with two or three
  after 90 s; the server makes the room (the anchor hosts and plays, a pass for each other player linked to their account, weight
  2), tells everyone, and **starts it when everyone is ready** (or after 4 minutes with whoever is, or closes an empty one).
- **Streaks** (`streak_days`, `streakOf`, pure): a day is a UTC day with a room with other people or a solo or ladder session; a
  missed day breaks it unless a freeze covers it (seven in a row earn one, two kept); a broken streak of 3+ days with at most 2
  missed can be won back once ever; from 18:00 UTC a person with a streak of 3+ who has not played today is told it ends tonight
  (in the app and by email, once a day).
- Scoring: `plays` modes `solo` and `match`; a solo session never moves the rating; any day played is written by the engine and
  rebuilt with it.
- Migration `0008_play`: `streak_days`, `streak_mail`, `match_queue`. Routes in `packages/contract/src/play.ts`.
- Web: `/play` (streak, find a match, call someone out, the ladder, solo), a streak strip on `/home`, Play in the account menu.
- Tests: `play.test.ts` (12): the streak as a pure function, solo, the streak through the app, the email, matching (near people,
  the widening window, four-person fallback, auto-start, the 4-minute start or close).

## Users phase 6: social (15 Oct 2026) — taken out again, see "Trimmed before launch"

- **Feed** (`GET /v1/me/feed`): what the people you follow did in three weeks: results with other people, finished callouts (once
  each), badges, new series episodes; public profiles only; nothing from blockers or the blocked. **Kudos** ("well played") on a
  finished result with other people (not your own, not a private profile's); the owner hears about the first five.
- **Clubs, classes and universities** (`/clubs`, `/c/<slug>`): start one (5 at most), join an open one, join an invite-only one with
  its code, the owner makes teachers. **A teacher's view**: each member's tier, season points, contests, streak, last played
  (joining says so). Club boards through `/v1/leaderboard?scope=club` (skill, or the season: the term ladder). **The cup**: clubs
  ranked by the mean of their best five members' season points.
- **Series** (`/series`, `/s/<slug>`): a creator's recurring show with followers and episodes (rooms they host); adding an episode
  tells the followers.
- **Referrals**: a shared link carries `?ref=<handle>`; kept in the browser a week, sent once after the welcome step, accepted once
  in a person's first week; Recruiter at 3, Ambassador at 10 (cosmetic `system` badges the scoring rebuild keeps).
- Migration `0009_community`: `kudos`, `clubs`, `club_members`, `series`, `series_follows`, `series_episodes`, `referrals`;
  `user_badges.source` gains `system`. Routes in `packages/contract/src/community.ts`.
- Web: `/feed` (with kudos), `/clubs`, `/c/[slug]`, `/series`, `/s/[slug]`, kudos on a profile's results, an "Invite friends" card in
  Settings, Feed, Clubs and Series in the account menu.
- Tests: `community.test.ts` (10).

## Users phase 7: the weekly ladder and learning (15 Oct 2026) — mostly taken out again, see "Trimmed before launch"

- **Round stats**: the Paper engine's standings carry return on the starting balance, the deepest fall from the peak, wins and losses
  of closing fills; they travel in the round result and are kept in `results` (`ret_pct`, `dd_pct`, `fills`, `wins`, `losses`,
  `locked`). **The engine now journals the deepest fall with each fill, so a restart keeps it** (a snapshot test caught that it did
  not). Used for: the profile's "how they trade" (average return, winning closes, average fall, locks), the ladder, achievements.
- **Weekly ladder** (`/ladder`): `ED_LADDER_PER_WEEK` ten-minute sessions (5, Monday to Sunday UTC); the first of the week puts the
  person in a league of about thirty of their rating band; leagues rank by the sum of the best three sessions' risk scores (return ÷
  deepest fall, at least 2%, nothing for a lock); a session earns 10 to 20 season points (mode `ladder`, weight 1); a finished week
  is settled once: everyone who played is told their place, the winner is named.
- **Lessons** (`/learn`): six short lessons true of the engine (what ranks you, stops, the drawdown lock, leverage, sizing, fees and
  the activity rule), one question each; the answer key stays on the server; all finished earns **Graduate**.
- **Achievements** (badges from a round): In the green, Steady hands, Comeback.
- Migration `0010_ladder`: `ladder_leagues`, `ladder_members`, `lesson_progress`; new columns on `results`.
- Web: `/ladder`, `/learn`, `/learn/[id]`, the stats block on profiles, a ladder card on `/play`, Weekly ladder and Learn in the menu.
- Not done: "first stop-loss" (the room does not keep stop and bracket data), average risk per trade and favourite markets on the
  profile (not kept), promotion and relegation between leagues, a copy-trading plan (its own plan, needs rule 2 changed).
- Tests: `ladder.test.ts` (8) and an engine test for the new standings.

## Trimmed before launch (15 Oct 2026)

Phases 2 to 7 were built in full (commit `3b88673`), then cut back to what a first release needs. The cut features are described in
`docs/LATER.md` and their code is in that commit.

- **Taken out, to build when there is an audience:** clubs, classes and universities (the teacher's view, the cup); creator series;
  the weekly ladder and its leagues; referrals and their badges; streak freezes, the revive and the "ends tonight" email; the feed
  and kudos.
- **Also taken out:** "Find a match"; three-way callouts, counter-proposals and several proposed times; lessons, the Graduate
  badge and the achievements; interest tags and the boards by interest and by people you follow; the anti-gaming flags; the
  story-size card and the calendar file; email for every notification (only a callout invitation is emailed).
- **Kept:** accounts, handles, public and private profiles, follows, pictures, a share card; the scoring engine (OpenSkill, season
  points, mode weights, badges); the global and season boards; **one-to-one callouts** (now or at one time, accept or decline,
  the room made on accept, reminders, result, rematch, block and report); solo sessions and a plain streak; notifications in the
  app; per-round trade stats on profiles; the engine's journaled max drawdown.
- Tier labels (Bronze to Master) are no longer shown on the pages (`SHOW_TIERS` in `components/leaderboard/tier.tsx`); the engine
  still works them out.
- Migrations: `0005` to `0010` were never run anywhere and are replaced by one, `0005_scoring_profiles_callouts` (16 tables).
  `ED_LADDER_PER_WEEK` is gone.
- Tests: server 210, web 21, paper 42 (the new standings), contract 39.
