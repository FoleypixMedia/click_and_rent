/**
 * Runs the SQL suites in `supabase/tests/` against a real Postgres database.
 *
 * Supabase's `test db` shells out to Docker even for a remote target, so this
 * runner talks to TEST_DATABASE_URL over `pg` instead.
 *
 * Safety:
 * - Each file runs inside a transaction the runner opens and always rolls back,
 *   so a suite cannot commit fixtures.
 * - Files may not COMMIT (checked below).
 * - Pointing TEST_DATABASE_URL at the app project requires an explicit opt-in.
 *
 * Usage: npm run test:db
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.test.local", quiet: true });
config({ path: ".env.test", quiet: true });
config({ path: ".env.local", quiet: true });

const databaseUrl = process.env.TEST_DATABASE_URL;

if (!databaseUrl) {
  console.error(
    "Missing TEST_DATABASE_URL. Add a Postgres connection string to " +
      ".env.test.local (see .env.test.example).",
  );
  process.exit(1);
}

const databaseHost = new URL(databaseUrl).hostname;
const appRef = (() => {
  const appUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!appUrl) return null;
  try {
    return new URL(appUrl).hostname.split(".")[0];
  } catch {
    return null;
  }
})();

if (appRef && databaseHost.includes(appRef) && process.env.ALLOW_APP_PROJECT_TESTS !== "1") {
  console.error(
    `Refusing to run: TEST_DATABASE_URL points at the app project (${appRef}). ` +
      "Use a dedicated test project, or set ALLOW_APP_PROJECT_TESTS=1 to " +
      "accept that these suites run against the app database (each rolls back).",
  );
  process.exit(1);
}

const isLocal = /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(databaseHost);
const directory = "supabase/tests";
const files = readdirSync(directory)
  .filter((file) => file.endsWith(".test.sql"))
  .sort();

if (files.length === 0) {
  console.error(`No *.test.sql files found in ${directory}.`);
  process.exit(1);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

await client.connect().catch((error) => {
  console.error(`Could not connect to TEST_DATABASE_URL: ${error.message}`);
  process.exit(1);
});

let failures = 0;

for (const file of files) {
  const sql = readFileSync(join(directory, file), "utf8");
  const withoutComments = sql.replace(/--[^\n]*/g, "");

  if (/\bcommit\b/i.test(withoutComments)) {
    failures += 1;
    console.error(`FAIL ${file}\n     suites must not COMMIT; the runner owns the transaction`);
    continue;
  }

  try {
    await client.query("begin");
    await client.query(sql);
    console.log(`ok   ${file}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${file}\n     ${error.message}`);
  } finally {
    // Always roll back, whether the suite passed, failed, or misbehaved.
    await client.query("rollback").catch(() => {});
  }
}

await client.end();

console.log(`\n${files.length - failures}/${files.length} SQL suites passed`);

process.exit(failures === 0 ? 0 : 1);
