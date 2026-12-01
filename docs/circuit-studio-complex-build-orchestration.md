# CircuitStudio complex-build orchestration

**Status:** Partially implemented. Shared workload assessment and staged routing are active; durable pause/resume checkpoints remain deferred.

## User-reported problem

The user reports that ordinary circuit requests work, while requests with many requirements or complex constraints sometimes fail before a complete CircuitSpec is created. Gemini Free-tier capacity is a suspected cause, not a confirmed diagnosis for every failed request.

## What exists today

- Both `/api/circuits/playground-build` and Build-mode `/api/circuits/build-chat` use the same workload assessment. It considers request length, requirement signals, subsystem groups, constraints, dependencies, and the size of the current circuit.
- Complex requests use the existing Groq planner to extract requirements and order coherent phases; Gemini executes those phases sequentially through CircuitDraw tools.
- Each phase receives the complete CircuitSpec from the preceding validated phase. The final phase checks the full set of user requirements and topology.
- Simple requests stay on the direct path. Chat-mode conversation still uses the normal conversational builder and does not create a circuit without build approval.
- Intermediate specs remain in request memory. If generation stops, the request is retained in the app, but the user does not yet have a durable checkpoint for each completed phase.

## Proposed direction

Make complex builds proceed like careful human work: understand the full request, split it into meaningful pieces, complete and check one piece at a time, and retain enough state to continue later.

1. Persist a checkpoint after each phase passes its required checks. Let the user pause and resume from the last validated checkpoint rather than regenerating completed work.
2. If a phase fails or is interrupted, retain the last good CircuitSpec and retry only the unfinished phase. Never silently apply a partial or unvalidated circuit.
3. Run a final check against the complete original requirements and intended topology before presenting the finished proposal.

First consider extending and sharing the existing Groq breakdown flow. A second Groq planning layer should only be added if it contributes distinct value; duplicating planning calls can add latency, cost, and conflicting plans without increasing Gemini's provider quota or output limit.

Do not simulate careful work with arbitrary waiting periods. Preserve the plan, progress, and validated artifacts so each continuation has useful state.

## Future verification

- Both Build routes make the same workload decision and use the same staged executor for complex requests.
- A shorter but structurally complex request can be routed to phased work; a long request is not split into filler phases unless the planner finds meaningful work.
- Interrupting a build preserves the last validated spec and allows resuming without duplicating completed changes.
- The final CircuitSpec passes the existing structural and topology checks.
- Provider errors and capacity limits remain explicit; phased orchestration improves recovery but does not guarantee that free-tier quotas will be sufficient.
