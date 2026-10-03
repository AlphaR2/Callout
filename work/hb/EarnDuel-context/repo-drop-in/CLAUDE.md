# EarnDuel: working rules for this repo

Copy this file to the repo root as `CLAUDE.md` (or `AGENTS.md` for other agents) so every coding session starts with these rules. The full design context lives in `docs/earnduel/`.

## Sources of truth

- **Look, words and behaviour:** `docs/earnduel/` (the handbook export) and Figma file `0y5FgDAx9wrAQNGT4j7PGC`.
- **Data, auth, payments and business logic:** the existing code. If the design asks for something the backend doesn't do, log it in `docs/earnduel/GAP-MAP.md` and ask before changing behaviour.
- **Precedence:** newer entries in `docs/earnduel/handbook/09-decisions.md` override older ones. Only build inventory items marked **Current**.

## Always

- Use the design tokens (`docs/earnduel/design/tokens.css` / `tokens.json`); never hard-code brand values.
- Follow `docs/earnduel/rules/house-rules.md`:
  - money rules
  - red and green for money only
  - volt under 5% of a screen
  - rank by EarnDuel Score
  - drawdown shown next to return
  - money values never count up
  - one hero animation at a time
  - reduced motion becomes a 120 ms fade
- Use glossary words on screen, keep market verbs literal, and write "creators", not "influencers".
- Build desktop and mobile from their own Figma frames.
- Put new UI behind the `earnduel_v2` flag until it reaches parity, and keep the old UI working.
- Before building a screen, open its Figma node (Figma MCP `get_design_context` / `get_screenshot`) and compare the result against it.

## Never

- Delete existing features, routes, migrations or data without asking.
- Rename existing API fields, endpoints or events to match the design; record the mapping in GAP-MAP instead.
- Build anything marked Superseded or Deprecated.

## After each change

- Update the GAP-MAP.md statuses and add a line to `docs/earnduel/MERGE-LOG.md`.
- Run the existing tests; add tests for new logic.
