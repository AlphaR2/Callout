# storage

Cloudflare R2: the public address of the live stream and signed download links for recordings. The server never uploads (Egress does).

## Files

- `r2.ts`: `storageService`.

## Depends on

Nothing of ours.

## Settings

`R2_*`.

## Tests

`broadcast.test.ts` (through a stub).

## Notes

Recordings must stay private: see docs/DEPLOY.md section 5 (WAF rule) and the lifecycle rule for `live/`.
