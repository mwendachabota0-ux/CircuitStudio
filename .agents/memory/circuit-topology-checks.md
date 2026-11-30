---
name: Circuit topology checks
description: Structural validation rules and limits for generated circuit proposals.
---

Generated proposals must not be applyable with disconnected required pins, diagonal wire segments, zero-length wire segments, or wires that cross component symbol bodies. Wire routes may meet a symbol at its actual connection pins but must go around its body. Treat two-terminal and supported discrete-component pins as required. A relay requires both coil pins, COM, and at least one of NC/NO; the unused contact is advisory. Unused IC, connector, and KiCad pins remain advisory because they may be intentional.

After repair attempts fail, a structurally invalid but renderable proposal may be shown in a read-only preview with a small “Needs repair” label. Never offer Apply for that preview. Repairs should change wires only and preserve component identities, values, orientations, and positions.

In staged review, pass the exact candidate spec directly to `CircuitDraw.validate(spec, { requireConnectedWireEnds: true })`, using the same strict setting as the Playground. Show the engine report unchanged: do not merge AI review output, separate topology checks, layout warnings, materialization findings, or auto-fix results into that report. Allow the optional Vision step only when the direct report has no errors. Apply must revalidate the exact candidate. Structural checks and visual feedback do not prove electrical operation, ratings, mains safety, compliance, or certification.

**Why:** A proposal can render while still having floating supply/control pins or wires drawn through components. A previous AI review also reported pins and a ground component that were absent from the submitted spec, while CircuitDraw validated that spec without errors. The app has no general circuit simulator.

**How to apply:** Keep the generation repair path aligned with CircuitDraw’s blockers. For staged review and Apply, use only the direct strict CircuitDraw report; preserve legitimate no-connect cases, and never present structural validation or vision feedback as proof that a circuit works or is safe.
