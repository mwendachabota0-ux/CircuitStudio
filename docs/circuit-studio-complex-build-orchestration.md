# CircuitStudio complex-build orchestration

**Status:** The core complex-build orchestration, durable checkpoints, and resume/discard flow are implemented in the frontend and API. The scenarios under Future verification were not exercised during this source audit.

## User-reported problem

The user reports that ordinary circuit requests work, while requests with many requirements or complex constraints sometimes fail before a complete CircuitSpec is created. Gemini Free-tier capacity is a suspected cause, not a confirmed diagnosis for every failed request.

## What exists today

- `/api/circuits/playground-build` and Build-mode `/api/circuits/build-chat` use the same workload assessment. It scores request length, requirement signals, subsystem groups, constraints, dependencies, and current-circuit size. Chat-mode requests are not routed through this assessment.
- Complex requests use the existing Groq planner to preserve requirements and order meaningful phases; Gemini executes phases sequentially through CircuitDraw tools. Simple requests keep the direct generation path.
- Every phase receives the complete CircuitSpec from the preceding validated phase. The final phase is prompted to check every original requirement and the full topology; a proposal is returned only when CircuitDraw reports a successful topology match.
- After each validated phase, the API persists the plan, next phase, last validated spec, build identity, and request fingerprint in the signed-in user's saved conversation. An interrupted or failed phase is paused without advancing the checkpoint.
- The frontend polls running checkpoints and provides Resume build and Discard controls. Resume reuses the saved build ID and request so the API can continue from the next unvalidated phase; a different request cannot silently take over an existing checkpoint.
- Complex checkpoints require an authenticated, saved conversation. The frontend syncs the session before starting; the API rejects requests missing the session/build identity and returns explicit conflict, persistence, planner, validation, and tool-limit errors.

## Proposed direction

Make complex builds proceed like careful human work: understand the full request, split it into meaningful pieces, complete and check one piece at a time, and retain enough state to continue later.

1. **Implemented in source:** Persist a checkpoint after each phase passes its required checks; let the user pause and resume from the last validated checkpoint.
2. **Implemented in source:** If a phase fails or is interrupted, retain the last good CircuitSpec and retry only the unfinished phase. Do not return an unvalidated partial circuit as a finished proposal.
3. **Implemented in source:** Run a final check against the complete original requirements and intended topology before returning the finished proposal.

First consider extending and sharing the existing Groq breakdown flow. A second Groq planning layer should only be added if it contributes distinct value; duplicating planning calls can add latency, cost, and conflicting plans without increasing Gemini's provider quota or output limit.

Do not simulate careful work with arbitrary waiting periods. Preserve the plan, progress, and validated artifacts so each continuation has useful state.

## Future verification

These scenarios were not run during the source audit. Run them only when requested or when needed to resolve a very important issue.

- Both Build routes make the same workload decision and use the same staged executor for complex requests.
- A shorter but structurally complex request can be routed to phased work; a long request is not split into filler phases unless the planner finds meaningful work.
- Interrupting a build preserves the last validated spec and allows resuming without duplicating completed changes.
- The final CircuitSpec passes the existing structural and topology checks.
- Provider errors and capacity limits remain explicit; phased orchestration improves recovery but does not guarantee that free-tier quotas will be sufficient.
