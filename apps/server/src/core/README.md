# core

The bottom layer: settings, errors, tokens, paths.

## Files

- `env.ts`: every setting the server reads, checked once at boot (zod). A new setting is added here first, then to `apps/server/.env.example`.
- `errors.ts`: `ApiError` / `fail(status, code, message)`: one error shape for every refusal.
- `crypto.ts`: room capability tokens (JWT, `ROOM_SIGNING_SECRET`) and constant-time compare.
- `paths.ts`: finds files shipped beside the code (migrations, fonts) from the package root.

## Depends on

Nothing of ours (the checker enforces it: `pnpm boundaries`).

## Settings

`ROOM_SIGNING_SECRET`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ED_AUTH_URL`, `APP_ORIGIN`, and the rest of `env.ts`.

## Tests

`api.test.ts` (tokens, errors).

## Notes

Do not import a module, `db`, `jobs`, `app` or `index` from here.
