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

## Opted-in drawing lesson save — 2026-12-01

The user reported an HTTP 502 while choosing to save a reusable drawing lesson.
The save endpoint maps Gemini generation failures to this user-facing message.
The configured key list included `GEMINI_API_KEY_1` through `_10`, but key 1
was only read from the legacy `GEMINI_API_KEY` name. Also, a Gemini 502 did not
trigger fallback to another configured key. The screenshot does not reveal
which upstream failure occurred, so the exact provider-side cause remains
unconfirmed.

The API now accepts either key-1 variable name, retries a 502 on the next
configured key, and logs only sanitized provider diagnostics for this failure
path. Earlier failed workflow restarts were also caused by old Vite and API
processes still holding their ports; those processes were stopped before
restarting the managed services.

Verification:

- The API workflow rebuilt and started successfully; the CircuitStudio and API
  workflows are both running.
- `GET /api/healthz` returns HTTP 200 with `{"status":"ok"}`.
- The signed-in AI status and lesson-save path were not exercised because the
  preview browser has no Clerk session. An unauthenticated request correctly
  returns 401.
- `pnpm --filter @workspace/api-server run typecheck` remains blocked by the
  workspace's missing/misconfigured `independent-engine` project references;
  the managed API build itself succeeded.

The exact upstream error from the user's original save is unconfirmed because
the old server did not retain that request's diagnostics. The updated build is
live in the preview; retry the existing lesson-save action to confirm the
authenticated flow. Never log circuit content, prompts, or Gemini key values.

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
