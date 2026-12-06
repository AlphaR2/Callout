# Coins: the economy (5 Dec 2026)

The one reference for how coins work. Coins are **game points with no cash value** (the terms say so). We design and
run them like a token, with a fixed supply, pools, fees, burns and a hidden price, so we learn how people use them and
could move to a real token later. That move would be its own decision, with legal advice first. Nothing here is ever
shown to users as a token, a price or a promise.

## 1. Supply and accounts

**10,000,000,000 coins (10B), created once.** No coin is ever created again. Every coin is always in exactly one
account: a person's wallet, a system account, or Burned. The sum of all accounts is always 10B.

| Account      | Starts with | What it is                                                                                                                                |
| ------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Treasury** | 7B (70%)    | Holds most coins. Funds the other pools on a schedule; receives fees. Spending it directly needs a super admin, a reason, and is audited. |
| **Rewards**  | 2B (20%)    | Sign-up coins, daily bonus, later quests. Topped up by the Treasury.                                                                      |
| **Play**     | 1B (10%)    | The house in games: bout results and prizes, prediction seeds. Gets the house's wins and players' losses back. Topped up by the Treasury. |
| **Burned**   | 0           | Removed for good. Only grows.                                                                                                             |

Circulating = everything in people's wallets. The coins already in wallets on the switch-over day are counted as
paid out of Rewards (one opening entry), so the books balance from day one.

## 2. The weekly schedule (emissions)

Every Monday 00:00 UTC the Treasury tops up the pools:

- **Rewards** back up to its weekly need (last 4 weeks' average payout × 1.2), at most **0.2% of the Treasury**.
- **Play** back up to its weekly budget (default 100,000 coins of house loss; a server setting), at most
  **0.1% of the Treasury**.

Because the caps are a share of what is left, top-ups shrink slowly over the years, like a token's release schedule.
If Rewards runs low mid-week, the daily bonus shrinks in proportion until Monday rather than stopping. If Play runs
low, no new prediction markets open until Monday; open ones settle normally.

## 3. Fees

One fee rule everywhere coins change hands in a game: **the fee is split, half to the Treasury, half Burned.** The
Treasury half keeps the system funded; the burned half takes coins out, against inflation.

| Where                      | Fee                                          |
| -------------------------- | -------------------------------------------- |
| Bout stake                 | 2% on entry                                  |
| Back / fade pools on calls | 3% of a winner's profit                      |
| Coin predictions           | 2% of every buy and sell                     |
| Shop                       | the whole price (half Treasury, half Burned) |

## 4. How each game moves coins

**Bouts.** You stake 100–1,000 coins. On entry 2% is the fee. At the end you get the rest of your stake back, moved
by your Edge: `stake − fee + stake × Edge ÷ 100`, never below zero. So a good Edge returns more than you put in, a bad
Edge returns less, and leaving early with no Edge loses it. The difference comes from, or goes to, **Play** (no
coins are created or destroyed by the result). Places pay a **prize from Play** on top. A cancelled bout refunds the
whole stake, fee included.

**Calls.** The analyst's stake works like a bout's (`stake + stake × Edge ÷ start`, the difference from or to Play).
Backers and faders put coins into the call's pool: winners share the losers' coins in proportion to their bets;
3% of each winner's profit is the fee.

**Coin predictions** (yes/no markets on pm-AMM pricing):

- The **house seeds** each market with **200 coins from Play**; that seed is the most the house can lose there.
- You **buy** YES or NO shares at the current price (cents of a coin, 1–99); every buy moves the price. You can
  **sell** back before the close at the current price. Each buy and sell pays the 2% fee.
- At the end, **each winning share pays 100**; losing shares pay nothing. The coins losers paid in are what pay the
  winners. Whatever is left in the market after paying winners (the seed, plus or minus the house's result) goes
  back to **Play**.
- At most 1,000 coins per person per market.

So yes: losers pay winners, the house funds the starting price and takes its own small risk, and the fee feeds the
Treasury and the burn.

**Daily bonus and sign-up:** paid from **Rewards** (amounts as today: 10,000 once; 100 a day rising 25 a streak day to
300; none at or above 20,000 in the wallet).

## 5. The hidden price

Only admins see these.

- **Book value:** a fixed reference for reports, **1,000 coins = $1**, to talk about coins in dollars ("the house gave
  away about $40 this week"). It never changes on its own.
- **Coin index:** starts at **1.00** and moves once a day like a market price would:
  `index × (1 + 0.5 × (burned + fees to Treasury − paid out of Rewards and Play) ÷ circulating)`,
  adjusted by how fast coins move (velocity). More coins going out than coming back means inflation and the index
  falls; more coming back means it rises. A falling index is the signal to lower rewards or add things to spend on
  before users feel their coins are worth less.

## 6. What we record (as an on-chain token would show)

- **Every move** in the ledger with its **from** and **to** account, its kind (source, sink, transfer, fee) and what it
  belongs to (bout, call, market, shop item).
- **A daily snapshot:** supply per account, circulating, burned; holders count, new holders, top 10 and top 100 share,
  how even the spread is; paid out vs fees vs burned, by kind; velocity; dormant coins (not moved in 30 days); what
  people stake, spend and win, by balance size and by account age.
- **Admin › Coins › Token:** the supply split, paid out vs burned, the index, the holders spread, and the pool
  balances with this week's top-ups.

## 7. Build notes

- Ledger rows gain `from` and `to` accounts (system accounts by name: `treasury`, `rewards`, `play`, `burned`; a person
  by user id). A move debits one and credits the other in one transaction; a system account can't go below zero.
- Reconciliation: every wallet equals its ledger (as now), **and** all accounts together equal 10B.
- The opening entry on the switch-over day, then the weekly top-up job, the fee split, the daily snapshot and index.
- The amounts users see today stay the same; only where coins come from and go to changes.
