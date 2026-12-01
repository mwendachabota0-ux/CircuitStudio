# CircuitStudio complex-build orchestration

**Status:** Deferred product direction; documented 2026-12-01, not implemented.

## User-reported problem

The user reports that ordinary circuit requests work, while requests with many requirements or complex constraints sometimes fail before a complete CircuitSpec is created. Gemini Free-tier capacity is a suspected cause, not a confirmed diagnosis for every failed request.

## What exists today

- `/api/circuits/playground-build` uses a Groq planner when the request text (excluding the current CircuitSpec) reaches 4,000 characters. Groq extracts requirements and orders coherent phases; Gemini executes them sequentially.
- Each phase receives the complete CircuitSpec from the preceding validated phase. The final phase checks the full set of user requirements and topology.
- `/api/circuits/build-chat` is a separate generation path and does not use that phase planner. Therefore, the staged approach does not cover every way users can start or continue a build.
- The staged route keeps intermediate specs in request memory. If generation stops, the request is retained in the app, but the user does not yet have a durable checkpoint for each completed phase.

## Proposed direction

Make complex builds proceed like careful human work: understand the full request, split it into meaningful pieces, complete and check one piece at a time, and retain enough state to continue later.

1. Assess workload using the number of subsystems, constraints, dependencies, and validation steps—not character count alone. Keep simple requests on the short path.
2. Create an ordered plan that accounts for every requirement and makes unresolved decisions explicit. Use Groq for planning where helpful.
3. Execute one bounded phase at a time through the existing Gemini and CircuitDraw flow. Carry forward the original requirements, current complete CircuitSpec, and prior validated results.
4. Save a checkpoint after each phase passes its required checks. Let the user pause and resume from the last validated checkpoint rather than regenerating completed work.
5. If a phase fails or is interrupted, retain the last good CircuitSpec and retry only the unfinished phase. Never silently apply a partial or unvalidated circuit.
6. Run a final check against the complete original requirements and intended topology before presenting the finished proposal.

First consider extending and sharing the existing Groq breakdown flow. A second Groq planning layer should only be added if it contributes distinct value; duplicating planning calls can add latency, cost, and conflicting plans without increasing Gemini's provider quota or output limit.

Do not simulate careful work with arbitrary waiting periods. Preserve the plan, progress, and validated artifacts so each continuation has useful state.

## Future verification

- A complex request takes multiple coherent phases and keeps every original requirement represented.
- A shorter but structurally complex request can be routed to phased work; a long but simple request is not split into filler phases.
- Interrupting a build preserves the last validated spec and allows resuming without duplicating completed changes.
- The final CircuitSpec passes the existing structural and topology checks.
- Provider errors and capacity limits remain explicit; phased orchestration improves recovery but does not guarantee that free-tier quotas will be sufficient.
