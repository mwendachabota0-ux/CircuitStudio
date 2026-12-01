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

Keep ordinary circuit builds on direct Gemini generation. Promote to the complex flow only after the direct path reaches its long-request tool-loop limit. For escalated work, Groq creates a dependency-ordered plan and Gemini executes the phases serially, one small step at a time. Have Groq choose useful phase sizes without a fixed count or filler; if a Gemini phase reaches its limit, ask Groq to refine only the unfinished work.

**Why:** The user wants ordinary requests to avoid unnecessary complex routing, and wants Groq to break long requests into many small meaningful steps for Gemini after direct generation reaches its limit.

**How to apply:** Keep the direct path as default. On escalation, preserve the saved request and build identity, carry the complete evolving spec, validate and checkpoint each phase, and continue from the last validated state after a replan.

For unusually complex requests, preserve an ordered plan and a durable checkpoint after each validated phase so the user can pause and resume. Extend the existing Groq-to-Gemini breakdown before adding a duplicate planner layer; assess structural complexity as well as message length. Do not add arbitrary time delays.

**Why:** The user wants complex circuit work to proceed in manageable, cumulative steps like careful human work, and notes that the current helper is not sufficient for every large request.

**How to apply:** Keep the original requirement set and evolving complete CircuitSpec with each phase, retry only unfinished work from the last validated checkpoint, and run a final full-circuit validation. See the deferred design in `docs/circuit-studio-complex-build-orchestration.md`.
