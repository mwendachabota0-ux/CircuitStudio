import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const artifactRoot = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(artifactRoot, "../..");
const engineRoot = resolve(workspaceRoot, "independent-engine");
const circuitDrawRoot = resolve(engineRoot, "circuit-draw");

const rawPort = process.env.PORT;
if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;
if (!basePath) {
  throw new Error("BASE_PATH environment variable is required but was not provided.");
}

const rawApiPort = process.env.API_PORT ?? "3000";
const apiPort = Number(rawApiPort);
if (!Number.isInteger(apiPort) || apiPort <= 0) {
  throw new Error(`Invalid API_PORT value: "${rawApiPort}"`);
}

export default defineConfig({
  base: basePath,
  root: resolve(circuitDrawRoot, "demo"),
  build: {
    outDir: resolve(artifactRoot, "dist"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      [`${basePath}api`]: {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
        rewrite: (path) => path.replace(`${basePath}api`, "/api"),
      },
    },
    fs: {
      allow: [workspaceRoot, engineRoot],
    },
  },
  resolve: {
    alias: {
      "@workspace/circuit-geometry": resolve(
        engineRoot,
        "circuit-geometry/src/index.ts",
      ),
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
