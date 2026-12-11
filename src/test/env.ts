/**
 * Supabase credentials used by tests.
 *
 * Tests should run against a dedicated test project (`TEST_SUPABASE_*`) and
 * fall back to the app's public env so a local smoke check still works.
 * Credentials always come from the environment and are never committed.
 */
export function getSupabaseEnv() {
  return {
    url: process.env.TEST_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey:
      process.env.TEST_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    serviceRoleKey:
      process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ??
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

/** True when there is enough configuration to talk to Supabase. */
export function hasSupabaseEnv(): boolean {
  const { url, publishableKey } = getSupabaseEnv();
  return Boolean(url && publishableKey);
}
