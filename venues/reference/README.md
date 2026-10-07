# The test venue (reference)

A paper-money trading venue that behaves like a real partner, run as its own service. EarnDuel's venue support (M6) is
built and tested against it; a partner (NectarFi first) can read it as a working example. The protocol is
`docs/venues/vcp-1.0.md`; the event schema `docs/venues/events.schema.json`.

```bash
pnpm --filter @earnduel/venue-reference dev     # http://localhost:4175 (widget /widget, back office /admin)
pnpm --filter @earnduel/venue-reference test
```

- `engine.mjs`: markets (SOL-PERP, BTC-PERP, JUP/USDC), a price process, an order book, orders, margin, fees, positions.
- `server.mjs`: EarnDuel's control API (`/api/earnduel/v1/contests/…`), the widget's session API and stream, and event
  delivery to EarnDuel with retries.
- `widget.html`: the trading app that runs in the iframe. `admin.html`: the back office, with a "break it" panel.

Paper money, no sign-in and, locally, no signing. Set `VENUE_REFERENCE_SECRET` (here and on the server) and every event
is HMAC-signed; a production server requires it. Environment: `EARNDUEL_URL` (where events go, default
`http://localhost:4000`), `VENUE_PORT`, `ED_FRAME_ANCESTORS` (who may frame the widget), `VENUE_STATE_FILE`.

Carried over unchanged from the V7 repo (tag `v7-final`) apart from paths; M6 upgrades it to VCP 1.0 signing (RFC 9421).
