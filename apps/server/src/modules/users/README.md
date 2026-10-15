# users

People: signing in, sessions, profiles and handles, the rooms a person hosted or played, keeping a result, export and
delete. A person outlives every room, so this is apart from `rooms`: a room only holds their id (`host`, a pass's
`person`).

## Files

- `auth.ts`: Better Auth, configured: the Drizzle adapter on our tables, email codes (6 digits, 10 minutes, 5 tries,
  stored hashed) and Google; one account per address (Google joins an address that signs in by code); user ids are
  EarnDuel ids (`ed_…`); the session cookie `ed.session_token` (httpOnly, SameSite=Lax, Secure in production, shared on
  `ED_COOKIE_DOMAIN`).
- `routes.ts`: mounts Better Auth at `/v1/auth/*` with this server's limits in front (per address, and 5 codes an hour
  per email address), the caller's real address passed on, errors in the server's shape; `sessions()` reads the session
  for every other route.
- `service.ts`: profiles (made with the user), handles (unique, reserved words refused), a person's rooms
  (`room_people`), export, delete.
- `people.ts`: the people routes (`packages/contract/src/people.ts`): `GET /v1/me`, `PATCH /v1/me/profile`,
  `GET /v1/handles/:handle`, `GET /v1/me/rooms`, `POST /v1/me/rooms/claim`, `GET /v1/me/export`, `POST /v1/me/delete`,
  `POST /v1/invites/:token/keep`.

## Depends on

`mail` (the sign-in email, `mail/signin-email.ts`), `rooms` (linking a pass, moving a room to its claimer),
`packages/contract`, `better-auth`.

## Settings

`BETTER_AUTH_SECRET`, `ED_AUTH_URL`, `ED_COOKIE_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`ED_SIGNIN_PER_HOUR`, `ED_ANON_HOSTS` (local runs only). See `docs/DEPLOY.md`, "Sign-in".

## Tests

`apps/server/test/users.test.ts`

## Notes

- The routes under `/v1/auth/*` are Better Auth's. The web app's calls to them are declared as `authContract` in
  `packages/contract/src/people.ts`; the server does not register that contract (Better Auth answers it).
- Better Auth runs the code email as a background task and drops its errors: a failed send is logged, and a server
  with no email refuses a code up front (503 `email_not_sent`).
- Hosting needs a signed-in person with a handle, 18+ and the terms (`ready`). Locally `ED_ANON_HOSTS=1` lets an
  anonymous browser host (the simulation); production refuses that setting.
- A room changes account only by a claim with its host token, and only before the doors or after the end (an open
  console holds the old host token).
- Deleting an account removes the user, sign-ins, sessions, profile and room links; the rooms keep the id, which leads
  nowhere after.
