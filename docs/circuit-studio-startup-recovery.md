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

All five workspace packages with test scripts were run. The run covered 319
tests: 313 passed and 6 failed.

| Package | Result | Failure |
| --- | --- | --- |
| `@workspace/circuit-studio` | 157 passed, 1 failed (158 total) | `circuit-builder-repair-session.test.ts` expects “interrupted by a page refresh”; the current value is “Oops response got interrupted”. |
| `@workspace/api-server` | 96 passed, 3 failed (99 total) | One Node test cannot resolve an extensionless generated Zod import; two response tests disagree about the empty `conversationSummary` field. |
| `@workspace/circuit-document` | 44 passed, 2 failed (46 total) | Both failures cannot read the missing `artifacts/circuit-studio/public/circuit-draw.js` test bundle. |
| `@workspace/circuit-draw` | 3 passed, 0 failed | — |
| `@workspace/circuit-spec-generator` | 13 passed, 0 failed | — |

The test failures were reported without changing application behavior. The
workspace-wide command stopped on `circuit-document`; app and API tests were
then run directly, and the two passing engine suites were confirmed directly.
