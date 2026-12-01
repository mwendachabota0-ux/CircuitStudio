# Import CircuitStudio from GitHub

Use this from the root of the Replit workspace. The import clears starter files
except for the workspace's `.git` directory and root `node_modules`, so check
that the GitHub URL is correct before running it.

```bash
#!/usr/bin/env bash
set -Eeuo pipefail

repo_url="https://github.com/mwendachabota0-ux/CircuitStudio.git"
workspace_root="$(git rev-parse --show-toplevel)"
temp_root="$(mktemp -d /tmp/circuitstudio-import.XXXXXX)"
repo_dir="$temp_root/repo"
trap 'rm -rf -- "$temp_root"' EXIT

cd "$workspace_root"

# Clone and validate the source before removing any starter files.
git clone --depth 1 "$repo_url" "$repo_dir"
git -C "$repo_dir" rev-parse --verify 'HEAD^{commit}' >/dev/null
git -C "$repo_dir" show HEAD:pnpm-lock.yaml >/dev/null
git -C "$repo_dir" show HEAD:pnpm-workspace.yaml >/dev/null

# Replace starter files, but retain the Replit workspace's Git metadata and
# root node_modules so pnpm can reconcile the existing install.
find "$workspace_root" -mindepth 1 -maxdepth 1 \
  ! -name '.git' \
  ! -name 'node_modules' \
  -exec rm -rf -- {} +

git -C "$repo_dir" archive --format=tar HEAD | tar -xf - -C "$workspace_root"

# Commit only if the import changed tracked files; don't hide other Git errors.
git add -A
if ! git diff --cached --quiet; then
  git commit -m "Import from GitHub"
fi

# Install exactly what the repository lockfile specifies. Stop on any failure.
pnpm install --frozen-lockfile

# Confirm the binaries needed by the web and API workflows are available.
pnpm --filter @workspace/circuit-studio exec vite --version
pnpm --filter @workspace/api-server exec esbuild --version
```

Do not start the workflows unless the install and both version checks succeed.
If the frozen install reports that the lockfile is out of sync, resolve and
commit the lockfile mismatch first, then rerun the import's install and checks.
