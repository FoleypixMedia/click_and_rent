import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

/**
 * Load environment for tests in precedence order. `dotenv` does not override
 * variables that are already set, so the first file that defines a variable
 * wins: a dedicated test env beats the app's local env.
 */
for (const file of [".env.test.local", ".env.local", ".env.test", ".env"]) {
  const path = resolve(process.cwd(), file);
  if (existsSync(path)) {
    config({ path, override: false });
  }
}
