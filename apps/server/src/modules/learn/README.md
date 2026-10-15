# learn

Lessons: short reads about how EarnDuel's contests work and the habits that help (what ranks you, stops, the drawdown lock,
leverage, sizing, fees and the activity rule), each ending with one question. A right answer finishes the lesson for that
person; all of them earn the **Graduate** badge (a `system` badge: the scoring engine's rebuild keeps it).

## Files

- `lessons.ts`: the content. Every statement is about how the Paper engine and the contests work today, or about trading in
  general; none promises a result. The answer key lives here and never leaves the server.
- `service.ts`: list, one lesson, answer. `routes.ts`: `GET /v1/lessons`, `GET /v1/lessons/:id` (both public),
  `POST /v1/lessons/:id/answer` (signed in). Contract: `packages/contract/src/ladder.ts`.

## Depends on

`social` (the notification), `scoring/rules.ts` (the badge's words).

## Tests

`apps/server/test/ladder.test.ts` ("lessons")

## Notes

Change a lesson's text in `lessons.ts`; keep each fact true of the engine (the 25% lock, the 75% activity rule). A new lesson
needs an id of lower-case letters, digits and `-`, and the Graduate badge will then need it too.
