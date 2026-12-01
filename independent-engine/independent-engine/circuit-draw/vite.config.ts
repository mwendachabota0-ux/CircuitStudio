import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const packageRoot = dirname(fileURLToPath(import.meta.url));
const envRoot = resolve(packageRoot, "../../../");
const env = loadEnv("development", envRoot, "");
const apiPort = Number(env.API_PORT ?? env.PORT ?? process.env.API_PORT ?? process.env.PORT ?? 3000);
const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  root: resolve(packageRoot, "demo"),
  server: {
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`,
    },
  },
  build: {
    outDir: resolve(packageRoot, "dist"),
    emptyOutDir: true,
    cssMinify: false,
    rollupOptions: {
      input: {
        playground: resolve(packageRoot, "demo/index.html"),
        groqVisionReview: resolve(packageRoot, "demo/groq-vision-review.html"),
      },
    },
  },
});
