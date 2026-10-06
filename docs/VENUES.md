# Venues in production: how EarnDuel and a venue talk

Status: **design for review** (6 Oct 2026, teammate line). Nothing here is built yet. Decisions are numbered D40+ and need
your answer before the code that depends on them; each has a recommendation. Rules cited as R1xx are the existing Venue
Canvas rules in `work/v5/rb_v2.html`; this document extends them, it does not replace them.

Companion: `docs/VENUE-PARTNER-BRIEF.md` is the shareable version for a venue (NectarFi first): what we need from them.

---

## 1 · What we have, and what production needs

Today a "venue" is a manifest in `work/v5/ed-canvas.js` (Jupiter, Meteora, Hyperliquid, NectarFi, Roots, Phoenix). The
protocol design is already good: a manifest, a widget protocol (**VCP**, host ↔ widget over a MessageChannel), and a signed,
sequenced, idempotent **Venue API** (R107, R108). What is simulated, and must stop being, before a real venue plugs in:

| # | Today (simulated) | Production needs |
|---|---|---|
| 1 | The venue's "server" is `SIM` inside the browser; fills are signed and verified **in the same page** (`ingest()`, `hmac()` in the host's browser). | The Venue API terminates on **our server**. A browser never verifies, and never holds, a venue's key. |
| 2 | The widget is EarnDuel's own `srcdoc` page (`VCW`), branded by the manifest. | The widget is the **partner's URL** in a real cross-origin iframe. |
| 3 | The seat plays inside the **host's console** (`ME`); orders go widget → host → "venue". | A guest plays on **their own device**. The widget runs in the guest's page and talks to the venue's servers directly; EarnDuel only receives signed fills. |
| 4 | "Link account" is a button; the seat check says "LINKED". | A real link: the guest proves control of a venue account and a **sub-account** is created for this contest (R109, R142). |
| 5 | The broadcast rasterizes the widget (it is same-origin `srcdoc`). | A cross-origin iframe **cannot be drawn into a canvas**. The program needs another way to show the venue (section 6). |
| 6 | One shared secret per venue, generated in the browser. | Keys per venue, stored server-side, rotated, with a replay window. |
| 7 | Orders place through EarnDuel (`order()` in `ed-canvas.js`). | The venue executes. EarnDuel **never places an order**; it tells the venue when trading is open and scores what the venue signs. |

The principle that does not change: **the display is never the score** (R107). Only a signed event, verified on our
server, reaches the board.

---

## 2 · The three channels

```
 Guest's device                         EarnDuel server (/v1)                     Venue's servers
┌──────────────────────┐   launch token  ┌───────────────────────┐  Venue API    ┌──────────────────┐
│ guest page           │◀───────────────▶│ rooms · venues ·      │◀─────────────▶│ accounts · orders│
│  ┌────────────────┐  │  (2) identity   │ ledger · clock        │ (1) control + │ · fills · prices │
│  │ venue iframe   │──┼─────────────────┼───────────────────────┼─ truth plane ─┤                  │
│  │ (player mode)  │  │                 └───────────────────────┘ signed events │                  │
│  └───────▲────────┘  │                                                         │                  │
│   VCP    │(3) UI     │             orders and positions: widget ──────────────▶│ (the venue's own │
│  MessageChannel      │             directly to the venue, never through us     │  protocol)       │
└──────────────────────┘                                                         └──────────────────┘
```

1. **Venue API** (server ↔ server): the truth plane. Inbound signed events (accounts, fills, balances); outbound
   control calls (register a contest, create a sub-account, set trading state, announce a bell).
2. **Link and launch** (identity plane): how a guest's EarnDuel identity becomes a venue account, and how the iframe
   starts already signed in.
3. **VCP** (browser ↔ iframe): the UI plane: clock, trading state, standings, zones for our overlays; coarse intents back
   (R112). Nothing here is scored.

Who trusts whom: the venue trusts our **launch token** (signed by us). We trust the venue's **events** (signed by them).
Neither trusts the browser.

---

## 3 · The data we need from a venue

Grouped by when it is needed. **Required** blocks certification (R100); **optional** improves the show.

### 3.1 · Manifest (once, at onboarding)

| Field | Why | Req |
|---|---|---|
| `id`, `name`, `legalName`, logo (SVG), brand colour/ink | Named on stage tag, program, lineup (R124); logo only, nothing else of theirs is drawn (R125) | ✔ |
| `kind` (`aggregator` `amm` `perp-l1` `perp-dex` `app` `wallet`), `chains` | Words used on screen (Buy/Sell vs Long/Short, R123) | ✔ |
| `widget.url`, `widget.origins`, `widget.vcp` version, `widget.version`, `modes` (`player` `spectator` `showcase`; **new:** `link`) | What we load, where from, what it can render | ✔ |
| `widget.designSize`, `minSize` | The frame EarnDuel sizes the iframe to | ✔ |
| `markets[]` with **venue symbol → EarnDuel symbol**, tick, lot, point value, fee model | Fills must map to instruments the board scores (R110) | ✔ |
| `accounts.linking` (`wallet` `oauth` `launch-token`), `subaccounts`, `funding`, `kyc` | Which link flow (section 5) | ✔ |
| `api.base`, `api.webhook`, `api.signing` (alg, key id / public key URL), `seqPerAccount` | Where we call, how we verify | ✔ |
| `broadcast.licence`, `delaySec` ≥ 60, `dataRights` | The right to put their UI on air; spectators are 60 s late (R61, R117) | ✔ |
| `jurisdictions.deny`, `contacts` (tech, ops, **on-call during a show**) | Block seats we may not seat; who we ring | ✔ |
| `sandbox`: base URL, test keys, a funded test account | Conformance and rehearsal | ✔ |
| `commercial` (tier, rev share, referral code, skin) | Money terms; legal owns these (needs counsel) | — |

### 3.2 · Per contest (at Go live)

We send, they must accept: contest id, schedule (pre-show, rounds, breaks, bells), field (seat ids, handles), start
balance, allowed markets, house rules they enforce (max open positions, risk range, drawdown cap, flat at the close).
They return: acknowledgement and any market they will refuse.

### 3.3 · Per seat (the account)

| Data | Direction | Notes |
|---|---|---|
| Venue account id, sub-account id | venue → us | We store; only a **handle** ever leaves the venue to the room (R111). Wallets are hashed on our side. |
| Link status: `pending` `needs_user_action` `linked` `funded` `failed` + reason | venue → us (event) | Drives the guest's "Your venue" step and the host's Door tab. |
| Start balance confirmed | venue → us | R109: one funded sub-account per seat, no deposits or withdrawals until closed. |
| KYC tier / eligible-to-play | venue → us | Only a yes/no and a tier; never documents. |

### 3.4 · The fills (the score)

One event per fill, signed (section 4.1):

```
id            globally unique, stable            (idempotency)
type          order.filled · order.rejected · position.closed · balance.snapshot · account.* · widget.fault
account, seat sub-account and our seat id
seq           per-account sequence 1,2,3…        (a gap is pulled before anything after applies, R108)
ts            venue time (ms); we reject > 5 min skew
data.order    clientId, venue order id, instrument (venue symbol), side, qty, type, reduceOnly
data.fill     fill id, px, qty, fee, venueTradeId (a public, checkable reference), at
data.position size and entry after the fill        (so we can detect drift)
```

**Balance snapshots:** at every bell and every N seconds while trading is open: `equity`, `balance`, `unrealisedPnl`,
`openPositions`. Needed because scoring (return ÷ drawdown) is equity-based and a missed fill must not silently skew it.

### 3.5 · Prices

To mark positions live and settle at the bell we need a price source we trust. Options: the venue's own marks in each
snapshot (simplest), or our own feed for markets we already carry. **D42** below.

### 3.6 · Operational

Rate limits, uptime/SLA, maintenance windows (we never schedule a show in one), a status page, incident contact, and the
**widget freeze** (R119: the widget version is frozen 24 h before a show).

---

## 4 · The Venue API

Versioned (`/earnduel/v1`), JSON over HTTPS, semver. A breaking change is a new major and a new certification (R119).

### 4.1 · Venue → EarnDuel (we host this: `POST /v1/venues/:venueId/events`)

* **Auth:** `ED-Venue`, `ED-Key-Id`, `ED-Timestamp`, `ED-Signature: v1=<sig(timestamp + "." + body)>`, `Idempotency-Key`
  (= event id). The simulation already uses exactly this with HMAC-SHA256; production uses **Ed25519** with the venue's
  public key registered at onboarding (**D46**), HMAC kept as the fallback for a partner that cannot sign asymmetrically.
* **Replay window:** ±5 min; duplicates by event id and by `(account, seq)` are acknowledged and ignored (R108).
* **Responses:** `202` accepted, `200` duplicate, `401` bad/stale signature, `409` sequence conflict (stops that account and
  alerts the host), `429` slow down.
* **Gap handling:** if `seq` skips, we call the venue's **pull** endpoint (`GET {api.base}/accounts/:id/events?from=&to=`)
  before applying anything later. The venue must keep events pullable for the contest's life + 7 days.
* **Storage:** `venue_events` with `UNIQUE(event_id)` and `UNIQUE(account, seq)`; each applied event also appends a
  `venue.*` entry to the room's hash-chained ledger so the result is auditable (R219 style).

### 4.2 · EarnDuel → venue (we call, their `api.base`)

| Call | When | Purpose |
|---|---|---|
| `PUT /contests/:id` | Go live | Register the contest: schedule, rules, markets, field size, start balance. Idempotent. |
| `POST /contests/:id/accounts` | A guest reaches "Your venue" | Create or link a **sub-account** for the seat; returns `status` and, if the guest must act, an `actionUrl`. |
| `PUT /contests/:id/accounts/:acct/trading` | Every state change | `{ state: open \| locked \| halted \| close_only \| closed, effectiveAt, reason }`. The **venue enforces this by timestamp on its server** (R106): a fill after the bell never counts, whatever the UI shows. |
| `POST /contests/:id/announce` | Bells, round starts, tap-outs, cuts | So the widget can say what the host says (R115); the venue still shows nothing of its own here. |
| `POST /contests/:id/close` | End show | Flatten, lock, send the final snapshot. |
| `DELETE /contests/:id/accounts/:acct` | Revoked pass | Unlink; close the sub-account. |

Every outbound call carries our `ED-Signature` (so they can verify us), an idempotency key, and retries with exponential
backoff for 24 h, then a dead-letter entry the host sees. A venue that is **down** at the bell does not stop the show:
the stage falls back to EarnDuel's own view (R114) and the seat shows "venue unavailable"; fills are pulled after.

### 4.3 · Reconciliation

At each round end we compare our fold of fills against the venue's `balance.snapshot`. A mismatch beyond tolerance
**holds that seat's score** (not the show) and tells the host; it is resolved by pulling the event range. This is the
integrity check a real money contest needs.

---

## 5 · How a guest connects to a venue

Chosen per venue by `accounts.linking`. The guest's EarnDuel ID is never replaced by the venue login (R142).

### 5.1 · Where it sits in the guest's way in

The user's order was "venue first". On the invitee's page (`ed-passhold.js`), in a Venues room, the steps become:

`Your pass → **Your venue** → Your setup (camera, mic) → The door → In the show`

**Your venue** shows: the venue's name and mark, what linking does ("a contest account is made inside NectarFi; your main
account is never touched"), the link action, and a state: not linked · linking · needs action (e.g. verify) · **funded**
· failed (with the venue's reason and *Try again*). **I'm ready** is disabled until the account is funded. The host's Door
tab shows the same state per guest, and **Accept** is disabled for an unlinked guest (the host may still send back).

### 5.2 · The three link flows

**A. `wallet`** (Jupiter, Hyperliquid, Roots): the guest signs a message that names the contest and a nonce; our server
verifies the signature, then calls `POST /contests/:id/accounts` with the wallet. No venue UI needed to link.

**B. `oauth`** (a venue with its own login): authorization code with **PKCE**. The guest opens the venue's authorize URL in
a popup (`redirect_uri` = our callback), logs in there, and returns with a `code` our server exchanges for the venue's
account reference. Popup, not iframe: login pages are often unframeable.

**C. `launch-token`** (recommended for an app like NectarFi): the iframe starts already signed in.

1. The guest page asks our server for a **launch token**: an Ed25519-signed JWT, `aud` = venue, `sub` = an opaque EarnDuel
   id (not an email), `contest`, `seat`, `mode` (`link` or `player`), `delaySec` for spectators, `jti`, `exp` = 120 s.
2. The iframe URL is `https://<venue widget>?mode=player#launch=<token>`. The token is in the **fragment**, so it is
   never sent to a server or written to a log.
3. The widget reads it, and its **server** verifies it against our JWKS (`/.well-known/earnduel-jwks.json`), checks `jti`
   was not used, and creates or resumes the sub-account. If the person has no account yet, the widget runs its own
   sign-up/KYC inside the frame (mode `link`).
4. The venue reports `account.linked` then `account.funded` as signed events; the guest's step turns green.

Why C: it works when the browser blocks third-party cookies (Safari, partitioned storage in Chrome), needs no popups, and
the venue controls its own onboarding. A venue that can only do A or B is still supported.

### 5.3 · The money model — **D40** (decide first; everything else leans on it)

| Model | What the guest risks | What it needs from the venue | Legal weight |
|---|---|---|---|
| **a. Contest credit** (recommended for MVP) | Nothing. A ledger-only sub-account with a start balance; real market prices, no real funds move. | Support for credit/demo sub-accounts | Lowest. Prizes are the only money. |
| b. Sponsor-funded real funds | Nothing of theirs; the sponsor's money trades. | Funding API, withdrawal lock, clawback | High: custody and licensing. |
| c. The guest's own funds | Their money | Nothing special | Highest: it is gambling/investing law in many places. |

`manifest.accounts.funding` already says `sponsor`. **Recommendation: (a)** for the first run with NectarFi, and take
counsel's view before (b) or (c) (the Venue Canvas commercials already need it, `docs/HANDOFF.md`).

---

## 6 · The iframe

### 6.1 · Where it runs, by mode (R103)

| Mode | Who sees it | Where | Data |
|---|---|---|---|
| `link` (new, VCP 1.1) | the guest, at "Your venue" | guest's page | account creation only; no trading |
| `player` | the seat, live | **guest's device**, beside their camera | the seat's own sub-account, real time |
| `spectator` | the host's console, viewers | host console / program | **60 s late**, enforced by the venue per session (`delaySec` in the token) |
| `showcase` | the broadcast at breaks | program | no account, demo/venue-wide view |

The broadcast never gets `player` (R103).

### 6.2 · Embedding a real third-party iframe

```html
<iframe src="https://widget.venue.example/earnduel?mode=player#launch=…"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        allow="clipboard-write" referrerpolicy="no-referrer" loading="eager"
        title="NectarFi · venue canvas"></iframe>
```

* `allow-same-origin` is **their** origin's, not ours: safe because the frame is cross-origin. The simulation's
  `sandbox="allow-scripts"` only (opaque origin) cannot hold a login, so it must be loosened for a real venue.
* **Never** `allow-top-navigation`; no `camera`/`microphone`/`geolocation`/`payment` in `allow` (the camera is ours).
* **Our CSP** gets `frame-src` = the certified venues' `widget.origins` only (generated from the manifests, never a
  wildcard). The `X-Frame-Options: DENY` on our own pages is unchanged (it stops *us* being framed, not us framing).
* **The venue must send `Content-Security-Policy: frame-ancestors <our console and pass origins>`** and no
  `X-Frame-Options: DENY`. Put this first in the partner brief; it is the most common thing that breaks an embed.
* **No third-party cookie reliance.** Safari blocks them; Chrome partitions them. The widget must work from the launch
  token alone, in memory, and use the Storage Access API only as a fallback.
* **Origin pinning.** The simulation hands the MessagePort over with `targetOrigin '*'` (fine for `srcdoc`). Real: the port
  is transferred to `widget.origin` only, and every message is checked against the manifest's origins.

### 6.3 · VCP over the real frame

Unchanged in spirit: `vcp.connect` → `vcp.hello`/`vcp.ready` within 2.5 s (R102), config, clock frames (R105), trading
state, standings, zones (R104), announce. Adds in 1.1: mode `link`, `account.status` from the widget (UX only; truth comes
from the signed event), and `launch.refresh` (the widget asks for a fresh token before `exp`). The ping/pong heartbeat
and the EarnDuel fallback (R114) stay. Intents stay coarse (R112).

### 6.4 · How the broadcast shows a venue it cannot draw — **D43**

A cross-origin iframe cannot be painted into our compositor canvas. Options, in order of preference:

| | Idea | Works with | Cost |
|---|---|---|---|
| **A** | **Host Chrome Region Capture**: the host's console shows the `spectator` iframe; the compositor takes that region from a tab capture (`getDisplayMedia` + `CropTarget`). | Chromium only; needs one host permission prompt. **Needs a spike to prove it on a cross-origin iframe.** | Cheap, host-side. |
| **B** | **LiveKit Web Egress** (P6b): a headless Chrome renders `/program/{id}`, iframe and all, and encodes it. | Any browser, any venue | A paid server component; the planned end state. |
| **C** | The venue publishes a **spectator stream** (HLS/WebRTC) we embed. | Venues that have one | Ask in the brief; rare. |
| **D** | **Reconstruction**: we draw our own view from VCP state and standings (`reconstructed` feeds, already how the stage degrades). | Always | Not their UI; the safe fallback and R114's backstop. |
| **E** | The guest **shares their screen** to LiveKit (this is Open Floor). | Any venue, even with no integration | The guest sees a prompt; fills still need verification (R60). |

**Recommendation:** MVP = **A** with **D** as the fallback; production = **B**. **E** is the answer for a venue that never
integrates (treat it as Open Floor with that venue's fills, if it can sign them).

---

## 7 · Security and trust

* **Keys:** `scripts/secrets.manifest` gets `VENUE_<ID>_SIGNING_SECRET` (HMAC partners) and `VENUE_<ID>_PUBLIC_KEY` (Ed25519
  partners); ours is `EARNDUEL_LAUNCH_SIGNING_KEY` (+ JWKS). Rotation overlaps two keys for 24 h (`ED-Key-Id` says which).
  Never in a file, a command line or chat (CLAUDE.md).
* **Least data:** the venue sees an opaque EarnDuel id, a contest id and a seat; never an email. We store the venue account
  reference, hash wallets (R111), and show only the handle.
* **Jurisdictions:** `deny` list checked server-side at link time (R-existing `jurisdictions.deny`); the guest sees why.
* **Abuse:** rate limits per venue and per IP; a venue that sends bad signatures repeatedly is paused and the host told.
* **No promotions in the canvas during a round** (R113); no deposit or referral calls to action while trading is open.
* **Audit:** every inbound event, every outbound call, every state change is in the ledger; the result can be re-derived
  from signed events alone (R118 uses the same log for attribution).

---

## 8 · What we build, and in what order

All of it can start **before the partner replies**, because a **sandbox partner** (D9) stands in for them:

| Step | Build | Done when | Needs the partner? |
|---|---|---|---|
| **V0** | This design agreed; D40–D46 answered; the partner brief sent | You have answers | no |
| **V1** | **Server-side Venue API**: `server/lib/venues.js`, `POST /v1/venues/:id/events`, `venue_events`/`venue_accounts` tables, contract schemas, outbound client with retries. **`scripts/venue-sandbox.mjs`**: a local HTTP service that behaves like a partner (hosts a widget page, signs events, drops and duplicates on demand). The in-browser `SIM` is switched off for real rooms. | contract tests: signature, replay, duplicate, gap→pull, reconcile; the existing evals still pass in Practice mode | no |
| **V2** | **Guest page**: the "Your venue" step; the launch-token endpoint + JWKS; the iframe in `player` mode on the guest's device; trading state pushed over `PUT …/trading`; the Door tab shows link state. | a guest links the sandbox venue, trades in its widget, and the host's board moves from signed events only | no |
| **V3** | **Program**: spike Region Capture (A) on a cross-origin spectator iframe; D fallback; delay enforcement. | the take and the stream show the venue's spectator view | no |
| **V4** | **Conformance CLI** (`scripts/venue-conformance.mjs <manifest-url>`): hello timing, signature, replay, idempotency, gap, trading-state enforcement, CSP/frame-ancestors, frozen version. Replaces the 12 in-browser checks. | a venue gets a pass/fail report | no |
| **V5** | **NectarFi for real**: their sandbox keys and widget URL into a manifest; run V4 against it; rehearse. | R121 pipeline: applied → sandbox → conformance → certified | **yes** |

V1 is the unlock: it moves the truth out of the browser, which is also what makes a real guest's fills possible.

---

## 9 · Decisions needed (numbered from D40)

| # | Decision | Recommendation | Why it matters |
|---|---|---|---|
| **D40** | Money model: contest credit, sponsor-funded, or the guest's own funds | **Contest credit** for the first run | Shapes the Venue API, the legal view, and what NectarFi must build |
| **D41** | Link flow for NectarFi: `wallet`, `oauth` or `launch-token` | **launch-token** (A and B stay supported for others) | The guest's whole first minute |
| **D42** | Scoring source: the venue's signed equity snapshots, or our own fold of fills marked to our prices | **Venue snapshots reconciled against our fold of fills** | A disagreement holds the score, not the show |
| **D43** | How the program shows the venue | **A (Region Capture) → B (Egress)**, D as fallback | The biggest technical unknown; needs the spike |
| **D44** | Who may be a venue seat when a guest has no account yet | They create one inside the widget (`link` mode) | Without it, a new person cannot play |
| **D45** | Spectator delay: enforced by the venue per session, or by us (a 60 s buffer) | **The venue** (their data, their server) with ours as a check | R61/R111 hold only if the data really is 60 s late |
| **D46** | Signing: Ed25519 (asymmetric) or HMAC (shared secret) | **Ed25519**, HMAC as fallback | We never hold a secret that can forge their fills |

Answer the ones you can; D40 and D41 unblock the partner brief, D43 unblocks the spike.
