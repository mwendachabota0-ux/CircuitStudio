# CircuitStudio Circuit Engine Migration — Agent Handoff

**Updated:** 2026-11-29  
**Purpose:** Continue the discussion and, when explicitly authorized, plan a phased replacement of CircuitStudio’s circuit-spec generation path with the engine developed in CircuitDraw Playground.

## Important status

- The user asked for a handoff so they can continue with another Replit Agent.
- **The main-app engine migration has not started. No main-app code was changed for it.**
- The user previously said not to code while discussing the approach. Do not treat this handoff as permission to implement; wait for the user to say they are ready.
- The user is concerned about limited usage in Free mode. Keep the continuation focused and avoid unnecessary model calls or long explorations.
- The user asked that all project work be documented going forward. Keep this handoff or the relevant project document updated as discussions, decisions, edits, and verification progress.

## Immediate next step

The user has clarified the first deliverable: retain the standby/Build interaction, then show the Playground Gemini flow's produced circuit spec in CircuitStudio as copyable text. The user will copy and test it manually. Do not add a CircuitStudio-side apply, test, validation, or repair cycle for this phase. This remains a discussion-only direction until the user explicitly authorizes implementation.

## Original goal

CircuitStudio’s main app is good at understanding a requested circuit and collecting its requirements, but the drawings it produces are often poor and do not meet the user’s expectations. The user built the standalone CircuitDraw Playground to develop a better drawing engine and wants to bring that engine into the main app.

The user’s analogy: keep the car and replace the engine. In product terms, preserve the main app’s useful request-understanding experience and interface, but replace the weak circuit-generation path behind the Build handoff. The playground’s Gemini circuit-building logic can be used without adding its chatbot panel to the main app.

The eventual goal is to replace the main app’s circuit-generation path, **without deleting reusable libraries**. The first scope is narrower: replace Build-time generation and present the Playground Gemini flow's circuit spec for copying. The user will test the copied result manually; discuss additional automation only later.

## Decisions confirmed by the user

1. A request can remain on standby while the user clarifies it. Selecting **Build** is the explicit action that starts the replacement generator.
2. Keep the current standby state. Clicking **Build** starts the Playground's existing Gemini circuit-chat generation flow.
3. Show the generated circuit spec in the existing interface as copyable output. Do not automatically apply it to the workbench.
4. For this initial phase, do not add CircuitStudio-side tests, validation, automatic repair, or retry behavior after generation. The user will copy and test the result manually.
5. Preserve the existing conversation UI, account and safety behavior, reusable libraries, renderer, and component data. Do not delete packages or renderer code wholesale.
6. The user wants the Playground Gemini generation behavior itself, without adding its chatbot panel to CircuitStudio.

## Current architecture findings

### CircuitStudio

- The main builder is `artifacts/circuit-studio/src/components/circuit-builder-chat.tsx`.
- In Chat mode, a build request can be saved as `standbyBuildWork`. Selecting Build releases that work. The user’s explicit mode choice is an authorization boundary.
- The main authenticated Build endpoint is `POST /api/circuits/build-chat`, implemented in `artifacts/api-server/src/routes/circuitBuilder.ts`.
- That route sends a structured prompt to Gemini and expects a JSON response containing a proposal `CircuitSpec` and topology information. It includes the design brief, conversation history, current spec, component context, and other builder state. It also normalizes/checks the result and hydrates KiCad symbol data.
- The main client then materializes/inspects proposals, runs existing `CircuitDraw` autofix and structural/layout checks, and coordinates repair/retry attempts. The staged proposal is shown in the existing UI; the user must still apply it.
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

## Planned phases — not started

### Phase 0: boundary agreed; implementation not authorized

The first-phase interaction is specified: standby until **Build**, call the Playground Gemini flow, and present its circuit spec for copying and manual testing. Continue discussion only until the user explicitly authorizes implementation.

### Phase 1: replace only the generator

When authorized:

1. Trace the current Build request/input and response/output types, plus the Playground Gemini tool-loop inputs, results, and produced spec.
2. Route an explicitly approved Build request through the Playground's existing Gemini circuit-generation flow, without adding its chatbot panel.
3. Preserve the main app’s intent/brief/conversation handling, selected Build approval, auth and account-usage rules, symbol/component libraries, and safety constraints.
4. Display the generated circuit spec as copyable text. Do not apply it to the workbench.
5. Do not add a CircuitStudio-side test, validation, repair, or retry pass after generation in this phase. Preserve the Playground Gemini flow itself as it currently works.
6. Wait for the user to manually test copied output and give feedback before proposing additional validation or recovery work.

### Phase 2: retry and recovery discussion

Only after the user has manually tested copied output and asks for more automation, discuss whether to add validation, repair, retries, or applying specs to the workbench. Do not combine these with Phase 1 by default.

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

**First instruction:** Do not begin the migration until the user explicitly says to start. When they do, work on Phase 1 only and leave retry redesign for a later decision.
