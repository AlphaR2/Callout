# admin

The admin area: the admins' login and accounts, what they see (vitals, rooms, providers, errors, people, broadcasts) and
what they may do (end a room, evict an engine, resend a pass, moderate, void a result, give badges and broadcast access,
stop a broadcast, and, for a super admin, manage the admins). Every action is written to the audit list with who did it.

## Who is an admin

- **The super admin** is the server settings: `ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET` (all three, or the
  area is off). Always role `super`; the database can never lock them out; their passcode changes only in the settings.
- **Added admins** are invited by a super admin (`admin_accounts`): an email, a role (`super` or `admin`), and a passcode they
  set themselves from the invite link (only its scrypt hash is kept; the invite's SHA-256 too, with a 48-hour expiry).
- **Roles:** `super` can do everything; `admin` everything except managing admins. Handlers check with `auth.need(who, role)`.

## Files

- `auth.ts`: `adminAuth`: login (the super admin from the settings, then `admin_accounts`; always one scrypt check, so a
  wrong email costs the same as a wrong passcode), the token (HS256, own secret, issuer `earnduel-admin`, 12 h, with the
  account's session stamp `sv`), `require()` (reads the account again, cached a few seconds: a disabled, reset, demoted or
  removed admin is refused on the next request), lockout after 5 failures per address and per email. `hashPasscode` is what
  `pnpm admin:hash` uses.
- `accounts.ts`: the added admins: invite, accept, role, disable, enable, reset, end sessions, remove, change passcode.
- `people.ts`: finding people (handle, name, exact email; emails shown masked) and one person's card.
- `vitals.ts`: samples heap, rss, event-loop delay, sockets, rooms every 15 s into a ring buffer (about 6 h, in memory).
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

| Area                   | Now                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Watch the server       | overview, vitals and graphs, provider checks, recent errors                                                                                      |
| Rooms                  | list, passes (emails masked), end a room, evict an engine, resend a pass                                                                         |
| Broadcasts             | on air now, this month's recorder minutes, stop one                                                                                              |
| People                 | find by handle, name or email; card with rooms, badges and access; give or take away broadcast access (with a reason); who can broadcast; badges |
| Moderation and results | reports (dismiss, cancel a callout); void or restore a result                                                                                    |
| Admins (super only)    | invite, role, disable or enable, reset passcode, end sessions, remove                                                                            |
| Everyone               | change their own passcode; the audit list                                                                                                        |

Not built yet (candidates): two-factor sign-in for admins, suspending or deleting an account, broadcast quotas (minutes a
month), paid tiers that give grants, editing a room, an announcement banner, feature switches, audit filters and export.

## Depends on

`core`, `db`, `engine` (hub size), `users` (grants), `video` (broadcasts), `mail` (invites), `packages/contract`.

## Settings

`ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET` (all or none), plus every provider setting (read, never
printed). `ED_BROADCAST_ACCESS` (users/grants.ts) decides whether broadcasting needs a grant.

## Tests

`apps/server/test/admin.test.ts`, `admin-accounts.test.ts`, `broadcast-access.test.ts`
