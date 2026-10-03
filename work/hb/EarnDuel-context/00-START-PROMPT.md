# Start prompt: merge the EarnDuel design into the existing app

Paste everything below the line into your coding agent (Claude Code, Cursor, etc.) from the root of the existing app's repo. Put this whole `EarnDuel-context/` folder at `docs/earnduel/` in the repo first. Fill in the three `[brackets]`.

---

You are merging a finished product design into an app that already exists. The design is the source of truth for **how things look, read and behave**. The existing app is the source of truth for **what already works**: its data, auth, APIs, payments and business logic. Your job is to make the existing app look and behave like the design without breaking anything that works today.

**The app:** [one line: what the app is and who uses it today]
**Stack:** [e.g. Next.js 14 + Tailwind + Supabase, or "find out"]
**What matters most first:** [e.g. "spectator watch + copy flow", or "follow the default order in the merge plan"]

## Read these first, in this order

All paths are under `docs/earnduel/`.

1. `README.md`: what is in this folder.
2. `rules/house-rules.md`: the non-negotiables. Every screen you touch must pass these.
3. `handbook/01-overview.md`: what EarnDuel is, roles, how a show works.
4. `handbook/02-design-system.md`, `design/tokens.json` and `design/tokens.css`: colours, type, space, radius, motion.
5. `handbook/04-glossary.md`: the words to use on screen (fight-night lexicon; market verbs stay literal).
6. `handbook/05-how-it-works.md`: every flow and its states.
7. `handbook/07-build-spec.md`, `spec/schemas.ts`, `spec/api-endpoints.csv` and `spec/realtime-events.csv`: the proposed data contract.
8. `handbook/06-design-inventory.md` and `design/figma-index.csv`: every Figma frame and component, with node IDs and status.
9. `MERGE-PLAN.md`: the phases you will follow.
10. `handbook/09-decisions.md`: why things are the way they are. **Newer decisions override older ones.**

Only build items marked **Current** in the inventory. **Superseded** and **Deprecated** items are history; never build them.

## Figma

The file key is `0y5FgDAx9wrAQNGT4j7PGC`. Every inventory row has a node ID; the URL is `https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=<id with : replaced by ->`.

If you have the Figma MCP server, call `get_design_context` or `get_screenshot` with that file key and node ID before building each screen or component, and compare your result against the screenshot. If you don't have Figma access, work from the handbook and ask me for screenshots of the specific frames you need.

## How to work

**Phase 0: audit. Change nothing yet.**

1. Map the existing app:
   - stack, routes and screens
   - component library and styling approach
   - data models, API routes, realtime setup
   - auth and roles
   - payments
   - tests and how to run them
2. Write `docs/earnduel/GAP-MAP.md`. It has one table per area: tokens, components, screens, flows, schemas, endpoints and events. Each row takes one design item from the inventory or spec and gives:
   - the existing file or module it maps to
   - its status: **Exists**, **Partial**, **Missing**, or **Conflict** (existing behaviour disagrees with the design)
   - the proposed action
3. List every **Conflict** separately at the top, with your recommendation.
4. Propose names: where the design's proposed names (endpoints, fields, events) differ from existing ones, **keep the existing names** and record the mapping in GAP-MAP.
5. Stop and show me GAP-MAP.md. Wait for my approval before phase 1.

**Phase 1 onward:** follow `MERGE-PLAN.md`, one phase per branch or PR.
- Keep each PR small enough to review: one area, with screenshots of the before and after.
- Put new screens behind a feature flag (`earnduel_v2` or the app's existing flag system) until they reach parity. The old UI must keep working until I switch the flag.

## Rules while merging

- **Tokens first.** Never hard-code a hex value, font size, spacing value or duration that exists as a token. Add `tokens.css` (or map `tokens.json` into the existing theme, e.g. a Tailwind config) before touching screens.
- **Reuse before you build.** If the app has a Button, restyle it to the Button spec rather than adding a second one.
- **Don't change backend behaviour to match a picture.** If a screen needs data the backend doesn't have, add it to GAP-MAP as Missing and ask.
- **Money rules are product rules, not styling:**
  - copiers fill in the same pooled order at the same price
  - rank by EarnDuel Score, never P&L
  - drawdown always shows next to return
  - money values never count up

  If the existing logic breaks any of these, flag it as a Conflict. Don't quietly work around it.
- **Copy:** use the glossary words on screen. Write "creators", not "influencers". The marketing lines are in `rules/messaging.md`; use them exactly.
- **Accessibility:**
  - text contrast of 4.5:1 or more
  - visible focus states
  - honour `prefers-reduced-motion`: every preset becomes a 120 ms fade
  - touch targets of 44 px or more on mobile
- **Responsive:** each screen has desktop and mobile frames in Figma. Build both, not a squashed desktop.
- **Never delete** existing features, routes or data without asking me.
- **Keep it in step:** when you finish a phase, update GAP-MAP.md statuses and add a short entry to `docs/earnduel/MERGE-LOG.md` covering what changed, what's left, and any decisions.

## Definition of done, per screen

- It matches the Figma frame at desktop and mobile widths. Compare against the screenshot and list any intended differences.
- Only tokens are used; there are no stray hex values.
- It runs on real data from the existing backend (or clearly marked mocks, where GAP-MAP says the data is Missing).
- Loading, empty, error and permission states exist.
- House rules pass: go through `rules/house-rules.md`.
- Existing tests pass, and new logic has tests.

Start with phase 0 now.
