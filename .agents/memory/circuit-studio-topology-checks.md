---
name: Circuit Studio topology checks
description: Circuit Studio's expected validation and repair behavior for generated schematics.
---

Circuit Studio should identify known circuit topology faults, use exact validator findings to request repairs, and avoid regenerating the same invalid wiring. Repairs to an existing draft must preserve its components and stage a checked proposal rather than silently replacing the user's work. Since the model can return a redesigned full spec despite wiring-only instructions, restore the original non-wire elements and canvas metadata onto each repair response before validating it; use the normalized spec as the next retry's starting point and retain that same baseline for manual retries.

When an automatic repair fails but a rejected proposal exists, manual Retry must continue from that proposal and include its blocking findings instead of restarting the original build. Keep the rejected preview visible until a new repair succeeds. Before sending any retry, trim oversized history messages to the API's per-message limit while preserving their beginning and end.

For the active workbench draft, run structural checks only after the user explicitly requests “Check drawing.” Keep the starter example and other current drafts quiet on load and edit; AI-generated proposals must still be checked before staging.

**Why:** The user saw an incorrect repair warning on the default example before interacting and asked to disable automatic repair checks.

**How to apply:** Gate current-workbench checks behind an explicit action. Do not remove structural checks from generated proposals or manual retries.

After three automatic repair attempts fail, distinguish wiring failures from circuit-composition failures. For wiring-only blockers, offer a full rewire that discards existing wires and routing markers while preserving components, labels, values, positions, and canvas metadata. For recognized missing/unsupported component or spec-shape blockers, offer a separate full rebuild from the original request. Both actions stage a proposal; never overwrite the workbench until the user applies it. If a recovery result is later accepted, retain the rejected proposal and findings as evidence for a repair lesson.

Automatic retries start off by default. Keep manual retries available, and persist automatic retries as on only after the user opts in.

**Why:** The user asked to review Gemini's generated CircuitSpec, preview, and CircuitDraw findings before automatic retrying.

**How to apply:** Initialize new and migrated retry preferences as off; do not trigger another model attempt automatically unless the user turns the option on.

When the user brings back a complete CircuitSpec from external help, validate and stage that exact candidate instead of sending it back through Studio's circuit generator. Keep the rejected spec and findings until the user applies the correction; only then derive a concise lesson from the before/after diff and relevant findings. Do not learn from invalid, unchanged, or unapplied candidates, and use the saved lesson only for relevant future repairs.

While an external correction is processing, keep Chat available through a separate chat-mode request. Do not let that conversation replace the repair request, baseline, findings, or pasted correction.

Only blocking structural/topology faults should prevent an AI-generated build or repair proposal from being staged or consume its repair retries. User-authored designs and pasted external corrections must remain non-blocking; do not turn their structural findings into blockers. Disconnected wire ends and wires shorting components are errors for AI proposals; diagonal routing, tight visual spacing, and other advisory layout notes remain warnings. Never allow a floating wire endpoint to pass by setting `open:true`. Automatic wire repair may move or rotate existing symbols only when needed to expose terminals or shorten a clear route, while preserving part identity, values, symbol geometry, and intended pin-to-net connections. For known astable circuits, validate critical base feedback and emitter return paths so making generic pin warnings non-blocking does not hide those faults.

**Why:** The user asked the app to identify the alternating-flasher wiring faults, fix them, and not repeat those errors, while accepting correct circuits. They also explicitly asked manual Retry to fix issues from unfinished work rather than erase progress and redo the full request, and to keep using chat while an external repair runs. They later clarified that structural checks should block only AI-built proposals, not the user's own designs. Most recently, they required every wire to connect and allowed limited symbol movement or rotation to make routing possible. Treating every warning as a failure rejected valid but visually nonstandard designs. A reject-only guard also prevented component changes from applying without helping the model correct its wiring.

**How to apply:** Add deterministic tests for known circuit patterns, classify electrical/topology blockers separately from visual notes, and pass only blockers to automatic repair attempts for AI-generated work. Keep user-authored designs and pasted external corrections non-blocking. For existing-draft AI repairs, retain original component identity and electrical properties but accept model-proposed position, rotation, and other layout-only changes when they are needed for connected wire routes. For manual continuation, retain the rejected spec, latest findings, and original protection baseline; after three failed automatic repairs, offer a wire-only restart when blockers are wiring-specific and a whole-circuit rebuild only for recognized composition/schema errors. Run external guidance as a separate repair operation so independent Chat replies cannot overwrite its state. Keep structural checking distinct from electrical simulation and safety review.
