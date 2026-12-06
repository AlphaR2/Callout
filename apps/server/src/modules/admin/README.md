# admin

The admin console: the admins' login and accounts, a rich read of all of EarnDuel (home with what needs attention and the
growth goal, growth and engagement, rooms, battles, broadcasts, callouts, people, moderation, health, audit), a narrow set of
safe changes, and shareable trading-pass cards made from the real numbers. Every change is written to the audit list with who
did it and why. Rooms run themselves: the controls over a live show are emergency-only.

## Who is an admin

- **The super admin** is the server settings: `ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET` (all three, or the
  area is off). Always role `super`; the database can never lock them out; their passcode changes only in the settings.
- **Added admins** are invited by a super admin (`admin_accounts`): an email, a role (`super` or `admin`), and a passcode they
  set themselves from the invite link (only its scrypt hash is kept; the invite's SHA-256 too, with a 48-hour expiry).
- **Roles:** `super` (everything, the emergency controls, managing admins), `admin` (sees everything, makes the safe changes),
  `analyst` (sees everything and makes cards, changes nothing). Handlers check `auth.need(who, 'super')` and `auth.needAct(who)`;
  the web hides what a role may not do (`me.can`), the server refuses it anyway.

## Files

- `auth.ts`: `adminAuth`: login (the super admin from the settings, then `admin_accounts`; always one scrypt check, so a
  wrong email costs the same as a wrong passcode), the token (HS256, own secret, issuer `earnduel-admin`, 12 h, with the
  account's session stamp `sv`), `require()` (reads the account again, cached a few seconds: a disabled, reset, demoted or
  removed admin is refused on the next request), lockout after 5 failures per address and per email. `hashPasscode` is what
  `pnpm admin:hash` uses.
- `accounts.ts`: the added admins: invite, accept, role, disable, enable, reset, end sessions, remove, change passcode.
- `people.ts`: the directory (newest first, filters, search by handle, name or exact email; emails masked) and one person's
  sheet: profile, record, follows, callouts, reports, broadcast usage and limit, recent rooms, notes, their audit trail.
- `stats.ts`: today's numbers and the growth goal, as counts over indexed columns. The goal itself is `goals.ts` (a constant: change it there).
- `growth.ts`: people over time, active people (from `active_days`), sources and referrals (`profiles.signup_source`,
  `invited_by`), the funnel, weekly retention, visits (`site_hits`), engagement. Aggregates, cached a minute.
- `cards.ts`: the trading-pass cards (resvg, the pass's fonts and colours): milestone, week, top trader (public profiles only),
  press snapshot. Refuses when a figure is missing and never draws a target; the QR and caption carry `?src=card-<kind>`.
- `callouts.ts`: the callouts list.
- `bouts.ts`: the bouts and solo sessions list.
- `hides.ts`: shows taken off the public Live lists (`live_hides`); `social/upcoming.ts` and `social/callouts.ts` leave them out.
- `coins.ts`: the coin books, read only: flows, circulation, largest balances, wallets against their ledger, the 10B check
  (`supply`: wallets + system accounts + games' accounts = 10,000,000,000, and every account equal to its ledger), the
  daily-bonus watch, one person's ledger, the CSV export, and the Token tab (`token`, in the same `GET /v1/admin/coins`
  answer: the supply split, paid out against fees and burned, the coin index and its last 30 days, the holders' spread,
  the pools and this week's top-ups, book value at 1,000 coins = $1). Admin only: nothing of it is shown to users. The
  figures come from `points/books.ts`; the daily snapshots are `coin_days`, the weekly top-ups `coin_weeks`.
- `csv.ts`: how an export is written: quoting, formula-safe cells, batches, a row cap, the day range.
- `shared-address.ts`: accounts that made bouts from one address (only its hash is kept: `bout_players.ip`).
- `season.ts`: Callout's season, how its points spread, the season board, and who is off the boards (`board_exclusions`, read
  by `points/service.ts` and `scoring/service.ts` through every board).
- `duplicates.ts`: accounts that made bouts from one address, those that stake together first.
- `vitals.ts`: samples heap, rss, event-loop delay, sockets, rooms every 15 s into a ring buffer (about 6 h, in memory), and keeps one a minute in the database.
- `errors.ts`: ring buffer of recent errors (request, rejection, exception), scrubbed of tokens.
- `probes.ts`: `runProbes`: one read-only check per outside service (shared with `pnpm probe`).
- `service.ts`: `createAdminService`: every view and action; actions go through `act`, which writes to `admin_audit`.
- `routes.ts`: the handlers.

## Routes

Declared in `packages/contract/src/api.ts` (login, views, room actions), `admin.ts` (admins, people, grants, broadcasts),
`profiles.ts` (badges) and `social.ts` (reports). All but the login and `POST /v1/admin/invite/accept` need the admin token;
503 when the three settings are not set. The web app reaches them through its same-origin proxy
(`apps/web/src/app/api/admin/[...path]/route.ts`), which forwards only the paths in `apps/web/src/lib/admin-paths.ts`
(`apps/web/test/admin-paths.test.ts` checks every contract path is there).

## What an admin can do

| Kind                     | What                                                                                                                                                                                                                                                       | Who              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Read (rich)              | home, growth, engagement, rooms, battles, broadcasts, callouts, people, moderation, health, audit, coins, season, shared addresses, the guide                                                                                                              | every role       |
| Cards                    | make and preview; a download (saving to post) is audited (`card.make`)                                                                                                                                                                                     | every role       |
| Exports                  | the coin ledger as CSV (`coins.export`), at most 50,000 rows                                                                                                                                                                                               | `admin`, `super` |
| Safe, reversible changes | broadcast access and the monthly limit (`limit.broadcast`), badges, settle reports, void or restore a result, resend a pass email, hide a show from Live (`show.hide`, `show.unhide`), notes (`note.add`), reveal an email (`email.reveal`, with a reason) | `admin`, `super` |
| Boards                   | take someone off the public boards or put them back (`board.exclude`, `board.include`), recompute the stored boards (`board.recompute`)                                                                                                                    | `super` only     |
| Emergency (a live show)  | end a room, evict an engine, stop a broadcast: a typed reason of 10+ characters, audited as `*.emergency`                                                                                                                                                  | `super` only     |
| Admins                   | invite, role, disable or enable, reset passcode, end sessions, remove                                                                                                                                                                                      | `super` only     |

The monthly broadcast limit: `user_grants.limit_min` per person, else `ED_BROADCAST_MONTHLY_MIN` (0: none). It is checked where
access is checked (`video/broadcast.ts`, at the start); a broadcast already on air is never cut off.

Growth data is ours and aggregate: `profiles.signup_source` / `invited_by` (told once by the browser after sign-in,
`POST /v1/me/attribution`), `active_days` (one row per person per day, written from the session check), `site_hits` (counters per
day, page kind and source: `POST /v1/hit`, no cookie, no address, a fixed list of page kinds). The privacy page says so.

Not built yet (candidates): two-factor sign-in for admins, suspending or deleting an account, paid tiers that give grants,
editing a room, an announcement banner, feature switches, a rollup table for very large tables.

## Depends on

`core`, `db`, `engine` (hub size), `users` (grants), `video` (broadcasts), `mail` (invites), `packages/contract`.

## Settings

`ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET` (all or none), plus every provider setting (read, never
printed). `ED_BROADCAST_ACCESS` (users/grants.ts) decides whether broadcasting needs a grant; `ED_BROADCAST_MONTHLY_MIN` the default monthly
limit. The growth goal is a constant in `goals.ts`, not a setting.

## Tests

`apps/server/test/admin.test.ts`, `admin-accounts.test.ts`, `admin-console.test.ts` (roles, emergency, limit, people, attention),
`admin-growth.test.ts`, `admin-cards.test.ts`, `admin-hide.test.ts`,
`admin-coins.test.ts`, `coin-accounts.test.ts` (the 10B, the Token figures), `admin-season.test.ts` (season, exclusions, shared addresses)
(`admin-helpers.ts` sets up the three roles), `broadcast-access.test.ts`; web: `admin-help.test.ts`, `admin-paths.test.ts`, `attribution.test.ts`.
