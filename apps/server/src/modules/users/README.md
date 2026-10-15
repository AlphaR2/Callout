# users

People: signing in, sessions, profiles and handles, public profiles, follows, interests, pictures, share cards, the rooms
a person hosted or played, keeping a result, export and delete. A person outlives every room, so this is apart from `rooms`: a room only holds their id (`host`, a pass's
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
- `profiles.ts`: what others see: the public profile (a private one is cut down to handle, picture and tier; the owner
  sees all of theirs), follows (120 an hour each), interests (`user_tags`, up to five from `TAGS` in
  `packages/contract/src/profiles.ts`), the picture, the badges an operator gives.
  - The picture is checked (`sharp`: JPEG, PNG or WebP, at least 64 px, at most 24 megapixels), turned upright, cropped
    square, shrunk to 256 px WebP and kept in the `avatars` table (no storage service needed, so it works locally);
    `users.image` points at `<ED_AUTH_URL>/v1/avatars/<id>?v=<time>`, served immutable.
  - `card.ts`: the share card (1200×630, 1080×1920) drawn with the pass's kit (`mail/passcard.ts` exports it). Only what
    the profile shows a stranger.
- `profile-routes.ts`: `GET /v1/users/:handle`, `POST /v1/users/:handle/follow|unfollow`, `POST /v1/me/avatar`,
  `POST /v1/me/avatar/remove`, `GET /v1/avatars/:id`, `GET /v1/users/:handle/card.png`. The admin's
  `POST /v1/admin/badges` is in `modules/admin`.
- `people.ts`: the people routes (`packages/contract/src/people.ts`): `GET /v1/me`, `PATCH /v1/me/profile`,
  `GET /v1/handles/:handle`, `GET /v1/me/rooms`, `POST /v1/me/rooms/claim`, `GET /v1/me/export`, `POST /v1/me/delete`,
  `POST /v1/invites/:token/keep`. `profiles.callouts` (connections / anyone / off) says who may call a person out.

## Depends on

`mail` (the sign-in email, `mail/signin-email.ts`; the card kit), `rooms` (linking a pass, moving a room to its claimer),
`scoring` (a profile's standing and badges; the board reads follows and interests from these tables),
`packages/contract`, `better-auth`.

## Settings

`BETTER_AUTH_SECRET`, `ED_AUTH_URL`, `ED_COOKIE_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`ED_SIGNIN_PER_HOUR`, `ED_ANON_HOSTS` (local runs only). See `docs/DEPLOY.md`, "Sign-in".

## Tests

`apps/server/test/users.test.ts`, `apps/server/test/profiles.test.ts`

## Notes

- The routes under `/v1/auth/*` are Better Auth's. The web app's calls to them are declared as `authContract` in
  `packages/contract/src/people.ts`; the server does not register that contract (Better Auth answers it).
- Better Auth runs the code email as a background task and drops its errors: a failed send is logged, and a server
  with no email refuses a code up front (503 `email_not_sent`).
- Hosting needs a signed-in person with a handle, 18+ and the terms (`ready`). Locally `ED_ANON_HOSTS=1` lets an
  anonymous browser host (the simulation); production refuses that setting.
- A room changes account only by a claim with its host token, and only before the doors or after the end (an open
  console holds the old host token).
- Deleting an account removes the user, sign-ins, sessions, profile, picture, interests, follows, results and room links
  (the scores are rebuilt without it); the rooms keep the id, which leads
  nowhere after.
