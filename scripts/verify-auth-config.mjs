/**
 * Checks the hosted Supabase project's auth settings against the decisions in
 * docs/adr/0001 and ticket #7.
 *
 * Reads only from .env.local. Nothing is created or changed.
 *
 * Usage: npm run verify:auth
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
  );
  process.exit(1);
}

const results = [];

function check(ok, label, detail = "") {
  results.push({ ok, label, detail });
}

async function checkAuthSettings() {
  const response = await fetch(`${new URL(url).origin}/auth/v1/settings`, {
    headers: { apikey: publishableKey },
  }).catch(() => null);

  if (!response?.ok) {
    check(false, "reach the Auth settings endpoint", `HTTP ${response?.status ?? "network error"}`);
    return;
  }

  const settings = await response.json();

  check(
    settings.external?.email === true,
    "email provider enabled",
    "Dashboard > Authentication > Providers > Email",
  );
  check(
    settings.disable_signup === false,
    "sign-ups open",
    "Dashboard > Authentication > Providers > Email",
  );
  // mailer_autoconfirm means "confirm users without sending an email", so true
  // is what makes sign-up return a session (ADR-0001).
  check(
    settings.mailer_autoconfirm === true,
    "email confirmation disabled",
    settings.mailer_autoconfirm
      ? ""
      : 'turn off "Confirm email" (Dashboard > Authentication > Providers > Email); sign-up currently returns no session',
  );
}

async function checkPasswordReset() {
  // Unknown address on purpose: Supabase answers 200 without sending mail, so
  // this exercises the endpoint without consuming the email rate limit or
  // spamming a real inbox.
  const email = `auth-check-${Date.now()}@gmail.com`;

  const response = await fetch(`${new URL(url).origin}/auth/v1/recover`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  }).catch(() => null);

  check(
    response?.status === 200 || response?.status === 204,
    "password reset endpoint reachable",
    response
      ? `HTTP ${response.status}${
          response.status === 429
            ? " — email rate limit reached; retry later"
            : ""
        }`
      : "network error",
  );
}

await checkAuthSettings();
await checkPasswordReset();

console.log(`Auth configuration — ${new URL(url).hostname}\n`);

for (const { ok, label, detail } of results) {
  const status = ok ? "ok  " : "FAIL";
  console.log(`  ${status}  ${label}${ok || !detail ? "" : `\n          ${detail}`}`);
}

const failures = results.filter((result) => !result.ok).length;

console.log(
  `\n${results.length - failures}/${results.length} checks passed` +
    (failures > 0 ? " — see docs/auth-setup.md" : ""),
);

process.exit(failures === 0 ? 0 : 1);
