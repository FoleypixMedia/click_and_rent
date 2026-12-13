/**
 * Supabase credentials for tests.
 *
 * Tests only ever read the explicit `TEST_SUPABASE_*` variables. There is
 * deliberately no fallback to the app's `NEXT_PUBLIC_*` / service-role vars:
 * the app project is production data, and tests must never touch it.
 */
export type TestSupabaseEnv = {
  url: string;
  publishableKey: string;
  /** Optional. Service role key, used only to seed and clean up users. */
  serviceRoleKey?: string;
};

export const TEST_ENV_HINT =
  "Set TEST_SUPABASE_URL and TEST_SUPABASE_PUBLISHABLE_KEY " +
  "(see .env.test.example) to run Supabase integration tests.";

/**
 * Returns the test credentials, or `null` when they are not configured.
 *
 * Throws when the test URL is the same as the app URL, because that means the
 * suite would run against production.
 */
export function getTestSupabaseEnv(): TestSupabaseEnv | null {
  const url = process.env.TEST_SUPABASE_URL;
  const publishableKey = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return null;
  }

  const appUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (appUrl && url === appUrl) {
    throw new Error(
      "Refusing to run tests: TEST_SUPABASE_URL points at the app project. " +
        "Use a dedicated test project or a local Supabase stack instead.",
    );
  }

  return {
    url,
    publishableKey,
    serviceRoleKey: process.env.TEST_SUPABASE_SERVICE_ROLE_KEY || undefined,
  };
}

/** True when tests can reach a dedicated Supabase project. */
export function hasTestSupabaseEnv(): boolean {
  return getTestSupabaseEnv() !== null;
}
