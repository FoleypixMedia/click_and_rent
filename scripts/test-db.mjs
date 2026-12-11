/**
 * Runs the SQL suites in `supabase/tests/` against a real Postgres database.
 *
 * Supabase's `test db` shells out to Docker even for a remote target, so this
 * runner talks to TEST_DATABASE_URL over `pg` instead. Each file owns its
 * transaction (`begin ... rollback`), so nothing persists.
 *
 * Usage: npm run test:db
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.test.local", quiet: true });
config({ path: ".env.test", quiet: true });

const databaseUrl = process.env.TEST_DATABASE_URL;

if (!databaseUrl) {
  console.error(
    "Missing TEST_DATABASE_URL. Add a Postgres connection string to " +
      ".env.test.local (see .env.test.example).",
  );
  process.exit(1);
}

const isLocal = /(?:^|@)(?:localhost|127\.0\.0\.1|\[::1\])[:/]/.test(databaseUrl);
const directory = "supabase/tests";
const files = readdirSync(directory)
  .filter((file) => file.endsWith(".test.sql"))
  .sort();

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

await client.connect();

let failures = 0;

for (const file of files) {
  const sql = readFileSync(join(directory, file), "utf8");

  try {
    await client.query(sql);
    console.log(`ok   ${file}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${file}\n     ${error.message}`);
    // The file's transaction is aborted after an error; clear it before the
    // next suite so one failure does not cascade.
    await client.query("rollback").catch(() => {});
  }
}

await client.end();

if (files.length === 0) {
  console.error(`No *.test.sql files found in ${directory}.`);
  process.exit(1);
}

console.log(
  `\n${files.length - failures}/${files.length} SQL suites passed`,
);

process.exit(failures === 0 ? 0 : 1);
