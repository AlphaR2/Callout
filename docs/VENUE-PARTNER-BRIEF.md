# EarnDuel × your venue: integration brief

*Draft for review before it is sent. Commercial terms are deliberately not in here.*

## What EarnDuel is

EarnDuel runs live trading contests as a broadcast show. A room of traders (2 to 16) trade for a fixed time in rounds;
the lowest are cut each round; the last trader standing wins. A host runs the show from a console; viewers watch a
stream. In a **Venues** show, each trader trades **inside your app**, in an iframe, and we put the broadcast around it.

You keep your trading app, your accounts, your execution and your logo. We keep the clock, the standings, the rules and
every broadcast graphic. Only **fills you sign** count toward the result; what is on screen is never the score.

## What we ask you to provide

### 1 · A widget we can embed

- An **https URL** that renders your trading UI for one account, sized to a frame (we design for 1440×810, minimum
  360×480), responsive.
- Modes via a query parameter: `player` (the trader, live), `spectator` (read-only, **at least 60 seconds delayed**,
  enforced by you), `showcase` (no account; a venue-wide demo view for our breaks) and `link` (account creation).
- **Framing allowed**: your page must send `Content-Security-Policy: frame-ancestors` with our origins (we send them) and
  no `X-Frame-Options: DENY`.
- **It must work without third-party cookies** (Safari blocks them). We start the frame signed in with a short-lived token
  in the URL fragment (below); keep the session in memory.
- A **frozen version** 24 hours before each show; breaking changes are a new major version.
- It speaks our small message protocol (VCP) over a MessagePort: we send the clock, the trading state and the standings;
  it tells us coarsely what the trader is doing (no sizes, sides or prices). We give you a reference widget and a test
  harness.

### 2 · A server API (JSON over HTTPS)

**You call us** (`POST /v1/venues/<you>/events`), each event signed (Ed25519 preferred; HMAC-SHA256 accepted), with a
unique id, a per-account sequence number and a timestamp:

`account.linked` · `account.funded` · `order.placed` · `order.rejected` · `order.filled` · `position.closed` ·
`balance.snapshot` · `widget.fault`

A fill carries: your fill id, our client order id, instrument, side, quantity, price, fee, your trade id (something we can
check against your public records), and the time. Send a `balance.snapshot` (equity, balance, unrealised P&L, open
positions) at every bell and periodically while trading is open.

**We call you** (signed with our key, which you verify against our public JWKS):

| Call | Purpose |
|---|---|
| `PUT /contests/{id}` | Register a contest: schedule, rules, markets, start balance |
| `POST /contests/{id}/accounts` | Create or link a **sub-account** for a trader |
| `PUT /contests/{id}/accounts/{acct}/trading` | `open`, `locked`, `halted`, `close_only`, `closed` with an effective time. **You enforce it on your server by timestamp**: a fill after the bell does not count. |
| `POST /contests/{id}/announce` | The bell, round starts, tap-outs, cuts |
| `POST /contests/{id}/close` | End of show: flatten, lock, send the final snapshot |
| `DELETE /contests/{id}/accounts/{acct}` | Unlink a trader |

And one for gaps: `GET /accounts/{id}/events?from=&to=` so we can pull any events we missed (keep them for the contest's
life plus 7 days). Every call is idempotent.

### 3 · A sandbox

A base URL, test keys, test accounts and a funded test sub-account, so we can run our conformance suite and rehearse
with real signed traffic before any real show.

## How a trader connects

We would like to start the widget already signed in, so there is no separate login:

1. Our server issues a **launch token** (a signed JWT: your id as audience, an opaque EarnDuel id as subject, the contest,
   the seat, the mode, a unique id, valid for 2 minutes).
2. We load `https://<your widget>?mode=player#launch=<token>`.
3. Your server verifies the token against our JWKS, makes sure its id is unused, and creates or resumes a **contest
   sub-account** for that person (running your own sign-up and verification inside the frame if they are new).
4. You send `account.linked` then `account.funded`.

If you cannot support this, we can link by **wallet signature** or by **OAuth with PKCE**; tell us what you have.

## Data we need from you before we can integrate

| Item | Notes |
|---|---|
| Legal name, brand name, logo (SVG), brand colours | Your logo and colours appear; nothing else of yours is drawn in our graphics |
| Widget URL(s) and allowed origins; current version | |
| List of markets, with **your symbol → a standard symbol**, tick size, lot size, fee model | We only score markets we have agreed |
| Public key (Ed25519) or shared secret (HMAC) and a key id; your rotation process | |
| Sandbox access (see above) | |
| Supported **account linking** method(s) and KYC requirements for a new user | |
| Whether sub-accounts can be **credit/demo** accounts (no real funds), or real funds | We would like to begin with contest credit |
| Jurisdictions you will not serve | We block those traders before they reach you |
| Rate limits, uptime target, maintenance windows, status page | |
| Technical and **on-call** contacts for show nights | |
| Broadcast and clip rights for your widget's spectator view | Legal will send the paper |

## Questions for you

1. Which account-linking method do you support today: launch-token SSO, OAuth, wallet signature, or something else?
2. Can you create **contest sub-accounts** funded with credit (no real funds) via API? How long does it take, and is there a limit per day?
3. Can you sign events with **Ed25519**? If not, HMAC-SHA256 is fine.
4. Do you have a **sandbox** with the same API as production?
5. Can a **spectator** session be served with a configurable delay (60 seconds or more) from your side?
6. Can the widget run with **no third-party cookies**, from a token in the URL fragment?
7. Will you allow framing by our origins (`frame-ancestors`)?
8. Do you publish a **spectator stream** (video) of your trading UI, in addition to the iframe?
9. What markets would you offer, and how do your symbols map to standard ones?
10. Can you enforce a **trading window** per account (open/locked/halted/closed) on your server by timestamp?
11. Can you provide **balance snapshots** at our bells, and an events **pull** endpoint for gaps?
12. What is your lead time to build the widget modes and the signed event feed, and who is our technical contact?

## What happens next

You get our reference widget, our JSON schemas and a conformance suite. You apply with a manifest; you run in the sandbox;
you pass conformance; we rehearse a show with you; then you are certified for a show. Nothing is live with real traders
until all of those are done.
