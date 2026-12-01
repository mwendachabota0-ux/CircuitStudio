# Circuit Studio

An account-gated circuit workspace for turning plain-language electronics ideas into editable schematics and useful exports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required server env: `NEON_DATABASE_URL` (preferred for the Circuit Studio Neon database; falls back to Replit-managed `DATABASE_URL`), `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and at least one numbered Gemini key (`GEMINI_API_KEY_1` through `GEMINI_API_KEY_10`). The legacy `GEMINI_API_KEY` is also accepted as key 1.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/circuit-studio/src/App.tsx` — public introduction, authenticated workbench, tutor, live review, and exports
- `artifacts/circuit-studio/public/circuit-draw.js` — schematic renderer, structure checks, and EasyEDA sheet builder
- `independent-engine/circuit-geometry/src/index.ts` — shared component catalog, required schemas, pin coordinates, and AI compatibility guide
- `docs/circuit-component-reference.md` — developer-facing component schemas, pin coordinates, and validation limits
- `docs/kicad-symbol-library.md` — KiCad source, licensing, import flow, renderer coverage, and agent rules
- `artifacts/api-server/src/routes/` — authenticated circuit generation, tutor, editor review, usage, and key selection
- `artifacts/api-server/src/lib/circuitAi.ts` — Gemini key selection/fallback and usage tracking
- `docs/circuit-studio-chat-context.md` — hidden summary and recent-message continuity for Chat mode
- `lib/api-spec/openapi.yaml` — source of truth for API contracts
- `lib/api-client-react/` — generated frontend API hooks and schemas
- `lib/db/src/schema/circuitAiUsage.ts` — per-account usage and in-flight request reservations

## Architecture decisions

- Clerk browser sessions use same-origin cookies; circuit generation verifies the session on the server.
- Circuit drafts are stored in browser local storage under a per-user key.
- Gemini is called from the API server so configured keys never reach the browser. Users select among configured key numbers; fallback changes only that account's selection.
- Keep the Neon connection string and application credentials in Replit Secrets; never store secrets in PostgreSQL.
- Gemini usage is tracked per account, but Circuit Studio imposes no app-side token cap. Gemini provider quotas and costs still apply.
- Tutor edits are validated and previewed before a user explicitly applies them to the local draft.
- Tutor images are type- and size-checked, sent directly for analysis, and never saved as files or database content.
- Chat mode sends user messages to Gemini and carries a compact per-session summary as private background context. Do not display that summary or weaken the manual Chat/Build authorization boundary.
- Applying a validated proposal returns the same conversation to Chat without clearing its history or working notes. Later Build requests receive the applied CircuitSpec as their baseline and should change only what the user asked to change.
- Visual review is one action: create the schematic image and send it to Groq without showing a preparation preview. Keep completed reports in the conversation history and visible after the proposal is applied or the page is refreshed.
- Staged proposals, including user-supplied corrections, must pass directly through CircuitDraw validation before optional image-based vision review. Structural and visual checks are not electrical correctness or safety checks.
- Appearance can be set to Light, Dark, or Follow system; the preference is saved on the current browser.
- Use KiCad's official symbol library as the broad symbol source. Keep a compact searchable index in the app and load full symbol definitions only when needed, with attribution and license terms retained.
- Preserve imported symbol pin positions and drawing geometry in each draft so a schematic stays inspectable without requiring CAD software or circuit simulation.
- Do not bulk-vendor the full upstream symbol repository. The compressed index is local; full version-pinned definitions are loaded on demand and failures must be explicit, never silently replaced with guessed symbols.

## Product

Circuit Studio helps makers and engineers draft a clear schematic before moving the design into full CAD tools such as EasyEDA or KiCad. It is for sketching and reviewing a draft, not a CAD replacement, free-placement editor, or circuit simulator. Keep source symbol pin geometry visible and avoid implying that a structural drawing check proves electrical correctness or safety.

## Workbench behavior

- After the authenticated workbench opens, it scrolls to the conversational workbench section once after 60 seconds, hiding the page heading and content above it. The scroll does not lock the page; people can navigate normally afterward. It respects reduced-motion preferences. See `docs/circuit-studio-workbench-autofocus.md` for implementation and verification status.

## Future ideas

- Make staged proposal review editable before applying, including component repositioning, rotation, and wire rerouting.
- Durable pause/resume checkpoints for complex circuit builds remain deferred; shared workload assessment and staged Groq-to-Gemini routing are implemented for both Build routes. See `docs/circuit-studio-complex-build-orchestration.md`.

## User preferences

- In Chat mode, inferred circuit intent must stay in Chat and ask permission before preparing a schematic. A direct build/draw/create request, manually selecting Build, or explicitly accepting the permission question counts as approval. Builder and working-note textareas must stay editable during every AI status, and responses must not overwrite text entered after a request starts.

## Gotchas

- `/api/ai/usage` reads both AI usage tables. After importing the project or changing the DB schema, apply development changes with `pnpm --filter @workspace/db run push`; see `docs/ai-usage-503.md` for diagnosis and production-safe steps.
- Restart `artifacts/api-server: API Server` after API source changes; its development workflow builds the server at startup.
- Gemini key 1 accepts either `GEMINI_API_KEY_1` or the legacy `GEMINI_API_KEY`; transient Gemini 502 errors retry with the next configured key. Drawing-lesson error logs include only safe provider metadata, never prompts or key values.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
