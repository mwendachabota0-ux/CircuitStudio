---
name: AI code output
description: CircuitStudio's user-facing rules for when and how chat replies include code.
---

Only include JSON or other code when the user's request calls for it or it is clearly needed to answer. Present included code in a labeled fenced block so the chat UI can provide a code-only copy control. For circuit drawings, only Groq may use CircuitDraw as a local tool; return the validated spec in chat and do not mutate the canvas.

**Why:** the user explicitly asked to avoid unsolicited code, make requested code easy to copy, and have Groq use the engine before returning drawing code in chat.

**How to apply:** keep assistant prompting conditional; do not instruct the model to generate JSON by default. Give drawing-engine tools only to Groq, use them to reference, route, and validate circuit specs, and leave the canvas unchanged. Render fenced code from assistant replies as separate copyable blocks.
