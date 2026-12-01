---
name: Nested engine workspace resolution
description: How root web artifacts resolve source modules from the separate independent-engine workspace.
---

When a root artifact imports engine code from the separate independent-engine workspace, ensure Vite resolves that package from the engine's source location; a dependency installed under the artifact alone may not resolve from the engine source importer.

**Why:** The engine uses its own pnpm workspace and lockfile, while artifact apps use the root workspace. Source-module resolution follows the importer path, not only the consuming artifact's package dependencies.

**How to apply:** When connecting an artifact to engine modules, verify Vite can resolve imports originating in the engine folder and use an explicit resolver mapping when needed.
