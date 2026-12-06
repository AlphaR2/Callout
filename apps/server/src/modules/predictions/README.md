# predictions

Prediction markets on upcoming duels, on [Panta](https://docs.panta.market) (binary YES/NO markets on Solana, in real USDC).
Everything here is walled off from the paper game: off unless `ED_PREDICTIONS=1`, off in `ED_PREDICT_BLOCKED_REGIONS`, and
labelled "Real USDC · Powered by Panta" wherever it shows.

## What happens

1. A signed-in person who is **not in the duel** (not the host, not a pass holder or seat; `rooms/involved.ts`) opens a
   scheduled, listed duel (a show, a bout of two or more that its host listed, or a callout's) and picks a **template** (`templates.ts`): wins · beats another trader · finishes in
   the top N · ends in profit · wins by more than $N (two-seat shows). The question, rule, sources and times are made from the
   room's own facts. Nothing is typed.
2. They need a **wallet registered to the account** (`wallets.ts`): their own, proven by a free signed message, or one
   Privy made for them (`privy.ts`: we check Privy's token and require its email to be the account's). Signing in is
   untouched; a wallet is never a way in. The web asks for it as a step (a modal) and offers it in Settings.
3. `service.create` asks Panta for a quote and the unsigned create transaction, holds it to our rules, and passes it on
   **unsigned**. The browser checks it again (`apps/web/src/lib/solana`), simulates it, has the wallet sign it, sends it
   through `POST /v1/solana/rpc`, and tells us the signature (`confirm`), which registers the market with Panta.
4. Anyone not in the duel may then **bet** (`order` → quote + unsigned buy, `confirmOrder`). EarnDuel offers a buy while the
   market is in Panta's `primary` phase (a bonding curve; the only phase Panta's API can buy in) and before the duel's start.
   After that it trades on Panta's secondary order book (USDC markets, after graduation): the API reaches it
   (`/secondary/…`), we have not built it yet, so shares are bought here and claimed here.
5. The duel's **public result** (`results.ts`: `GET /v1/results/rooms/:id`, signed JSON, and the page `/r/<room>`) is what the
   market's rule names as its source of truth; it is frozen when first published. Panta's resolver settles from it. The
   minute sweep (`service.sweep`) reads open markets, and tells holders and the maker when one resolves.
6. Winners **claim** from `/predict` (`claim`: an unsigned transaction that takes nothing from the wallet); the maker claims
   **creator fees** the same way.

## Reading only our markets

Panta's catalogue holds every market from every integrator; we never list it. We keep a row for each market made here
(`prediction_markets`) and, from the moment Panta registers it, its Panta id (`pantaId`, the event address). From then on we read
**by id** only:

- `GET /markets/{id}/` for each open market: when a page asks (if the last read is older than 20 s) and once a minute in the
  sweep (the oldest-read 40 first, well inside Panta's 120 reads a minute). It gives the phase (primary → secondary → resolved or
  cancelled), prices, volume, when the first phase ends and the outcome. A market with an outcome is never read again.
- `GET /positions/?wallet=…` for a person's holdings; the rows are matched against our `pantaId`s and the rest ignored.
- `POST /primaryorderverify/` for a buy in progress.

Panta's list route (`GET /markets/?createdBy=me`, the markets made through our key) is the way to reconcile if ever needed; it
is not used to sync. If a person's browser closes after their create transaction was sent but before Panta was told, the
signature we kept lets the sweep register it while Panta's create session lasts (about 5 minutes).

## Times (Panta's three)

`startTime` = the duel's scheduled start (its first bell cannot ring earlier); `endTime` = start + the whole run of show;
`resolutionTime` = end + 1 hour; the signed result is public and final when the room ends, so before that. A show's rule
says that one not ended by then resolves NO. Panta does have cancelled markets; what happens to the money in one is not
documented, so nothing of ours promises it.

**Lead time.** Panta refuses a market whose start is nearer than its on-chain `minimumStartDelay` (typically an hour).
There is no route to read it: we start from `ED_PANTA_START_DELAY_SEC` (3600), take the figure from a refusal that states
one, and keep our own margin on top (`ED_PANTA_START_MARGIN_MIN`, 10) for signing. Panta also lets a _breaking_ market
skip the delay with `eventInProgress`; we do not use it. Within 72 hours of the start it is a _breaking_ market.

**What it costs** comes from each quote (`paymentUsdc`: liquidity plus Panta's fee) and is shown before signing. We hold
no figure of our own.

**Disputes.** After the oracle proposes an outcome there is a one-hour window to dispute it, on Panta.

## Listed bouts

A bout with a set start time and two or more seats can be listed by its host (on creation, or `PATCH` with `listed` alone).
It then has a public page and, when it ends, a signed public result placed as the bout places itself (`bouts/placing.ts`:
stage reached, then rank in the last heat, which is Edge then profit; a player who left is last). A bout stopped before its
last bell publishes `closed` with no winner.

Markets on bouts stay **off** until `ED_PANTA_BOUT_NOSHOW` holds the sentence saying what happens to a market when the
bout does not take place. It goes on chain in the rule, so it is written only after Panta has answered how a market is
cancelled and refunded. While a market on a listed bout is unsettled, its host cannot close, unlist or delete the bout
before the last bell (`market_live`); an operator can, from the admin area, and that is audited.

## Money and safety

- USDC amounts in the API are base units (6 decimals) as text on create; order quotes and fees are dollars as text.
- Panta takes its fee on top of a buy ($2.00 costs $2.04). A buy may take at most total + 2% + 5¢ from the wallet.
- A transaction is built or read by `@earnduel/solana` (hand-written v0 format, checked byte for byte against the official
  library): the wallet pays and is the only signer, only the listed programs, no lookup tables, no nonce, nothing that approves
  or hands over tokens. The browser then simulates it and compares the wallet's accounts before and after.
- Panta is permissionless: someone in a duel can still bet on panta.market with another wallet. We refuse involved people in
  our own screens and can only flag what we see.

## Settings

`ED_PREDICTIONS`, `PANTA_API_KEY` (a `pk_live_…` key; secret, env only), `PANTA_BASE_URL`, `SOLANA_RPC_URL` (+ `_FALLBACK`),
`ED_PANTA_START_DELAY_SEC`, `ED_PANTA_START_MARGIN_MIN`, `ED_PANTA_BOUT_NOSHOW`,
`ED_PREDICT_BLOCKED_REGIONS`, `ED_COUNTRY_HEADER` (the edge's country header; default `cf-ipcountry`), `ED_RESULT_KEY`
(signs results; `pnpm --filter @earnduel/server keys:gen`; public half at `/v1/results/jwks.json`).

## Trying it locally (real money, small amounts)

Panta's docs (read 5 December 2026) give `pk_test_` and `pk_live_` keys the same public API and describe no simulated
chain, so treat a local run as spending real USDC unless Panta confirms a sandbox for test keys. Use a `pk_test_` key for
anything that stops at the quote.

1. In `apps/server/.env`: `ED_PREDICTIONS=1`, `PANTA_API_KEY=pk_live_…`, optionally `SOLANA_RPC_URL=` (a provider key is faster
   than the public endpoint).
2. A Solana wallet extension (Phantom, Backpack, Solflare) on **mainnet** with a few dollars of USDC and about 0.05 SOL
   (a market's accounts cost about 0.02 SOL of rent, plus fees).
3. Four accounts: two people in a duel (a scheduled callout between them is quickest: `when: at`, more than 70 minutes ahead),
   a maker, and a bettor. A signed-in person who is in the duel cannot make or bet on its markets.
4. Make a market (tens of dollars; the exact cost is in the quote, shown before you sign), bet $1–$2 from the
   other account, then check `/predict`.
5. Panta fetches the market's cover image, so it is uploaded to Panta's image host by the server: that works from localhost.
   Panta's resolver reads the result address in the rule, which is not public from localhost, so a local market will not settle.
   Price a create without paying with the Metis helper `devnet/panta-create.sh` (it stops at the quote).

## Tests

`predictions.test.ts` (wallet proofs, templates, create, bet, claim, refusals, off, region, RPC proxy, against `fake-panta.ts`),
`bout-markets.test.ts` (listed bouts, their results, the host's lock, the learned delay),
`panta-client.test.ts` (retries, headers, date formats), `results.test.ts`, `upcoming.test.ts`; `packages/solana/test`;
`apps/web/test/solana-check.test.ts`.
