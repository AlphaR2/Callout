# The Reference Venue

A paper-money trading venue that behaves like a real partner, run as its own service. EarnDuel tests every show against it; a venue
(NectarFi first) can read it as a working example of what the integration needs. Design: `docs/VENUES.md`; the partner brief:
`docs/venues/nectarfi-integration.html`; the plan and checklist: `docs/venues/BUILD-PLAN.md`.

```bash
npm run venue                      # http://localhost:4175 (widget /widget, back office /admin)
scripts/start.sh                   # starts it with the app
node scripts/venue-check.mjs       # walks the integration against the running app
```

- `engine.mjs`: markets (SOL-PERP, BTC-PERP, JUP/USDC), a price process, an order book, orders (market, limit, take-profit, stop), margin, fees, positions.
- `server.mjs`: EarnDuel's control API (`/api/earnduel/v1/contests/…`: register, make a seat's account, trading state, flatten, close, announce, pull events), the widget's session API and stream, and event delivery to EarnDuel with retries.
- `widget.html`: the trading app that runs in the iframe (own brand; speaks VCP 1.0 to the page that embeds it: hello/ready, the contest clock, announcements).
- `admin.html`: the venue's back office, with a "break it" panel (hold events, pretend to be down, send twice, send out of order, drop fills).

Paper money, no sign-in and, locally, no signing. Set `VENUE_REFERENCE_SECRET` (here and on EarnDuel) and every event is HMAC-signed; a
deployment requires it. Environment: `EARNDUEL_URL` (where events go), `VENUE_PORT`, `ED_FRAME_ANCESTORS` (who may frame the widget).
