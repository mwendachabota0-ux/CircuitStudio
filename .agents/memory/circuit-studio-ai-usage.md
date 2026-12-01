---
name: Circuit Studio AI usage policy
description: Circuit Studio tracks AI usage but does not impose its own token cap.
---

Circuit Studio must not block AI requests based on cumulative token usage. Keep per-account usage tracking for visibility and reservations, while making clear that Gemini's own quotas and provider costs still apply.

**Why:** The user chose to remove the app-side lifetime cap after being told this increases provider usage and cost exposure.

**How to apply:** Do not add a lifetime or monthly app-side token limit unless the user changes this policy. Keep the usage display accurate and preserve provider key failover.

When circuit generation stops at the model's output limit, pass the partial response to the next configured key and have it complete the response using a lower thinking budget. Record usage for each call and keep CircuitDraw validation in force.

**Why:** The user wants one AI key to hand off unfinished work to the next key so generation can continue from what was already produced.

**How to apply:** Use the next configured key after the key that actually returned the partial response. Do not discard partial output or accept a proposal that has not passed the existing validation flow.

Long circuit requests should be split into small, coherent, cumulative phases, with the planner choosing the phase count after assessing the workload. Avoid arbitrary filler phases; preserve all requirements and validate the complete circuit in the final phase. Do not hardcode a phase-count limit.

**Why:** The user asked for more numerous, smaller, meaningful phases after a long request hit the per-stage tool-round limit.

**How to apply:** Give each phase one coherent subsystem or closely related group of parts and connections, carry forward the complete spec, and keep aggregate request limits in force.

For unusually complex requests, preserve an ordered plan and a durable checkpoint after each validated phase so the user can pause and resume. Extend the existing Groq-to-Gemini breakdown before adding a duplicate planner layer; assess structural complexity as well as message length. Do not add arbitrary time delays.

**Why:** The user wants complex circuit work to proceed in manageable, cumulative steps like careful human work, and notes that the current helper is not sufficient for every large request.

**How to apply:** Keep the original requirement set and evolving complete CircuitSpec with each phase, retry only unfinished work from the last validated checkpoint, and run a final full-circuit validation. See the deferred design in `docs/circuit-studio-complex-build-orchestration.md`.
