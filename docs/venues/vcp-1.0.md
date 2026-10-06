# VCP 1.0 · EarnDuel venue protocol

**Version:** 1.0 · 7 Oct 2026 · for NectarFi and any venue whose trading screen runs inside an EarnDuel show.
**Companion file:** [`events.schema.json`](events.schema.json) (JSON Schema 2020-12), the authoritative shape of every event.
**Reference implementation:** `venues/reference/`, our test venue. It follows this document; where it differs, see *Status* at the end.

A venue connects to EarnDuel in four ways:

| # | Connection | Direction | Where |
|---|---|---|---|
| 1 | Linking | player ↔ venue | a popup on the venue's site (OAuth 2.0 code + PKCE) |
| 2 | The widget | EarnDuel page ↔ venue iframe | browser messages (this document, *Widget messages*) |
| 3 | Events | venue server → EarnDuel server | `POST /v1/venues/<venue>/events` |
| 4 | Contest control | EarnDuel server → venue server | `<api base>/api/earnduel/v1/…` |

Connections 3 and 4 are signed (see *Signing*). Only events from connection 3 ever reach the scoreboard. Nothing the widget says counts toward a score.

---

## 1 · Linking (once per player)

- **How the player links:**
  1. The player clicks **Connect NectarFi** on EarnDuel.
  2. A top-level popup opens on the venue's own domain (OAuth 2.0 authorization code with PKCE). The player never types credentials into an EarnDuel page or the iframe.
  3. EarnDuel exchanges the code server to server. Client authentication is **`private_key_jwt` with Ed25519**, signed with a key from EarnDuel's JWKS.
- **What comes back from the token exchange:**
  - a stable, anonymous player id (`player`);
  - the public handle;
  - the region, and eligibility.
  Nothing about balances or funds is returned.
- **A link has no contest, so it is not an event.** The player's id reappears in the contest stream as `data.player` on `account.funded` (see §3).

## 2 · Contest accounts and the launch token

- **One contest account per seat per contest.** EarnDuel asks for it with `account.assign` (see §4). The venue creates it, funds it with paper credit to the start balance, and sends `account.funded`.
- **The contest account id** is the `account` field on every event, and the `sub` claim of the launch token.
- **The launch token** is a JWT signed by EarnDuel. It is how the widget starts a session; there is no cookie and no password.

```
header  { "alg": "EdDSA", "typ": "JWT", "kid": "<a key id in EarnDuel's JWKS>" }
claims  {
  "iss": "earnduel",                 // the plain string, not a URL
  "aud": "nectarfi",                 // the venue id
  "sub": "<contest account id>",     // the per-seat contest account, NOT the player's venue user id
  "contest": "rm_…",                 // EarnDuel's contest id
  "seat": "C-02",
  "mode": "player",                  // "player" or "spectator" (there is no "role" claim)
  "iat": 1791300000,
  "exp": 1791300120,                 // 120 seconds after iat
  "jti": "<random>"                  // single use
}
```

**What the venue checks before opening a session:**
- the signature, against `https://earnduel.superteam.ng/v1/launch/jwks.json`;
- `aud` is the venue's own id;
- `exp` is in the future;
- the `jti` has never been seen;
- `sub` belongs to `contest` and `seat`.

**The session it opens:**
- held in memory, limited to that one contest account, paper only, with no route to deposits, withdrawals or the player's main account;
- 30 minutes idle and 8 hours at most;
- one active session per seat, so a new launch ends the previous one.

**Fresh tokens:** EarnDuel sends a new token on every iframe load, every parent page reload, every `hello` exchange and every `launch.refresh` request. A token is never reused.

**Spectator tokens** (`mode: "spectator"`) open a read-only session showing data 60 seconds behind.

## 3 · Events (venue server → EarnDuel server)

`POST https://earnduel.superteam.ng/v1/venues/<venue id>/events` (no sign-in required; the signature is checked instead). The body is one event, or a batch `{ "events": [ … ] }` of up to 500.

**The envelope**, the same for every event:

```json
{
  "id": "evt_9f2c…",
  "type": "order.filled",
  "account": "<contest account id>",
  "contest": "rm_…",
  "seat": "C-02",
  "handle": "Ada Obi",
  "seq": 17,
  "ts": 1791300123456,
  "data": { … }
}
```

| Field | Rule |
|---|---|
| `id` | Unique per event. A retry with the same `id` and `seq` changes nothing. |
| `account`, `contest`, `seat` | Required. An event without `contest` is dropped. |
| `seq` | Per account: 1, 2, 3 … with no gaps, across every event type. If EarnDuel sees a gap, it pulls the missing events (§4, *Pull*) before applying anything after them. |
| `ts` | Milliseconds, from the venue's server clock. A fill outside a trading window never reaches the scoreboard. |
| `data` | Type-specific; listed below. The full rules are in `events.schema.json`. |

**Amounts are numbers in USD**, not strings.

| Type | When | `data` |
|---|---|---|
| `account.funded` | After `account.assign`. The first event of every contest account. | `start`, `currency` (`"USD"`), `kind`, `player` (the anonymous id from linking) |
| `order.placed` | An order is accepted | `order`, `market`, `side` (`buy`/`sell`), `type` (`market`/`limit`), `qty`, `price`, `lev` |
| `order.rejected` | An order is refused | `reason`, `market`, `side`, `qty` |
| `order.filled` | Every fill | `fill`, `order`, `market`, `side`, `qty`, `price`, `fee`, `effect` (`open`/`add`/`reduce`/`close`/`flip`), `realized` (this fill's realised profit before its fee), `balance` (cash after) |
| `position.closed` | A position reaches zero, whoever closed it | `market`, `side` (`long`/`short`), `qty`, `entry`, `exit`, `realized`, `at`, `trigger` (`player`/`take_profit`/`stop`/`flatten`/`seat_out`/`liquidation`) |
| `balance.snapshot` | At least every 2 seconds while trading is open, and at every bell | `start`, `equity`, `balance`, `unrealized`, `margin`, `realized` (contest total, before fees), `fees` (contest total) |
| `position.snapshot` | At least every 2 seconds while trading is open, and at every bell | `positions[]`: `market`, `side`, `qty`, `entry`, `mark`, `upnl`, `lev`, `margin`, `tp`, `sl` (8 at most) |

There is no `account.linked` event (see §1). The widget's intents and faults are browser messages (§5), not events.

**Scoring:**
- **The rank is realised profit:** `realized − fees` from the latest `balance.snapshot`. Every seat starts with the same balance, so this gives the same order as realised return.
- **Open trades never rank.** `unrealized`, `equity` and `position.snapshot` are shown on screen as "open P&L", but they don't change the order.
- **Cross-check:** EarnDuel adds up `realized` from every `order.filled`. If that sum and the snapshot's `realized` differ by more than $0.50, the seat's score is held at its last agreed value until they agree again.
- **The 15% drawdown cap** is measured on equity including unrealised P&L, from the account's peak. When a seat hits it, EarnDuel sends `seat.out`.

**Delivery:** any answer other than 2xx is retried with backoff for 24 hours. The venue keeps the log available for pull for 30 days.

## 4 · Contest control (EarnDuel server → venue server)

All calls go to `<api base>/api/earnduel/v1` and are signed (see *Signing*). Each carries an `Idempotency-Key` header (a command id), so a retry is safe.

| Call | Method and path | Body | The venue |
|---|---|---|---|
| `contest.created` | `PUT /contests/{contest}` | `name`, `startBalance`, `markets[]`, `roundMin` | records the contest |
| `account.assign` | `POST /contests/{contest}/accounts` | `seat`, `handle`, `player` | creates and funds the contest account, answers `{ account, startBalance }`, then sends `account.funded` |
| `trading.open` / `trading.close` | `PUT /contests/{contest}/trading` | `state` (`open`/`locked`/`close_only`/`closed`), `effectiveAt` (ms), `reason` | enforces it on its server by timestamp; `closed` is final |
| `contest.flatten` | `POST /contests/{contest}/flatten` | `{}` for every seat, or `{ seat }` | closes positions at the live book; sends `position.closed` and final snapshots |
| `seat.out` | `POST /contests/{contest}/seats/{seat}/out` | `reason` (`drawdown`/`left`/`cut`) | flattens the seat, then refuses any further order from it |
| `contest.ended` | `POST /contests/{contest}/close` | `{}` | flattens everyone, sends final snapshots, closes the contest accounts |
| `announce` | `POST /contests/{contest}/announce` | `text`, `kind` | shows the line in the widget (optional) |
| *Pull* | `GET /accounts/{account}/events?after={seq}` | — | answers `{ events: [ … ] }` in `seq` order, at most 500 |

## 5 · Widget messages (the EarnDuel page ↔ the venue iframe)

**Transport:** `window.postMessage`. Every message carries `"vcp": "1.0"`, and each side accepts messages only from the other's origin: EarnDuel from the venue's widget origin, the widget from the EarnDuel origin given in its frame URL. The iframe is sandboxed with `allow-scripts allow-same-origin allow-forms allow-popups`.

**EarnDuel → widget:**

| Message | When |
|---|---|
| `{ type: "hello" }` | When the frame loads. The widget answers `ready` within **2.5 seconds**, or EarnDuel shows its own fallback. |
| `{ type: "config", token, contest, seat, mode }` | Right after `ready`, with a fresh launch token. The token is never put in the URL. |
| `{ type: "launch", token }` | Whenever a fresh token is needed later, for example after `launch.refresh` |
| `{ type: "clock", name, leftMs, playing, kind }` | Every second during the show. `kind` is `"round"` or `"break"`. The widget shows this clock and never runs one of its own. |
| `{ type: "announce", text }` | Optional, at most 100 characters |

**Widget → EarnDuel:**

| Message | When |
|---|---|
| `{ type: "ready", version, modes: ["player", "spectator"] }` | The answer to `hello` |
| `{ type: "launch.refresh" }` | The session is about to expire and the widget cannot renew it silently |
| `{ type: "intent", intent: "market" \| "ticket" \| "tab" }` | Coarse activity only: never a size, side or price |
| `{ type: "fault", note }` | The widget lost its data stream or hit an error. It keeps trying to reconnect. |
| `{ type: "session.replaced" }` | Another launch for this seat ended this session. EarnDuel then shows "opened in another window". |

**Rules for the widget:**
- One clock (ours).
- No ads, referral prompts or deposit buttons while trading is open.
- Keep controls out of the overlay zones EarnDuel sends.
- Designed for 1440 × 810, and works down to 360 × 480.

## 6 · Reloads and refreshes

| Who reloads | What happens |
|---|---|
| The player's page | A new `hello`, then a new `config` with a fresh token. The old session ends. Positions are untouched at the venue. |
| The iframe alone | The same: a fresh token every time the frame loads. |
| The host's console | EarnDuel restores the show and its clock (R420). Until it has, it sends **no** trading-state change, flatten or `seat.out`. The venue keeps trading open as last told. |
| The venue's widget | It reconnects its data stream and reports `fault` while it can't. Account state lives at the venue, so nothing is lost. |
| The venue's server | Unacknowledged events are retried for 24 hours; EarnDuel pulls any gap. |

## 7 · Signing (connections 3 and 4)

- **The format:** HTTP Message Signatures (RFC 9421) with **Ed25519**, keys published as a JWKS on each side.
- **Covered components:** `@method`, `@target-uri`, `content-digest` (RFC 9530, SHA-256), and the signature parameters `created`, `nonce` and `keyid`.

```
Content-Digest: sha-256=:<base64>:
Signature-Input: ed=("@method" "@target-uri" "content-digest");created=1791300123;nonce="<random>";keyid="<kid>";alg="ed25519"
Signature: ed=:<base64 signature>:
```

**The receiver checks:**
- the key, fetched from the sender's JWKS by `keyid`;
- `created` within ±5 minutes;
- a `nonce` it has never seen in that window;
- the digest against the raw body.

**The two JWKS:**
- EarnDuel's is `https://earnduel.superteam.ng/v1/launch/jwks.json`. One JWKS holds the launch-token keys and the server-signing keys, each with its own `kid`.
- The venue's is given in its manifest.

**Rotation:** every 90 days. A new key is published at least 7 days before it's used, and the old key stays published for 7 days after it's retired.

## Status (what the reference venue and EarnDuel do today)

| Part | Status |
|---|---|
| Events, envelope, `seq`, pull, windows, folding, the realised cross-check | Built. Tested against this schema. |
| Launch token claims (as above, 120 s, `jti`) | Built |
| `config` message, a fresh token on every frame load and `hello`, `session.replaced` | **To build.** Today the first token is in the frame URL (`#launch=`). |
| Realised-profit ranking on the venue leaderboard | **To build.** Today it ranks by equity. |
| `account.assign` with `player`; the `seat.out` call | **To build.** Today `flatten` takes `{ seat }`. |
| RFC 9421 Ed25519 signing both ways; multi-key JWKS with rotation | **To build.** Today: HMAC-SHA256 with `X-ED-Timestamp` and `X-ED-Signature`, one key. |
| `Idempotency-Key` on control calls | **To build** |
