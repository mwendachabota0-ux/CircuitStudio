# CircuitStudio Circuit Engine Migration — Agent Handoff

**Updated:** 2026-11-30  
**Purpose:** Historical record of how CircuitDraw and the CircuitSpec review loop were integrated into CircuitStudio.

**Status:** The standalone CircuitDraw Playground and its duplicate API service have been retired. The reusable renderer and geometry packages remain part of the main app. Standalone routes and workflow details below describe the earlier setup.

## Important status

- The initial Playground generator migration and the user-specified CircuitSpec review loop are implemented.
- New CircuitSpecs are staged and remain unapplied. The drawing stays hidden until the user chooses **Ready for review**.
- That action runs CircuitDraw structural/topology checks. Blocking findings can be sent to Gemini for a new staged candidate; there is no automatic retry.
- Optional image review uses the existing shared Groq vision route and remains advisory. Applying is explicit and requires a passing structural report.
- After applying, subsequent Build edits continue the same Gemini review conversation from the applied CircuitSpec, with the existing goals and reports.
- At the time of this handoff, the main app, root API, standalone Playground API, and Playground web workflow started successfully. The standalone services have since been removed.
- At the time, HTTP probes returned 200 for the main app, root API health endpoint, and `/circuit-draw-playground/`; that standalone route no longer exists. The preview browser could not sign in, so the signed-in review UI was not verified.
- The Playground web workspace now uses Vite 8.4.0 because Replit's package firewall rejected its locked Vite 7.3.7 tarball.
- The user asked that all project work be documented going forward. Keep this handoff or the relevant project document updated as discussions, decisions, edits, and verification progress.

## Immediate next step

Run a representative signed-in flow in the main CircuitStudio app when a user session is available: stage a spec, run structural review, optionally request image review, continue with Gemini, and explicitly apply. Do not run app tests unless the user asks.

## Original goal

CircuitStudio’s main app is good at understanding a requested circuit and collecting its requirements, but the drawings it produces are often poor and do not meet the user’s expectations. The user built the standalone CircuitDraw Playground to develop a better drawing engine and wants to bring that engine into the main app.

The user’s analogy: keep the car and replace the engine. In product terms, preserve the main app’s useful request-understanding experience and interface, but replace the weak circuit-generation path behind the Build handoff. The playground’s Gemini circuit-building logic can be used without adding its chatbot panel to the main app.

The eventual goal is to replace the main app’s circuit-generation path, **without deleting reusable libraries**. The first scope is narrower: replace Build-time generation and present the Playground Gemini flow's circuit spec for copying. The user will test the copied result manually; discuss additional automation only later.

## Decisions confirmed by the user

1. A request can remain on standby while the user clarifies it. Clicking **Build** opens a confirmation; confirming the send is the explicit action that starts generation.
2. Keep the current standby state until a successful response. A failed request leaves it available for a new, manually confirmed send.
3. Keep the returned CircuitSpec copyable, but stage it for explicit review; do not reveal its preview or apply it before the user acts.
4. Run the exact CircuitDraw structural/topology checks only when the user chooses **Ready for review**. Preserve the full report and active spec when a request fails or is cancelled.
5. Allow the user to request a Gemini iteration using the full current spec, original goals, and review history. Keep every candidate staged until the user explicitly applies it.
6. Offer optional Groq image review through the existing shared route. Its findings are advisory and do not block apply.
7. After apply, keep follow-up Build requests in the same Gemini review conversation using the applied spec. Do not run the app test suite unless the user asks.
8. Preserve CircuitStudio authentication, Gemini usage accounting, mains-safety handling, the conversation UI, reusable libraries, renderer, and component data. Do not delete packages or renderer code wholesale.
9. The user wants the Playground Gemini generation behavior itself, without adding its chatbot panel to CircuitStudio.

## Current architecture findings

### CircuitStudio

- The main builder is `artifacts/circuit-studio/src/components/circuit-builder-chat.tsx`.
- In Chat mode, a build request can be saved as `standbyBuildWork`. Selecting Build releases that work. The user’s explicit mode choice is an authorization boundary.
- The original main authenticated Build endpoint is `POST /api/circuits/build-chat`, implemented in `artifacts/api-server/src/routes/circuitBuilder.ts`.
- The Playground handoff uses `POST /api/circuits/playground-build` in that same authenticated API. It uses the shared `@workspace/circuit-ai-tools` Gemini function-call loop, the Playground engine prompt and tools, and CircuitStudio's existing account-aware Gemini usage tracking. It does not run the main app's proposal staging or post-generation repair pipeline.
- That route sends a structured prompt to Gemini and expects a JSON response containing a proposal `CircuitSpec` and topology information. It includes the design brief, conversation history, current spec, component context, and other builder state. It also normalizes/checks the result and hydrates KiCad symbol data.
- The legacy main client path materializes/inspects proposals, runs existing `CircuitDraw` autofix and structural/layout checks, and coordinates repair/retry attempts. Keep those reusable functions for existing repair/history flows, but do not call them from a new Build-mode submission sent to Playground Gemini.
- `artifacts/api-server/src/routes/circuits.ts` contains a separate `/circuits/generate` route. Do not confuse it with the main Chat/Build handoff; verify which endpoint the active UI calls before changing anything.
- The main app already declares `@workspace/circuit-draw` as a dependency and calls `window.CircuitDraw` for rendering and validation. An older architecture audit describes the browser renderer in `artifacts/circuit-studio/public/circuit-draw.js`. Verify the current runtime bundle and shared-package relationship before deciding what to replace. The renderer or component libraries may already be shared with the playground.

### CircuitDraw Playground

- The playground chat API is in `independent-engine/artifacts/api-server/src/routes/chat.ts`.
- Its Gemini circuit path is `generateGeminiCircuitDraft()`. It uses `runGeminiToolLoop`, `CIRCUIT_DRAWING_TOOLS`, and `executeCircuitDrawingTool` rather than relying only on a single free-form JSON response.
- The front-end chat code is in `independent-engine/independent-engine/circuit-draw/demo/chat.ts`.
- The playground’s AI/tool loop is the intended reference for generation. The main app does **not** need to adopt a chat panel or replace its user-facing conversation UI.
- Distinguish tool calls that are part of producing one candidate from CircuitStudio’s outer app-level retry/recovery policy. The agreed first phase leaves the latter untouched.

### Drawing-quality context

The existing read-only audit at [`CircuitStudio-architecture-audit.txt`](../CircuitStudio-architecture-audit.txt) contains deeper findings and should be read before implementation. In summary, it found that the main model returns component positions and wire coordinates; the app derives connectivity from that geometry and renders the SVG. The main renderer has no general deterministic obstacle-avoiding wire router, and its `autoFix` is limited. That can make a bad layout or wire route an AI-generation problem, not necessarily a renderer bug.

The audit also warns that structural checks are not general electrical validation or simulation. Do not describe a rendered or structurally valid drawing as electrically correct, safe, certified, or simulated.

The audit was read-only and is an earlier snapshot; re-check paths and behavior against current code before editing. It previously reported 92 Circuit Studio tests and 55 API tests passing, but those results were not rerun for this handoff.

## Migration phases and current status

### Phase 0: interaction boundary — complete

The first-phase interaction is specified: keep requests on standby, prompt for consent on **Build**, then return copyable Playground-generated circuit text for manual testing.

### Phase 1: replace only the generator — complete; signed-in manual verification pending

1. Trace the current Build request/input and response/output types, plus the Playground Gemini tool-loop inputs, results, and produced spec.
2. Route an explicitly approved Build request through the Playground tool loop, without adding its chatbot panel.
3. Preserve the main app’s intent/brief/conversation handling, selected Build approval, auth and account-usage rules, symbol/component libraries, and safety constraints.
4. Keep generated output copyable and staged; the preview remains hidden until the user starts review.
5. Run CircuitDraw structural/topology checks on explicit action and preserve reports for user-approved Gemini iterations.
6. Reuse the existing optional vision-review route and require an explicit apply action. Continue applied sessions from their current spec.
7. Typecheck and relevant workflows pass. No app tests were run; signed-in UI verification remains pending.

## Latest implementation note

- The Playground response now stages a parsed CircuitSpec and saves a review session; copyable output remains available.
- **Ready for review** performs CircuitDraw checks and reveals the preview only after the candidate passes. Blocking findings can be continued with Gemini using the active spec, original brief, report, and history.
- Optional Groq image review reuses the existing `@workspace/groq-vision-review` route and keeps visual findings advisory.
- Apply remains explicit. The review session is retained after apply so later Build requests continue from the applied spec instead of opening a fresh one-shot generation.
- Errors and cancellation preserve the active spec and reports. The app test suite was intentionally not run.
- `pnpm --filter @workspace/circuit-studio run typecheck` passes. The CircuitStudio app, root API, standalone Playground API, and standalone Playground web workflow started. The Playground web workflow is on Vite 8.4.0 after the firewall blocked Vite 7.3.7.
- Main-app, API health, and standalone Playground preview routes returned HTTP 200. Signed-in interactions were not visually verified because the preview browser cannot sign in.

### Phase 2: broader retry and recovery — deferred

The requested user-approved review and iteration loop is implemented. Do not expand it into automatic retries or broader repair behavior without a new request.

### Later cleanup

After the replacement is proven, identify and remove only the obsolete main-app generation path. Retain drawing, geometry, component, KiCad-symbol, schema, and export libraries unless a specific dependency is proven obsolete and the user approves its removal.

## Evaluation guidance

For this initial phase, the user will manually copy and test the generated spec; do not gate the work on a new test or validation system. If the user later asks for a quality evaluation, use real requests and intended parts/connections to compare:

- correct component types, values, and pin-to-net connections;
- readable placement, labels, and wire routes that avoid symbol bodies;
- compatibility with current component and KiCad symbol data;
- whether the displayed spec is usable in the user's manual test.

Do not describe an untested generated spec as electrically verified or safe. Avoid duplicate live Gemini calls just to compare engines unless the user approves the usage.

## Separate playground AI-routing fix already completed

This was work on the standalone playground, not the main-app engine migration:

- The browser previously sent `/api/chat/gemini` to the main API, which returned 404.
- Playground requests now include the artifact base path and are proxied to the standalone playground API.
- On Replit, the standalone API skips local `.env` loading and reads configured keys from `process.env` (Replit Secrets); local `.env` loading remains available outside Replit.
- The playground API was rebuilt and its workflows restarted. The playground page rendered, and a safe empty-body request reached its chat handler and returned its expected validation response. No Gemini generation request was sent during that check.
- At the time of the check, Gemini secrets were configured. No Groq secret was present, so Groq chat and Groq visual review remain unavailable unless a Groq key is added.
- Relevant changed files: `independent-engine/independent-engine/circuit-draw/demo/chat.ts`, `independent-engine/independent-engine/circuit-draw/demo/groq-vision-review.ts`, `independent-engine/artifacts/api-server/src/index.ts`, and `independent-engine/artifacts/circuit-draw-playground/vite.config.ts`.
- The playground preview path is `/circuit-draw-playground/`. Workflow state can change; check current status before relying on it.

## Suggested first reads for the next agent

1. This handoff.
2. [`CircuitStudio-architecture-audit.txt`](../CircuitStudio-architecture-audit.txt), treating it as a prior snapshot.
3. `artifacts/api-server/src/routes/circuitBuilder.ts`
4. `artifacts/circuit-studio/src/components/circuit-builder-chat.tsx`
5. `artifacts/circuit-studio/src/App.tsx`
6. `independent-engine/artifacts/api-server/src/routes/chat.ts`
7. `independent-engine/independent-engine/circuit-draw/demo/chat.ts`
8. `artifacts/circuit-studio/package.json` and current renderer/library entry points.

**Handoff instruction:** The user has authorized the migration and the review loop. Make only requested changes; leave broader automatic retry or repair redesign deferred.
