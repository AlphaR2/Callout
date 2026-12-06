# bouts

Callout's bouts on EarnDuel's own rooms: who is in them, the stakes held at the bell, the placing, points and coins.

| File          | What                                                                            |
| ------------- | ------------------------------------------------------------------------------- |
| `service.ts`  | invites, the bell, how a bout ends (placed, or cancelled), the lists            |
| `backfill.ts` | stakes owed on bouts an operator ended before they were refunded (a tool's job) |

**How a bout ends** (`bouts.end_reason`):

| Reason     | When                                        | Coins and points                                                                                                         |
| ---------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `finished` | it ran to its last bell                     | placed; stake back by Edge, prizes, points                                                                               |
| `admin`    | an operator stopped it (admin › end room)   | cancelled: every stake back whole, no Edge, prize or season points                                                       |
| `halt`     | the same, recorded as a market halt         | as `admin`                                                                                                               |
| `fault`    | the same, recorded as a server fault        | as `admin`                                                                                                               |
| `host`     | its host ended it early, or before the bell | cancelled for everyone else; the host, and anyone who had already left, loses the stake. Before the bell nothing is held |

Nothing detects a halt or a fault by itself: an operator ends the room and says which (`cause` on the end route).

**Linked seats:** a hash of the address is kept for every seat, when the bout is made and when a seat is taken or
readied. Two seats sharing one take no prize.

**Backfill:** `pnpm --filter @earnduel/server refunds:backfill` lists what is owed; `-- --apply` pays it.

Tests: `bouts.test.ts`, `bout-rooms.test.ts`. Rules: `docs/CALLOUT.md`.
