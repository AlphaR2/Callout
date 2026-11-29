# shares

Share links on Callout (decided 28 Nov 2026): a link shared from his share sheet opens our own page, not `callout.app`.

## What happens

1. **Making a link** (`POST /v1/shares`, signed in): his sheet shares a trade of yours, a call, or a finished bout or
   solo session of yours. The card is made here from our own records, never from what the browser says:
   - a trade (`/t/<id>`): yours only, open or closed, as it stands when shared (the price then, its profit then); a new
     link each time (docs/RULES.md rule 2, fourth exception);
   - a call (`/c/<id>`): any call (calls are public); shared again, the same link;
   - a bout or session (`/b/<id>`; `/s/` is the hosted shows' page): yours, once it is over; shared again, the same link.
2. **Reading one** (`GET /v1/shares/:id`, public): the card and who shared it (what a public profile shows: a private
   profile has no name). A call is read fresh, so its page shows how the call stands now, under the analyst's name.

The pages are the web app's `app/t`, `app/c`, `app/b` (with a preview image for X, WhatsApp and Telegram).

## Files

- `service.ts`: `createShares` (`make`, `get`).

## Depends on

The paper desk (`desk.account`), the prices, the calls (`calls.get`) and the bouts (`bouts.mine`), passed in by `app.ts`;
`social/people.ts` for what a stranger sees of a person.

## Settings

None.

## Tests

`calls.test.ts`, "share links".
