# venues

The partner venues (NectarFi, the reference venue): registry, control calls, the OAuth link, signed events and launch tokens.

## Files

- `service.ts`: `venueService`: registry, `call()`, link (popup, PKCE), `authenticateSigned`, ingest, the board, drawdown.
- `httpsig.ts`: RFC 9421 HTTP message signatures (Ed25519).
- `launch.ts`: our three Ed25519 keys (launch, assert, control), launch tokens and the JWKS we publish.
- `fold.ts`: the venue's events folded into P&L, exposure, the trade tape and the rank (pure functions).

## Depends on

`rooms` (room facts).

## Settings

`VENUE_NECTARFI_*`, `VENUE_REFERENCE_*`, `ED_LAUNCH_KEY`, `ED_ASSERT_KEY`, `ED_CONTROL_KEY` (one signing key per purpose), `ED_PUBLIC_API_URL`, `ED_ALLOW_UNSIGNED_VENUES`.

## Tests

`venue.test.ts`, `httpsig.test.ts`.

## Notes

Protocol and integration notes: `docs/venues/` (vcp-1.0.md, nectarfi-integration.md). The venue's own screen is `apps/web/src/components/guest/venue/`.
