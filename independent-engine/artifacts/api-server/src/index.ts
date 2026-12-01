import { existsSync } from "node:fs";
import { resolve } from "node:path";
import app from "./app";
import { logger } from "./lib/logger";

if (process.env["REPL_ID"] === undefined) {
  for (const envPath of [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../..", ".env"),
    resolve(process.cwd(), "../../..", ".env"),
  ]) {
    if (existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  }
}

const port = Number(process.env["PORT"] ?? 3000);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
