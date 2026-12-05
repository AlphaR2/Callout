# EarnDuel × NectarFi: the iframe trading integration, aligned

> **Current decisions, 9 Oct 2026. These supersede anything below that disagrees.**
>
> - **Ranking.** A venue room ranks by live P&L (equity − start, open positions included) while a round trades, and settles to the
>   final score (realised after fees, which equals P&L once every seat is flat) at the round's end. Paper rooms still rank by
>   realised profit. Decided by the owner; details in `REWORK-CHANGELOG.md` ("On-air P&L"). Sections that say "realised profit ranks,
>   unrealised never ranks" describe the earlier rule.
> - **Keys.** One Ed25519 key per purpose (`ED_LAUNCH_KEY`, `ED_ASSERT_KEY`, `ED_CONTROL_KEY`); make them with `pnpm keys:gen`.
> - **Our address.** NectarFi allowlists **one dedicated /32**. Render's addresses are shared and do not qualify. We send every call to
>   NectarFi through a small forward proxy with its own address (`VENUE_NECTARFI_PROXY_URL`; `docs/DEPLOY.md` "A static address for
>   NectarFi"); the proxy's IPv4 is the address NectarFi allowlists. Wherever this document says "our outbound IPs" or "Render's
>   addresses", read: the proxy's address.
> - **Paper only.** NectarFi's frame is for paper contests; a real-money setting is never offered.
> - **Markets.** We want the full catalogue (about 94 symbols); their per-contest cap is 50 (`MAX_MARKETS` in `admin.rs`, the `len() > 50`
>   check in `contest_control.rs`) and must be raised. Until then keep `VENUE_NECTARFI_MARKETS` at 50 or fewer.
> - **Their widget.** It still calls `/arena/v1/competition/*` and `/arena/v1/me`, which a partner session may not (`partner_route_allowed`
>   allows only `/arena/v1/paper/*`), so it shows "Opens paused". Their fix.
> - **Runbook.** `docs/DEPLOY.md` ("A static address for NectarFi" and what to send them).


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
| 5 | Contest create body | `{ name, startBalance, markets[], roundMin }` on the wire (their audit wrote snake_case; their code renames the fields to camelCase) | `startBalance`, `roundMin` | ✅ nothing to change (verified in `api/venue.rs`) |
| 6 | Account assign body | `{ seat, handle?, player }`, answer `{ account, startBalance }` | `{ seat, handle }` | 🔧 add `player` (from the link) |
| 7 | Trading state | `PUT …/trading { state, effectiveAt?, reason? }` | same | ✅ |
| 8 | Flatten, seat out, close, announce, pull | same paths and bodies | same (spec) | ✅ (`seat.out` as its own call: 🔧 `lockSeat` must call it) |
| 9 | Signing, both ways | RFC 9421, Ed25519, `Content-Digest` (only when there is a body), `Idempotency-Key`, per-partner IP allow-list. They sign with the label `sig1`, a hex nonce of at least 16 characters, `alg="ed25519"`; the signed target URI is built from their `ARENA_PUBLIC_BASE_URL`, never from the Host header | HMAC-SHA256, one shared secret | 🔧 **the big one** (§4.A, §10) |
| 10 | Linking | OAuth code + PKCE in a popup on their `/link`; token exchange `POST /arena/v1/oauth/token` with `private_key_jwt`; answer `{ account_id, handle, eligibility }` (top level, no `data`) | "make your account" button, no OAuth | 🔧 **the other big one** (§4.B) |
| 11 | Events | envelope, `seq` per seat, types and fields as in our schema; one event per request; 5 s timeout, no redirects; 24 h retries; pull. `position.closed.trigger` is `player, stop, take_profit, liquidation, flatten, seat_out` (verified in `models/events.rs`) | same envelope; accepts one or a batch; `order.placed.price` is optional; same trigger words | ✅ nothing to change |
| 12 | Where events and JWKS are | `ARENA_PARTNER_EARNDUEL_EVENTS_URL`, `…_JWKS_URL` | spec said `https://earnduel.superteam.ng/v1/…`, but the API runs on Render and the web app has no `/v1` rewrite | 📝 decision A: the Render address |
| 13 | Our JWKS | must carry the keys that sign our server calls, not only launch tokens | launch keys only (`/v1/launch/jwks.json`) | 🔧 add a server-signing key with its own `kid` |
| 14 | Their JWKS | `GET /arena/v1/.well-known/arena-jwks.json`, partner networks only | we hold a shared secret | 🔧 verify events with it (cached) |
| 15 | Scoring | `realized − fees` from the latest `balance.snapshot`; cross-check against the sum of `order.filled` | same rule | ✅ answers their question 1 (a seat's rank is realised profit after fees, never equity) |
| 16 | Fees | 0.10% of notional per fill | Paper has none | 🔧 decision B: a venue room shows "after fees"; Paper stays fee-free |
| 17 | Trading rules | market orders only, at most 3 open positions, leverage 1× to the global max, isolated margin, liquidation at 1% maintenance, TP/SL | `contest.config { maxOpen: 3 }` | ✅; 📝 rules sheet for venue rooms |
| 18 | Markets | the contest's list, from `PUT … markets[]` | NectarFi's registry entry has `markets: []` | 🔧 fill from their list (§7) |
| 19 | Spectator tokens | refused | spec describes them | 📝 not used in v1; removed from the spec |
| 20 | Region | on hold; eligibility only | spec says region | 📝 region removed |
| 21 | 25% drawdown | they ask who measures it | EarnDuel does, on equity including open P&L from the account's peak, and sends `seat.out` | ✅ answers their question 2 |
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
- **C. Everything else is NectarFi's shape.** Where our spec and their built backend differ (the paths, the signature shapes, the linking flow), **we adopt theirs**. Reading their code on 8 Oct showed the `position.closed.trigger`
  words and the camelCase contest fields were already the same as ours, so those need no change.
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
- `call()` base path `/arena/v1/venues/earnduel`; `player` on assign; `seat.out` as its own call when a seat is locked; the markets
  list from NectarFi (§7). The contest body stays camelCase (`startBalance`, `roundMin`), as their code expects.
- `events.schema.json` needs no change: the trigger words already match NectarFi's.
- Rules sheet and the bout card for a venue room: after fees, three open positions, market orders only (decision B).

**D. The venue room on air.** The terminal window, the stop and combo alerts and the data cards need an account feed; for a venue
seat that feed is the folded `balance.snapshot` and `position.snapshot`, with prices from our own Phoenix feed. Rule 2 (docs/RULES.md)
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
  leverage and the 25% drawdown lock; "your trades and risk may be on the programme".
- **The stage and the watch page** need nothing from NectarFi's page: viewers see our programme.

## 7. What we need from each other

**From NectarFi**
- The web origin that serves `/link` and `/earnduel` (production and staging) and the widget path (`/earnduel`).
- The API base, and the market symbols they accept in `markets[]` (Phoenix names, e.g. `SOL-PERP`). (The trigger words are already the same.)
- The OAuth client id, the authorize address (their `/link`), and confirmation of the exact redirect URI we register
  (proposed: `https://earnduel.superteam.ng/link/nectarfi`, plus a staging one).
- Their JWKS address (`/arena/v1/.well-known/arena-jwks.json`) and their key rotation plan.
- ~~One key for everything~~ superseded 9 Oct 2026: one key per purpose (`launch-…`, `assert-…`, `control-…`), all in our JWKS; NectarFi trusts each for its purpose only (`ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict`). See `docs/DEPLOY.md` section 6.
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
- [ ] C. Paths, `player`, `seat.out`, markets; the reference venue follows the same shapes.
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
- [ ] A seat at the 25% drawdown: we send `seat.out`; the seat is flattened and refused further orders.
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
2. **The 25% drawdown cap?** Measured by EarnDuel on equity including unrealised P&L, from the account's peak; EarnDuel sends
   `seat.out` when it is hit.
3. **Seats and contests?** Up to 16 seats; one contest at a time to begin with.
4. **Retention?** As they propose (30 days; snapshots 48 hours).
5. **RFC 9421?** Yes, both ways (we build it first, §4.A).
6. **Prizes?** None for paper contests.
7. **Region?** On hold, separate.

## 10. Setup, keys and secrets: who configures what

Verified on 8 Oct 2026 against NectarFi's backend source (`mobile-server/src/arena`, branch `emmanuel`). Their web frontend is a
separate repository that was not read; what is said about it comes from their audit and their live response headers, and is marked.

### 10.1 What their backend does (checked in the code)

- **Everything is off by default.** With `ARENA_ENABLED` not `true`, or the partner not listed in `ARENA_PARTNERS`, or switched
  off (`ARENA_PARTNER_EARNDUEL_ENABLED=false`, or the runtime flag `partner_enabled`), every partner route answers 404. That is why
  `/arena/v1/venues/earnduel/launch` answers 404 today.
- **Linking.** `GET /arena/v1/oauth/authorize` (public, checks the client id and the exact redirect address), `POST
  /arena/v1/oauth/consent` (the signed-in player says yes or no; the answer is `redirectTo`), `POST /arena/v1/oauth/token`
  (server to server), `GET /oauth/links` and `POST /oauth/links/revoke` (Connected apps).
- **The token exchange** needs, from our server: `grant_type=authorization_code`, `code`, `redirect_uri`, `code_verifier` (PKCE
  S256), `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer` and `client_assertion`. It refuses unknown
  fields. The assertion is an EdDSA JWT with `iss` = `sub` = our client id, `aud` = `https://arena-api.nectarfi.finance/arena/v1/oauth/token`,
  a `jti` (single use), `iat` within 5 minutes and `exp - iat` at most 300 s, signed with a key in our key set (the `kid` in its
  header). The call must come from one of our allow-listed IP addresses. It answers `{ account_id, handle, eligibility }` at the top level.
- **Contest control** under `/arena/v1/venues/earnduel/`: `PUT contests/{contest}`, `POST …/accounts`, `PUT …/trading`,
  `POST …/flatten`, `POST …/seats/{seat}/out`, `POST …/close`, `POST …/announce`, `GET accounts/{account}/events?after=`. Every
  call must be signed (RFC 9421, Ed25519, label of our choice, covered `@method`, `@target-uri` and, when there is a body,
  `content-digest`; `created` within 5 minutes; a nonce of 16 to 128 characters used once; `alg="ed25519"`), carry an
  `Idempotency-Key`, and come from an allow-listed IP. The signed `@target-uri` is **their** public base URL plus the path and
  query, so our configured API address must be written exactly as theirs (`https://arena-api.nectarfi.finance`, no trailing slash).
  The first answer to an idempotency key is stored and replayed for a repeat (7 days).
- **Launch.** The page posts `{ token, proofKey }` to `POST /arena/v1/venues/earnduel/launch`. The launch token is checked as
  in §3 (issuer `earnduel`, audience `nectarfi`, single-use `jti`, our signature). The answer `{ token, sessionRef, competitionId,
  seat, idleSecs, refreshAfterSecs }` is a bearer session in the page's memory: idle limit 30 minutes, absolute limit 8 hours,
  refresh at two thirds of the idle limit. It is never a cookie.
- **Events to us.** One event per request, signed with their key (label `sig1`), to our configured events address, 5 s timeout,
  redirects never followed, an unsigned or failed delivery retried for 24 hours. A non-2xx answer counts as a failure.
- **Safety rules in code, not settings:** partner contests are paper, no money route is reachable, EdDSA and PKCE S256 only.

### 10.2 Their backend settings for EarnDuel (the Fly app `ARENA_*`)

| Setting | Value for us | Secret? | Who sets it |
|---|---|---|---|
| `ARENA_ENABLED` | `true` | no | NectarFi |
| `ARENA_PUBLIC_BASE_URL` | `https://arena-api.nectarfi.finance` | no | NectarFi (we must use the identical string) |
| `ARENA_ALLOWED_ORIGINS` | includes `https://arena.nectarfi.finance` (the page that serves `/link` and `/earnduel`) | no | NectarFi |
| `ARENA_ALLOWED_MODES` | includes `paper` | no | NectarFi |
| `ARENA_SIGNING_KEY_ID`, `ARENA_SIGNING_KEY` | their Ed25519 key (32-byte seed, base64) that signs the events they send us | **yes** | NectarFi |
| `ARENA_SIGNING_PREVIOUS_KEYS` | `kid:base64` pairs of old public keys, while rotating | no | NectarFi |
| `ARENA_PARTNERS` | `earnduel` | no | NectarFi |
| `ARENA_PARTNER_EARNDUEL_CLIENT_ID` | the id they give us (no spaces) | no | NectarFi → told to us |
| `ARENA_PARTNER_EARNDUEL_REDIRECT_URIS` | `https://earnduel.superteam.ng/link/nectarfi` (exact, https) | no | NectarFi |
| `ARENA_PARTNER_EARNDUEL_JWKS_URL` | `https://earnduel-server.onrender.com/v1/launch/jwks.json` | no | NectarFi |
| `ARENA_PARTNER_EARNDUEL_EVENTS_URL` | `https://earnduel-server.onrender.com/v1/venues/nectarfi/events` | no | NectarFi |
| `ARENA_PARTNER_EARNDUEL_ACCOUNT_SECRET` | 32+ characters; makes the anonymous player ids | **yes** | NectarFi only (never shared; changing it changes every player id) |
| `ARENA_PARTNER_EARNDUEL_ISSUER`, `_AUDIENCE`, `_SCOPE` | `earnduel`, `nectarfi`, `vcp.link` (the defaults) | no | NectarFi |
| `ARENA_PARTNER_EARNDUEL_MAX_SEATS`, `_MAX_TOKEN_SECS` | 16 and 300 (the defaults) | no | NectarFi |
| `ARENA_PARTNER_NETWORKS_EARNDUEL` | our outbound IP addresses or ranges (empty refuses every call) | no | NectarFi ← from us |
| Admin runtime flags | `partner_enabled` on, `partner_events_paused` off | no | NectarFi |

Their own internal secrets (`ARENA_SESSION_CACHE_KEY`, `ARENA_FEED_ID_SECRET`, `ARENA_EDGE_SECRET`, the Redis address, the captcha
secret) are theirs and never reach us.

### 10.3 What their frontend does and needs

From their audit and their live headers (their frontend repository was not read):
- A Next.js app on `https://arena.nectarfi.finance`, behind Cloudflare, with a script policy that uses a nonce and
  `strict-dynamic`, `connect-src` limited to `https://arena-api.nectarfi.finance`, Privy (`auth.privy.io`) and Cloudflare's
  challenge host. Every page today sends `frame-ancestors 'none'`.
- **Public settings** it needs (nothing secret): the API address, the Privy app id, the captcha site key. All three are
  already in use for their own sign-in.
- **New for us:** the `/link` page (sign in with Privy, consent, redirect) and the `/earnduel` page (framed by us only, with the
  VCP handshake, a fresh in-memory P-256 key for `Arena-Proof`, the launch call, trading, session refresh) and "Connected apps".
  **No private key belongs in the browser**: the P-256 key is made on each load, is not extractable, and is gone on reload.

### 10.4 Every key and secret in one place

| Name | Lives in | Made by | Secret? | Used for | Rotation |
|---|---|---|---|---|---|
| EarnDuel signing keys (Ed25519), one per purpose: `ED_LAUNCH_KEY` (`launch-…`), `ED_ASSERT_KEY` (`assert-…`), `ED_CONTROL_KEY` (`control-…`) | our server | us (to make: the old single key `t1Ym7pPEfSQ0jAZf` is retired) | private halves **yes**, public halves published at `/v1/launch/jwks.json` | launch tokens · the client assertion at the token step · signed control calls (each key only its own) | per key: `{"keys":[new,old]}`, the first signs, both published; announce the new key id to NectarFi (90 days) |
| NectarFi signing key, `ARENA_SIGNING_KEY` + id | Fly (their server) | NectarFi | private half **yes**, public half at `/arena/v1/.well-known/arena-jwks.json` | the events they send us | their `ARENA_SIGNING_PREVIOUS_KEYS` |
| OAuth client id | both sides' settings | NectarFi | no | names EarnDuel as a partner; `iss` and `sub` of our client assertion | stable |
| Account secret | Fly only | NectarFi | **yes** | the anonymous player id | **do not change** |
| IP allow-list (our outbound addresses) | their `ARENA_PARTNER_NETWORKS_EARNDUEL` | us → NectarFi | no | every call we make to them and the token exchange | whenever the proxy's address changes (it is a fixed server: rarely) |
| Launch token | in transit | us, per seat, per load | single use, 120 s | the seat's session | each load |
| Seat session and `sessionRef` | in the page's memory | NectarFi | yes, never stored | the widget's trading calls | refreshed at about 20 minutes |
| `Arena-Proof` key (P-256) | in the page's memory | the NectarFi widget | yes, never stored | signing each write | each page load |
| Public addresses (their JWKS, our JWKS, our events address, the redirect address) | both sides' settings | us / NectarFi | no | trust and routing | change on both sides together |

### 10.5 EarnDuel's own settings to fill in (Render, nothing on Vercel)

| Setting | Value | Secret? | When |
|---|---|---|---|
| `ED_LAUNCH_KEY`, `ED_ASSERT_KEY`, `ED_CONTROL_KEY` | three new keys (replace `EARNDUEL_SIGNING_KEYS`) | **yes** | to do before launch |
| `VENUE_NECTARFI_URL` | `https://arena-api.nectarfi.finance` (exactly their `ARENA_PUBLIC_BASE_URL`) | no | after the build |
| `VENUE_NECTARFI_PUBLIC_URL` | `https://arena.nectarfi.finance` | no | after the build |
| `VENUE_NECTARFI_WIDGET_PATH` | `/earnduel` (the default) | no | after the build |
| `VENUE_NECTARFI_CLIENT_ID` (new) | the id NectarFi gives us | no | after the build |
| `VENUE_NECTARFI_JWKS_URL` (new) | `https://arena-api.nectarfi.finance/arena/v1/.well-known/arena-jwks.json` | no | after the build |
| `VENUE_NECTARFI_AUTHORIZE_URL` (new) | `https://arena.nectarfi.finance/link` | no | after the build |
| `VENUE_NECTARFI_REDIRECT_URI` (new) | `https://earnduel.superteam.ng/link/nectarfi` | no | after the build |
| `VENUE_NECTARFI_SECRET` | no longer used for NectarFi (HMAC is replaced by the signatures above) | | |
| `ED_ONE_SERVER` | `1` | no | now |
| An always-on instance | not a setting: a plan | | before any contest |

### 10.6 The user story, step by step, with what must be in place

| Story step | What happens | Keys and settings it needs |
|---|---|---|
| Invite, then "Link NectarFi account" | our server builds the authorize address | `VENUE_NECTARFI_AUTHORIZE_URL`, `VENUE_NECTARFI_CLIENT_ID`, `VENUE_NECTARFI_REDIRECT_URI` (must equal their registered address) |
| Popup, sign in, consent | the player is on NectarFi's page, never ours | their `/link`; Privy and captcha public settings; `ARENA_ALLOWED_ORIGINS` |
| Back to us, code exchanged | our server calls `/oauth/token` | our signing key (client assertion), client id, our IP in their allow-list, their JWKS not needed yet |
| Seat account made | signed `PUT contests` and `POST accounts` | our signing key, their API address (identical to their base URL), idempotency keys |
| Doors, ready, let in | EarnDuel's own flow | nothing from NectarFi |
| The bell | signed `PUT …/trading open` | as above |
| The iframe loads | VCP handshake, launch | our signing key (launch token), their `/earnduel` page and its headers, `Arena-Proof` key made in the page |
| Trading | the page talks to their API only | their session settings; their `ARENA_ALLOWED_ORIGINS` |
| Events arrive | NectarFi's server posts signed events to us | their signing key; our `VENUE_NECTARFI_JWKS_URL`; our events address in their settings; our server awake (5 s timeout) |
| Leaderboard, stage | our server folds the events | nothing further |
| End | signed `flatten` and `close`; final events | as above |

### 10.7 Keeping it running

- **Always-on server.** Their delivery gives up after 5 seconds and retries for 24 hours; a sleeping Render instance means late
  boards and a pile of retries. Use an always-on instance and `ED_ONE_SERVER=1`.
- **Rotating our keys:** per purpose, set `ED_<PURPOSE>_KEY` to `{"keys":[new,old]}` (the first signs; every key stays published), tell NectarFi the
  new key id and date, remove the old one after its tokens have expired (a launch token lives 2 minutes, a client assertion 5). Every 90 days.
- **Rotating theirs:** they publish the new key, keep the old in `ARENA_SIGNING_PREVIOUS_KEYS` for 7 days; we cache their key set
  and refetch when we meet an unknown `kid`.
- **Never change** their `ARENA_PARTNER_EARNDUEL_ACCOUNT_SECRET`, or the player ids change and every link breaks.
- **Their switches:** `partner_enabled` (off until the sandbox test), `partner_events_paused` (events queue, none are lost).
- **If a key leaks:** remove it from the list (ours) or rotate it (theirs) at once; a launch token is single use and short, so the
  window is small.
