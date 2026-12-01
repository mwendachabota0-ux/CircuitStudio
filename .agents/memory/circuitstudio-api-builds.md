---
name: Cross-platform API builds
description: Rebuild precompiled API output when transferring it from Windows to Replit's Linux runtime.
---

When the API's generated bundle was built on Windows, rebuild it in Replit before starting the service. Bundled worker paths can embed the original Windows absolute path and crash under Linux.

**Why:** The transferred `dist` output referenced a Windows-only thread worker path, so the API exited immediately after startup.

**How to apply:** When an imported or copied API bundle fails to resolve a worker path, run its existing build script in the Linux workspace, then restart the API.
