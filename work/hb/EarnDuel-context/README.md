# EarnDuel context bundle

Exported 28 September 2026 from the EarnDuel handbook and the Figma file `0y5FgDAx9wrAQNGT4j7PGC`.

This is the complete design context for EarnDuel: product, design system, flows, data contract, every Figma frame with its node ID, messaging and decisions. Use it as a knowledge base (RAG) for any assistant, and as the brief for merging the design into the existing app.

## Start here

| If you want to… | Open |
|---|---|
| Merge the design into the existing app | `00-START-PROMPT.md` → paste it into your coding agent |
| See the phases and the Figma nodes per phase | `MERGE-PLAN.md` |
| Know the rules nobody may break | `rules/house-rules.md` |
| Use the marketing lines correctly | `rules/messaging.md` |
| Upload everything to a knowledge base as one file | `EarnDuel-ALL-IN-ONE.md` |
| Browse the original handbook | `handbook/earnduel-handbook.html` (open it in a browser) |

## Folder map

```
EarnDuel-context/
├── 00-START-PROMPT.md          Start prompt for the coding agent (fill in 3 brackets)
├── MERGE-PLAN.md               Phases 0–9, Figma nodes, definition of done
├── README.md                   This file
├── EarnDuel-ALL-IN-ONE.md      Everything below in one file, for RAG uploads
├── rules/
│   ├── house-rules.md          Product, visual, motion, broadcast and copy rules
│   └── messaging.md            Promise, offer and supporting lines, and where they go
├── handbook/
│   ├── 01-overview.md          What EarnDuel is, roles, how a show works
│   ├── 02-design-system.md     Mark, colour, type, space, motion, components, lexicon
│   ├── 03-thumbnails.md        Thumbnail language, archetypes, formats, automation
│   ├── 04-glossary.md          Every term in one line
│   ├── 05-how-it-works.md      Every flow with its states and steps
│   ├── 06-design-inventory.md  Every Figma frame and component: node, status, purpose
│   ├── 07-build-spec.md        Services, state machines, REST API, events, widgets
│   ├── 08-pitch.md             Pitch, message house, framing analysis, sources
│   ├── 09-decisions.md         Decisions log, newest first (newer wins)
│   └── earnduel-handbook.html  The interactive handbook, offline
├── design/
│   ├── tokens.json             Colour, space, radius, type and motion tokens
│   ├── tokens.css              The same tokens as CSS variables and type classes
│   └── figma-index.csv         Every Figma node with status and direct URL
├── spec/
│   ├── schemas.ts              Proposed TypeScript data models
│   ├── api-endpoints.csv       Proposed REST endpoints
│   └── realtime-events.csv     Proposed WebSocket events
└── repo-drop-in/
    └── CLAUDE.md               Copy to the app repo root; persistent rules for coding agents
```

## How to merge into the existing app

1. Copy this folder into the app repo as `docs/earnduel/`.
2. Copy `repo-drop-in/CLAUDE.md` to the repo root, or merge it into an existing `CLAUDE.md` / `AGENTS.md`.
3. Give your coding agent Figma access (the Figma MCP server) so it can open frames by node ID.
4. Paste `00-START-PROMPT.md` into the agent. It audits first, writes `GAP-MAP.md`, and stops for your approval before changing code.

## Important

- **The existing app wins on data and logic.** The API and schema here are a proposed contract; where the app already has an equivalent, map to it rather than replacing it.
- **Only "Current" inventory items get built.** "Superseded" and "Deprecated" rows are kept for history.
- **Images aren't included.** Designs live in Figma; every reference carries a node ID and link. Export frames from Figma if your knowledge base needs pictures.
- **Keep it fresh.** If the Figma file changes, re-export this bundle so the two stay in step.
