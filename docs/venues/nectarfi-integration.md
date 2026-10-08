# EarnDuel × NectarFi: the iframe trading integration, aligned

Written 8 Oct 2026 from NectarFi's audit of their code (branch `emmanuel`) and ours. **Where the two differ, EarnDuel moves to
NectarFi's shape**, because their backend is built and ours is not (§3). This file is the working checklist; the protocol itself
stays in [`vcp-1.0.md`](vcp-1.0.md) (updated the same day to match) and [`events.schema.json`](events.schema.json).

## 1. The user story

Maya is invited to an EarnDuel contest that is played on NectarFi.

1. **Invite.** She opens her EarnDuel pass. It says the contest is played on NectarFi and shows **Link NectarFi account**.
2. **Popup.** A popup opens on NectarFi's own site (never in a frame). She signs in with her email and a code (Privy), or
   creates an account in the same popup.
3. **Consent.** The popup says what EarnDuel will receive: an anonymous id, her display name, and her paper trades and balance in
   contests she joins. She taps **Approve**. The popup closes, the pass says "NectarFi linked", and she can undo it any time
   from "Connected apps" on NectarFi.
4. **Seat.** Her seat already exists (C-02, say). EarnDuel asks NectarFi to make her paper account for that seat, funded to the
   start balance (for example $10,000). The pass says "Your account is ready". Nothing else is asked of her.
5. **At the door.** She says ready; the host lets her in. Her camera is on in the room as for any seat.
6. **Show time.** Her desk shows NectarFi's trading page inside an iframe. EarnDuel hands it a one-time launch token; the page
   trades it for a session. No login appears: she proved who she is in step 2.
7. **Trade.** When the bell opens trading she picks a market, side, size and leverage, places market orders, sets take profit and
   stop loss, and closes positions. Fills walk the live Phoenix book. Fees are 0.10% of the value of each fill.
8. **Reload or drop.** If her page reloads, EarnDuel sends a fresh token and she is back in, with her positions untouched.
9. **On air.** The stream shows the leaderboard, her rank and (with her pass's rules accepted) her trades and risk on the
   programme. Viewers never touch NectarFi's page.
10. **End.** The host ends the show: every open position is closed at the market, and her result is her **realised profit after
    fees**. Open P&L is shown but never ranks.

What Maya never sees or can do: her real NectarFi balance, deposits, withdrawals, any real-money arena. The iframe session cannot
reach them.

## 2. How it fits together

```
EarnDuel page (earnduel.superteam.ng)            EarnDuel server (Render)            NectarFi
 │  click "Link NectarFi account"                        │                              │
 │  ─ POST /v1/invites/:token/venue/link  ─────────────► │ makes state + PKCE verifier  │
 │  ◄─ { url: https://<web>/link?response_type=code&… }  │                              │
 │  window.open(url)  ═══════════════ popup ═══════════════════════════════════════► /link (sign in, consent)
 │  popup ◄── redirect https://earnduel.superteam.ng/link/nectarfi?code&state ◄───────────────┘
 │  callback page ─ POST /v1/venues/nectarfi/link { code, state } ─► │ POST /arena/v1/oauth/token (private_key_jwt)
 │                                                       │ ◄─ { account_id, handle, eligibility }   (the "player")
 │                                                       │ PUT  …/venues/earnduel/contests/{contest}        (once)
 │                                                       │ POST …/contests/{contest}/accounts { seat, handle, player }
 │                                                       │ ◄─ { account, startBalance }
 │  (the bell) PUT …/contests/{contest}/trading { open } ►                              │
 │  <iframe src="https://<web>/earnduel">  ◄── MessageChannel ──► vcp.hello { session.token = launch token }
 │         iframe ─ POST /arena/v1/venues/earnduel/launch { token, proofKey } ─► session (bearer, in memory)
 │         iframe ─ /arena/v1/paper/…  (Authorization: Bearer, Arena-Proof) ───────────────► NectarFi API
 │                                                       │ ◄─ signed events (RFC 9421), in order, ≥ every 2 s
 │                                                       │ folds them: the leaderboard, the stage's cues
```

Two origins matter. The **iframe page** is served from NectarFi's web origin, and its API calls carry that origin
(`ARENA_ALLOWED_ORIGINS` there). **EarnDuel's servers** call only `/venues/earnduel/…` and `/oauth/token`, signed, from IP
addresses NectarFi allow-lists. EarnDuel's browser never calls NectarFi's API.

## 3. What matches, what does not, and what we do about it

Legend: ✅ the same · 🔧 EarnDuel changes to match NectarFi · 📝 the spec text changes · ❓ needs a decision.

| # | Topic | NectarFi (built) | EarnDuel today | Action |
|---|---|---|---|---|
| 1 | Launch token claims | `iss earnduel`, `aud nectarfi`, `sub` = their account, `contest`, `seat`, `mode player`, `exp − iat ≤ 300`, `jti` single use, EdDSA | same; `exp − iat` = 120 s | ✅ |
| 2 | Hand-over of the token | launch token arrives in a "VCP config message", page calls `POST /venues/earnduel/launch` | in `vcp.hello` → `session.token`, fresh on every load/hello | ✅ (their wording; ours is `vcp.hello`) |
| 3 | iframe `sandbox` | needs `allow-same-origin` | `allow-scripts allow-same-origin allow-popups` | ✅ |
| 4 | Control API path | `https://<api>/arena/v1/venues/earnduel/…` | `<api>/api/earnduel/v1/…` | 🔧 `venues.ts` `call()`; 📝 spec §4 |
| 5 | Contest create body | `{ name, start_balance, markets[], round_min }` (snake_case) | `startBalance`, `roundMin` | 🔧 `register()`; 📝 spec §4 |
| 6 | Account assign body | `{ seat, handle?, player }`, answer `{ account, startBalance }` | `{ seat, handle }` | 🔧 add `player` (from the link) |
| 7 | Trading state | `PUT …/trading { state, effectiveAt?, reason? }` | same | ✅ |
| 8 | Flatten, seat out, close, announce, pull | same paths and bodies | same (spec) | ✅ (`seat.out` as its own call: 🔧 `lockSeat` must call it) |
| 9 | Signing, both ways | RFC 9421, Ed25519, `Content-Digest`, `Idempotency-Key`, per-partner IP allow-list | HMAC-SHA256, one shared secret | 🔧 **the big one** (§4.A) |
| 10 | Linking | OAuth code + PKCE in a popup on their `/link`; token exchange `POST /arena/v1/oauth/token` with `private_key_jwt`; answer `{ account_id, handle, eligibility }` (top level, no `data`) | "make your account" button, no OAuth | 🔧 **the other big one** (§4.B) |
| 11 | Events | envelope, `seq` per seat, types and fields as in our schema; one event per request; 24 h retries; pull | same envelope; accepts one or a batch; `order.placed.price` is already optional | ✅; 🔧 `position.closed.trigger`: we adopt NectarFi's strings (they read "close, take profit, stop loss, liquidation, flatten, seat out"; ours were `player, take_profit, stop, flatten, seat_out, liquidation`): the schema and our folding change, theirs does not |
| 12 | Where events and JWKS are | `ARENA_PARTNER_EARNDUEL_EVENTS_URL`, `…_JWKS_URL` | spec said `https://earnduel.superteam.ng/v1/…`, but the API runs on Render and the web app has no `/v1` rewrite | 📝 decision A: the Render address |
| 13 | Our JWKS | must carry the keys that sign our server calls, not only launch tokens | launch keys only (`/v1/launch/jwks.json`) | 🔧 add a server-signing key with its own `kid` |
| 14 | Their JWKS | `GET /arena/v1/.well-known/arena-jwks.json`, partner networks only | we hold a shared secret | 🔧 verify events with it (cached) |
| 15 | Scoring | `realized − fees` from the latest `balance.snapshot`; cross-check against the sum of `order.filled` | same rule | ✅ answers their question 1 (a seat's rank is realised profit after fees, never equity) |
| 16 | Fees | 0.10% of notional per fill | Paper has none | 🔧 decision B: a venue room shows "after fees"; Paper stays fee-free |
| 17 | Trading rules | market orders only, at most 3 open positions, leverage 1× to the global max, isolated margin, liquidation at 1% maintenance, TP/SL | `contest.config { maxOpen: 3 }` | ✅; 📝 rules sheet for venue rooms |
| 18 | Markets | the contest's list, from `PUT … markets[]` | NectarFi's registry entry has `markets: []` | 🔧 fill from their list (§7) |
| 19 | Spectator tokens | refused | spec describes them | 📝 not used in v1; removed from the spec |
| 20 | Region | on hold; eligibility only | spec says region | 📝 region removed |
| 21 | 15% drawdown | they ask who measures it | EarnDuel does, on equity including open P&L from the account's peak, and sends `seat.out` | ✅ answers their question 2 |
| 22 | Seats per contest | `MAX_SEATS` 16 | 16 | ✅ answers their question 3 (16, one contest at a time at first) |
| 23 | Event retention | 30 days, snapshots 48 h | spec says 30 days | ✅ |
| 24 | RFC 9421 for their calls | they assume yes | spec says yes | ✅ |
| 25 | Prizes | they ask | none for paper | ✅ answers their question 6 |

### Decisions (founder, 8 Oct 2026)

- **A. The API stays on Render.** NectarFi gets the Render address (today `https://earnduel-server.onrender.com`; the founder
  confirms the exact URL). Our JWKS is `<render>/v1/launch/jwks.json` and our events address is
  `<render>/v1/venues/nectarfi/events`. No Vercel rewrite and no custom domain for now. Two things follow: the server must not
  sleep during a contest (a sleeping Render instance would make NectarFi's retries pile up and the board late; a paid always-on
  instance for show days), and the address is in NectarFi's configuration (`ARENA_PARTNER_EARNDUEL_JWKS_URL` and `_EVENTS_URL`),
  so a later change of host is a change on both sides. `docs/venues/vcp-1.0.md` writes it as `<EarnDuel API>`.
- **B. Fees.** NectarFi's fee (0.10% per fill) is real and stays. A venue room shows "after fees" (the bout card, the rules sheet,
  the board); EarnDuel's own Paper stays fee-free. Ranking in a venue room is `realized − fees` from the latest `balance.snapshot`.
- **C. Everything else is NectarFi's shape.** Where our spec and their built backend differ (the `position.closed.trigger` values,
  the paths, the field names), **we adopt theirs**: the exact trigger strings are copied from their code (they send us the list),
  and `events.schema.json` is changed to match, not the other way round.
- **D. Scoring.** Realised profit ranks; unrealised P&L is shown and never ranks (§9). See the open scoring question in the
  founder's note of 8 Oct about what happens to trades still open at the bell.

## 4. What EarnDuel builds (in this order)

These are the "To build" lines of the spec's status table, now with NectarFi's exact shapes. Nothing here is built yet.

**A. Signing, both ways (`integrations/venues.ts`, new `lib/httpsig.ts`)**
- Sign every control call: `@method`, `@target-uri`, `content-digest` (SHA-256), `created`, `nonce`, `keyid`, Ed25519; add an
  `Idempotency-Key` (a command id, kept for retries).
- Verify every event: the key from NectarFi's JWKS by `keyid`, `created` within ±5 minutes, a nonce seen once, the digest against
  the raw body. HMAC stays only for the reference venue.
- Publish the server-signing key in `/v1/launch/jwks.json` under its own `kid` (90-day rotation: new key published 7 days before
  use, old one kept 7 days after).
- Our outbound IPs go to NectarFi for their allow-list (§7).

**B. Linking (`venues.ts`, `app.ts`, the contract, the pass page)**
- Server: `venueLinkStart` builds the authorize address on their `/link` (client id, exact redirect URI, `state` bound to the
  pass, PKCE `S256` challenge, `scope`) and keeps the verifier. `venueLinkCallback` takes `{ code, state }`, exchanges the code at
  `POST /arena/v1/oauth/token` with a `private_key_jwt` (Ed25519, from our JWKS), stores `account_id` as the pass's `player` and
  its `handle`, then calls `account.assign { seat, handle, player }`.
- Web: a button on the pass that opens the popup (inside the click), a callback page at `/link/nectarfi` that reports back to the
  opener and closes, and a poll of the pass's status for as long as the popup is open (a `Cross-Origin-Opener-Policy` on their
  `/link` would cut the opener, so the poll is the safety net, not an afterthought).
- States on the pass: not linked → linking → linked/funded → ready. A guest who revokes the link on NectarFi is shown as not
  linked and cannot be accepted.

**C. The rest of the shapes**
- `call()` base path `/arena/v1/venues/earnduel`; snake_case on the contest create; `player` on assign; `seat.out` as its own call
  when a seat is locked; the markets list from NectarFi (§7).
- `events.schema.json`: align the `position.closed.trigger` values with NectarFi's once confirmed. The reference venue keeps working against the same schema.
- Rules sheet and the bout card for a venue room: after fees, three open positions, market orders only (decision B).

**D. The venue room on air.** The terminal window, the stop and combo alerts and the data cards need an account feed; for a venue
seat that feed is the folded `balance.snapshot` and `position.snapshot`, with prices from our own Phoenix feed. Rule 2 (AGENTS.md)
allows it on the programme and the host console; the consent line on NectarFi's popup ("her paper trades and balance in contests
she joins") already covers it. Built after A to C.

## 5. What NectarFi builds on the frontend (they have only the website)

From their audit, with the EarnDuel-side details added.

**Hosting headers.** `/earnduel` only: `Content-Security-Policy: frame-ancestors https://earnduel.superteam.ng` (plus our staging
origin, which we give them), and no `X-Frame-Options`. Every other page, `/link` included, keeps `frame-ancestors 'none'`. Also on
`/earnduel`: no `Cross-Origin-Opener-Policy` or `Cross-Origin-Embedder-Policy`; no sound, no `alert`, `confirm` or `prompt` (our
frame has no `allow-modals`); no forms that submit natively (no `allow-forms`).

**`/link` (popup).** As in their §7.1: validate with `GET /oauth/authorize`, sign in (Privy email code) or sign up in the same
popup, show the server's list of what is shared, `POST /oauth/consent`, navigate to the returned `redirectTo`. It must not set a
COOP that severs the opener. The redirect goes back to `https://earnduel.superteam.ng/link/nectarfi`.

**`/earnduel` (the iframe).**
1. Make a fresh P-256 key on load (non-extractable) for `Arena-Proof`.
2. Listen for our `vcp.connect`: `window.postMessage({ vcp: "1.0", type: "vcp.connect" }, widgetOrigin, [port])`. Accept it only
   if `event.origin` is `https://earnduel.superteam.ng` (or our staging origin) and it carries one port. Keep the port; **every
   later message goes over it**.
3. We then send `vcp.hello` with `session.token` (the launch token), the seat, the contest, `mode: "player"`, and `contest.config`
   (name, instruments, start balance, `maxOpen: 3`, `ddCap`, rules). Call `POST /venues/earnduel/launch { token, proofKey }`. Answer
   `vcp.ready` within **2.5 s** of the hello (answer first, finish the launch behind it, and show "connecting" until it is done).
4. Answer `vcp.ping` with `vcp.pong`; silence for 9 s makes us reload the frame.
5. Obey `clock.frame` (show our clock, never run your own), `trading.state`, `account.update`, `standings.update` (show exactly
   our rows), `overlay.zones` (keep controls and key numbers out of the non-full zones), `focus` (an ON AIR chip only) and
   `announce` (centred, about 3 s).
6. Send back only: `vcp.ready`, `vcp.pong`, `layout.report`, `ui.intent` (coarse: "market", "ticket", "tab", never a size, side or
   price), `session.refresh`, `session.replaced`, `widget.fault`.
7. Session in memory only (no cookie, `localStorage` or `sessionStorage`). Refresh at `refreshAfterSecs`; a 401 means send
   `widget.fault` and wait for a new `vcp.hello`, never retry in a loop; a reload waits for a new launch token (single use); on
   close call `POST /paper/session/end`.
8. The trading screen and `Arena-Proof` exactly as in their §7.3 and §7.4: market orders, up to three positions, `referencePrice`
   and a fresh `idempotencyKey` per intent, read polling at most every 2 s (120 reads a minute per user), no money UI, 360×480 to
   1920×1080 with no scrollbars at 1440×810.

```ts
// the handshake, in outline (the widget's side)
const EARNDUEL = new Set(['https://earnduel.superteam.ng']); // + our staging origin
let port: MessagePort | null = null;
addEventListener('message', (e) => {
  if (!EARNDUEL.has(e.origin) || e.data?.vcp !== '1.0' || e.data.type !== 'vcp.connect' || !e.ports[0]) return;
  port = e.ports[0];
  port.onmessage = async ({ data: m }) => {
    if (m.type === 'vcp.hello') {
      port!.postMessage({ vcp: '1.0', type: 'vcp.ready', payload: { vcp: '1.0', venueId: 'nectarfi', widgetVersion: '1.0.0', modes: ['player'], capabilities: [] } });
      await launch(m.payload.session.token); // POST /arena/v1/venues/earnduel/launch { token, proofKey }
    } else if (m.type === 'vcp.ping') port!.postMessage({ vcp: '1.0', type: 'vcp.pong', payload: {} });
    /* contest.config, clock.frame, trading.state, account.update, standings.update, overlay.zones, focus, announce … */
  };
});
```

**"Connected apps".** In their normal site: `GET /oauth/links`, `POST /oauth/links/revoke { partner }` (also ends seat sessions).

## 6. What EarnDuel's own frontend needs

- **The pass page** (guest): the **Link NectarFi account** button and its states (§4.B); "Your account is ready" with the start
  balance; a clear message if the popup is blocked ("allow popups for this site") and a retry; the linked handle shown.
- **The callback page** `/link/nectarfi`: reads `code` and `state`, calls our server, tells the opener, closes; shows an error
  with a retry on a bad or expired state.
- **The desk** (`venue-frame.tsx`): the iframe as today (`sandbox="allow-scripts allow-same-origin allow-popups"`,
  `referrerpolicy="no-referrer"`), the VCP host (`lib/vcp.ts`: connect, hello with a fresh token each time, config, clock, trading
  state, account, standings, zones, focus, announce, ping), and the fallback when the widget does not answer in 2.5 s.
- **The host console:** a link status per seat in the seats sheet; "Let in" refused with a plain reason until a seat is linked;
  the venue board (ranked by realised profit after fees, open P&L beside it).
- **The rules sheet** for a venue room: ranked by realised profit after fees; market orders only; at most three open positions;
  leverage and the 15% drawdown lock; "your trades and risk may be on the programme".
- **The stage and the watch page** need nothing from NectarFi's page: viewers see our programme.

## 7. What we need from each other

**From NectarFi**
- The web origin that serves `/link` and `/earnduel` (production and staging) and the widget path (`/earnduel`).
- The API base, and the market symbols they accept in `markets[]` (Phoenix names, e.g. `SOL-PERP`).
- The OAuth client id, the authorize address (their `/link`), and confirmation of the exact redirect URI we register
  (proposed: `https://earnduel.superteam.ng/link/nectarfi`, plus a staging one).
- Their JWKS address (`/arena/v1/.well-known/arena-jwks.json`) and their key rotation plan.
- The `kid` we should use and confirmation that one JWKS may carry both our launch keys and our server-signing keys.
- A staging contest (a sandbox), and confirmation that `partner_enabled` is off until we test.

**From EarnDuel**
- Our public JWKS address (decision A), our events address (`POST …/v1/venues/nectarfi/events`), and the registered redirect URIs.
- **Our server's outbound IP addresses** for `ARENA_PARTNER_NETWORKS_EARNDUEL`. This is a real blocker: Render's free and
  starter plans do not give a service its own fixed address, so we must either use Render's published outbound ranges for our
  region (shared with other Render customers) or put a fixed-address proxy in front of the calls to NectarFi.
- The exact origins that will frame their page.
- The VCP 1.0 spec and the event schema (this folder), and test vectors for the signatures (we generate them with the reference
  venue once §4.A is built).

### 7a. Addresses, as checked on 8 Oct 2026 (read-only requests to their public hosts)

| What | Address | Seen |
|---|---|---|
| Web app (where `/link` and `/earnduel` will live) | `https://arena.nectarfi.finance` | Next.js behind Cloudflare. `/` answers; **`/link` and `/earnduel` are 404** (not built yet). |
| API | `https://arena-api.nectarfi.finance` | `GET /health` answers `ok`. `GET /arena/v1/oauth/authorize` answers 400 `invalid_request` (the route is live). `GET /arena/v1/.well-known/arena-jwks.json` answers 403 (partner networks only, as they said). `/arena/v1/venues/earnduel/launch` answers 404 to a GET: confirm that the partner routes are mounted (`partner_enabled`, configured partner) before we test. |
| Headers on every web page today | | `frame-ancestors 'none'` and `X-Frame-Options: DENY` everywhere, and a script CSP with a nonce and `strict-dynamic`. `/earnduel` needs its own header (§5). `connect-src` already lists the API host, so the widget's calls to it are allowed. No COOP seen (good for the popup). |

What this means for us: our registry entry takes `VENUE_NECTARFI_URL=https://arena-api.nectarfi.finance` (the control API),
`VENUE_NECTARFI_PUBLIC_URL=https://arena.nectarfi.finance` (the widget's host) and the widget path `/earnduel` (the default).
**Do not set these on Render yet**: setting them flips the venue to "ready" in our registry, and our side still signs with HMAC
and links without OAuth, so a real guest could start a link that cannot finish. They are set when Phase 1 (§8) is done.

## 8. The revised checklist

**Phase 0: agree (before any code)**
- [x] Decisions A (the API stays on Render), B (venue rooms show fees) and C (we adopt NectarFi's shapes, trigger strings included): made 8 Oct.
- [ ] The exact Render URL and the always-on instance for show days (§3 A).
- [ ] The §7 exchange: origins, API base, markets, client id, redirect URIs, JWKS, sandbox contest, IP allow-list.
- [ ] Their CORS fix (`Authorization` in the allow list) is on their list; ours is the VCP host, which needs nothing from CORS.

**Phase 1: EarnDuel server and web (about a week; order matters)**
- [ ] A. `lib/httpsig.ts`: sign and verify RFC 9421; Ed25519 server-signing key in the JWKS; `Idempotency-Key`; tests against the
      reference venue and fixed vectors.
- [ ] C. Paths, snake_case, `player`, `seat.out`, markets, schema `price` optional; the reference venue follows the same shapes.
- [ ] B. Linking: `venueLinkStart` and `venueLinkCallback` in the contract; OAuth with PKCE and `private_key_jwt`; pass states;
      callback page; the poll; tests (state mismatch, replayed code, revoked link).
- [ ] Rules sheet and bout card for a venue room (decision B); the seats sheet link status.
- [ ] `docs/venues/vcp-1.0.md` status table updated as each part lands.

**Phase 2: NectarFi frontend (their team)**
- [ ] Headers; `/link`; `/earnduel` with the VCP handshake and `Arena-Proof`; "Connected apps".
- [ ] Their own test with a page on another origin before ours.

**Phase 3: together, on staging**
- [ ] Link from the popup (a page on a different origin than NectarFi's); the account is funded; the pass says ready.
- [ ] Create a contest and two seats; open trading; trade on both; the leaderboard ranks by realised profit after fees and
      matches NectarFi's `balance.snapshot` to the cent.
- [ ] Reload the iframe and the parent: a fresh launch each time; the old session no longer works; positions untouched.
- [ ] A deposit, withdraw and real-trade call with the seat token: 403 or 401.
- [ ] Take our events endpoint down for 10 minutes: retries, then a gap-free pull; the board catches up.
- [ ] A seat at the 15% drawdown: we send `seat.out`; the seat is flattened and refused further orders.
- [ ] `flatten`, `close`: the final events and the final result.
- [ ] Revoke the link from "Connected apps": the seat session ends and the pass shows not linked.
- [ ] The terminal window and data cards on air for a venue seat (§4.D).

**Phase 4: go live**
- [ ] `partner_enabled` on for the show; `partner_events_paused` known and off; the widget version pinned 24 hours before.
- [ ] The key rotation dates in both calendars.
- [ ] A full rehearsal with real devices: link, show, reload, end, result.

## 9. Their open questions, answered

1. **Rank by realised profit or equity?** Realised profit after fees (`realized − fees` from the latest `balance.snapshot`). Equity
   and open P&L are shown, never ranked.
2. **The 15% drawdown cap?** Measured by EarnDuel on equity including unrealised P&L, from the account's peak; EarnDuel sends
   `seat.out` when it is hit.
3. **Seats and contests?** Up to 16 seats; one contest at a time to begin with.
4. **Retention?** As they propose (30 days; snapshots 48 hours).
5. **RFC 9421?** Yes, both ways (we build it first, §4.A).
6. **Prizes?** None for paper contests.
7. **Region?** On hold, separate.
