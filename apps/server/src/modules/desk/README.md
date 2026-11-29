# desk

The paper desk (seam 2 of the Callout integration): everyone's everyday paper account, the Callout Trade screen's "Paper
account" outside bouts. One Paper engine (`packages/paper`) that runs for good: people join it as they first trade.

## Rules (decided 25 Nov 2026)

The bout engine's rules without the 25% guardrail (`ddLock: Infinity`): $10,000 to start, the rooms' 50× cap (never above
the market's own), each trade's liquidation, stops and takes, market orders filled against the live book after the
latency, no fees. Only the live book: rehearsal prices are dropped, so a market whose live book is gone pauses. His reset
("Reset paper account") puts a person back to $10,000 with no trades and no history.

## Files

- `service.ts`: `createDesk`: restore, the heartbeat, orders, closes, brackets, reset, the account view, watchers.

## Kept

- `desk_ops`: the journal, hash-chained like a room's; entries the saved state holds are pruned after 7 days.
- `desk_state`: the engine's saved state (every 5 minutes and on stop) and the journal head it holds up to.
- `paper_trades`: each trade as it opens and closes (positions and history); a reset deletes the person's rows.

## Routes (`packages/contract/src/paper.ts`)

`GET /v1/paper`, `POST /v1/paper/orders`, `POST /v1/paper/trades/:id/close`, `PATCH /v1/paper/trades/:id`,
`POST /v1/paper/reset` (signed in; orders and closes limited per address), and the socket `/v1/paper/live` (the session
cookie, our web app's origin only) in `realtime/gateway.ts`.

## Starts

With the room engine (`startEngine`), once this server owns the database.

## Tests

`apps/server/test/desk.test.ts`, `packages/paper/test/engine.test.ts` (seats that come and go).

## Not yet

Bouts (seam 5): his reset is refused during a bout in the browser; the server does not know about bouts yet. Copy counts
on calls and the analyst's close come with seam 3.
