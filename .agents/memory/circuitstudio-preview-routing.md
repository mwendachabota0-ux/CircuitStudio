---
name: CircuitStudio preview routing
description: Replit preview paths for the main app and standalone circuit playground.
---

Keep the CircuitStudio main app at `/` and the standalone CircuitDraw Playground at `/circuit-draw-playground/`. In this project, the shared preview proxy sent the nested artifact route to the root app despite the nested service being live. The main Vite dev server proxies that prefix to the playground service on port 25983, and the playground Vite `BASE_PATH` must match. Playground AI requests need the same prefix; bare `/api` resolves to the main app's API rather than the playground API.

**Why:** Running both web artifacts at `/` obscures the playground; the configured nested service route alone did not deliver its page through the shared preview.

**How to apply:** Keep the unique prefix, artifact base path, frontend API URLs, and both Vite proxies in sync when restarting or changing preview paths. Verify both through the preview, not only by checking their local ports. For a missing playground install, run `pnpm install --filter @workspace/circuit-draw-playground... --lockfile=false` from `independent-engine`; this workspace's lockfile can be stale for an unrelated package, so a filtered frozen install may fail.

If the playground workflow reports Vite's duplicate-process lock, check whether its previous Vite child is still alive even though the workflow is marked failed. A managed restart may leave that child running; terminate only that stale artifact process, then restart the artifact workflow.

**Why:** A lingering server can keep serving the preview while every attempted restart fails, making workflow status and the actual process state disagree.

**How to apply:** Confirm the process belongs to the failed playground artifact before stopping it. Do not stop the separate main CircuitStudio or API services.
