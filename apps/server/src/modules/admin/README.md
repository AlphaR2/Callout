# admin

Operations: the operator's login and the read-only views over the server (vitals, rooms, provider health, errors).

## Files

- `auth.ts`: `adminAuth`: one operator (email + scrypt-hashed passcode), token (HS256, own secret, issuer `earnduel-admin`, 12 h), lockout after 5 failures per address and per email. `hashPasscode` is what `pnpm admin:hash` uses.
- `vitals.ts`: samples heap, rss, event-loop delay, sockets, rooms every 15 s into a ring buffer (about 6 h, in memory).
- `errors.ts`: ring buffer of recent errors (request, rejection, exception), scrubbed of tokens.
- `probes.ts`: `runProbes`: one read-only check per outside service (shared with `pnpm probe`).
- `service.ts`: `createAdminService`: what each view returns; providers are probed at most every 20 s.

## Routes (declared in `packages/contract/src/api.ts`)

`POST /v1/admin/login`, `GET /v1/admin/{overview,providers,metrics,rooms,errors}`. All but the login need the admin token; 503 when the three settings are not set.

## Depends on

`core`, `db`, `engine` (hub size), `packages/contract`.

## Settings

`ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET` (all or none), plus every provider setting (read, never printed).

## Tests

`apps/server/test/admin.test.ts`

## Notes

Read-only on purpose: actions (end a room, evict an engine, resend a pass) are a later, separate decision with an audit log.
The web side is `apps/web/src/components/admin/` and `lib/admin.ts` (the token lives in sessionStorage; a first-party cookie through a web-side proxy would be safer against script injection and is the next hardening step).
