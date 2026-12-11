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

async function checkResend() {
  const resendKey = process.env.RESEND_API_KEY;

  if (!resendKey) {
    console.log("skip Resend checks: RESEND_API_KEY is not set");
    return;
  }

  const response = await fetch("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${resendKey}` },
  }).catch(() => null);

  if (!response?.ok) {
    check(false, "Resend API key accepted", `HTTP ${response?.status ?? "network error"}`);
    return;
  }

  const { data = [] } = await response.json();
  const verified = data.filter((domain) => domain.status === "verified");

  check(
    verified.length > 0,
    "a verified Resend sending domain exists",
    verified.length > 0
      ? verified.map((domain) => domain.name).join(", ")
      : data.length > 0
        ? `domains present but not verified: ${data.map((domain) => `${domain.name} (${domain.status})`).join(", ")}`
        : "add and verify a domain at https://resend.com/domains; until then Resend only emails the account owner from onboarding@resend.dev",
  );
}

await checkAuthSettings();
await checkResend();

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
