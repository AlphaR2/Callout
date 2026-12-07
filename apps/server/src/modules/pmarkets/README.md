# pmarkets: coin predictions

Yes-or-no questions priced by a pm-AMM pool the house seeds (`docs/COINS.md` section 4). Contract:
`packages/contract/src/pmarkets.ts`. Coins are game points with no cash value.

## Questions

- **On a round** (a bout, or a listed Paper show, with at least one person playing, a solo round included (it gets "finish green" and a price level, no "beats"); never a quick duel or a partner venue):
  at the bell, "will @a finish round n green?" and either a price level at the bell or "will @a beat @b?". Trading stops a
  third into the round (at least 60 s), settles at the bell from the round's result; a price one on the price at the bell.
  A stopped clock stops trading and moves both times. A show stopped before its end calls its open questions off.
- **On a market**: every 3 hours, "will SOL be above $N at HH:00 UTC?" on one of the first five markets, six hours or so
  ahead, the level from Zuby's forecast and the opening odds from the usual one-minute move. Trading stops a third of its
  life before the end; settled from the price then (our candle if late); no price for 10 minutes: called off.

## Rules

- A share costs 1 to 99 cents of a coin; a winning one pays a coin. Buys and sales both pay 2%.
- At most `ED_PM_PERSON_CAP` (1,000) coins bought a person a question; one side at a time.
- The host and the players of a show cannot trade its questions, price ones excepted.
- Two accounts at one address cannot hold opposite sides.
- Called off: each gets back what they put in less what sales gave them (fees included). Someone who sold at a gain keeps
  it; if that leaves more owed than the market holds, with the whole seed spent, the rest is shared in proportion.
- House: seed 200 (round) or 500 (market). It can lose the seed and no more. The week's net loss plus the seeds at risk
  stay within `ED_PM_WEEKLY_BUDGET` (100,000), reset Monday 00:00 UTC.

## Money

`curve.ts` is the pool (complete sets: coins held = YES shares = NO shares). `service.ts` takes each order in one
transaction with the market's row locked, inside the person's coin turn. Every coin move, the house's included, goes
through `../predictions/house.ts`: today only people's moves are ledger rows (kind `pool`, ref `pm:…`); the house's side is
on the market (`seed`, `pot`, `fees`, `returned`) and is where the Treasury, Play and Burned accounts plug in.

## USDC questions (real money, on Solana)

`usdc.ts` (contract `packages/contract/src/pmchain.ts`), on the pm-AMM program `GV1F…N16y`
(github.com/sparkfun-labs/pm-amm, MIT; SDK `@pm-amm/sdk` 0.2.0, its IDL checked against that source). Off unless
`ED_PM_CHAIN` is set.

- **Which:** an analyst on their own open call ("will it reach its take before its stop?"); the server beside each of its
  market price questions; a super admin on any open call, with a reason (audited). One per call, each with its coin twin,
  within a daily count per analyst and in all. No coin budget left: neither is made.
- **Money:** the server's hot wallet makes the market and seeds it, resolves it after its end and takes its liquidity
  back (`chain.ts`). People buy, sell and claim from their own linked wallet: the server builds the unsigned transaction,
  checks it (`@earnduel/solana`), and sends it only if what comes back signed is what it built. Caps: USDC a bet, and in
  a market. The analyst cannot trade a question about their own call.
- **Answers:** a call is Yes only if our minute record shows the take touched before the stop, whether or not the analyst
  closed early; both in one minute, a hole in the record first, or neither by the end: No. A price question settles as
  its coin twin does (called off: No; the program has no void). Once the answer is known, nothing more is built.

**Limits of the program, which our server cannot change:** it is not audited; one key can upgrade it; anyone can call it
directly, past our caps and the analyst rule (the house still loses no more than its seed); there is no void and no
dispute. A market's end on chain is our closing time, so the program itself stops all trading there; a call that hits
its take or stop before the close can still be traded on chain until then.

**Proving it live:** `pnpm --filter @earnduel/server pm:run` (`src/tools/pm-devnet.ts`) makes, buys, sells, resolves,
claims and recovers a real market on devnet (`--local`: on a local validator that cloned the program).

## Tests

`apps/server/test/pmarkets.test.ts`, `apps/server/test/usdc.test.ts` (an in-memory chain).
