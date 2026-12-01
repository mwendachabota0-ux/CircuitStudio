# CircuitStudio startup recovery

## Request

CircuitStudio's web artifact failed to run.

## Cause and recovery

The configured web workflow could not find Vite, and the shared API workflow
could not find esbuild. The workspace had no installed package links, while its
pnpm lockfile was present and current. No application source change was needed.

Run `pnpm install --frozen-lockfile` from the workspace root to restore the
locked dependencies. Restart `artifacts/circuit-studio: web` and
`artifacts/api-server: API Server` after installation.

## Verification

- The CircuitStudio landing page returned HTTP 200 and rendered in the preview.
- `GET /api/healthz` returned HTTP 200 with `{"status":"ok"}`.
- Both relevant workflows started and remained running.
- The signed-in workbench was not visually verified because the preview browser
  has no signed-in session.
- The leaf-only CircuitStudio typecheck is not a reliable workspace check. The
  canonical `pnpm run typecheck` currently stops on errors in the independent
  circuit-ai-tools project before checking the artifacts. No typecheck source
  fixes were made as part of this startup recovery.

## Current status

The web preview and API health endpoint are responding. If dependencies are
missing again, restore them from the lockfile before changing app code. The
unrelated workspace typecheck failures remain separate follow-up work.

## Test run — 2026-12-01

The initial run covered five packages and 319 tests: 313 passed and 6 failed.

| Package | Result | Failure |
| --- | --- | --- |
| `@workspace/circuit-studio` | Initially 157/158 passed | Refresh recovery returned vague interruption copy. |
| `@workspace/api-server` | Initially 96/99 passed | Node couldn't load the Zod package barrel; empty summaries were serialized instead of omitted. |
| `@workspace/circuit-document` | Initially 44/46 passed | Test setup depended on a missing generated `circuit-draw.js` bundle. |
| `@workspace/circuit-draw` | 3 passed, 0 failed | — |
| `@workspace/circuit-spec-generator` | 13 passed, 0 failed | — |

## Failure fixes and final verification

- Refresh recovery now says the response was interrupted by a page refresh.
- Empty conversation summaries are omitted; non-empty summaries and fallbacks
  remain preserved.
- The API imports its checkpoint schema through an explicit package subpath so
  Node's TypeScript-stripping test runner does not load the extensionless barrel.
- Circuit-document tests now use the shared `@workspace/circuit-draw` package
  directly instead of an obsolete generated browser bundle.
- No test assertions were changed. All five suites now pass: 158 CircuitStudio,
  100 API, 65 circuit-document, 3 circuit-draw, and 13 circuit-spec-generator
  tests (339 total).
