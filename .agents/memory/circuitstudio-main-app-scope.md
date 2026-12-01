---
name: CircuitStudio main app scope
description: The standalone playground is retired; keep work focused on the main app and preserve its shared circuit engine.
---

The user wants to focus on the main CircuitStudio app; the separate CircuitDraw Playground is retired. The main app imports `@workspace/circuit-draw` and `@workspace/circuit-geometry`, so these reusable packages stay.

**Why:** The standalone UI and its routes are no longer needed, but the renderer powers CircuitStudio's main workbench.

**How to apply:** Remove only playground-specific apps, API services, workflows, and routing. Keep the shared renderer, geometry, and main app API.
