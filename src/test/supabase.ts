import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getTestSupabaseEnv, TEST_ENV_HINT } from "./env";

/**
 * A Supabase client for tests.
 *
 * Session persistence is off so a signed-in state can never leak between
 * cases or into the developer's browser.
 */
export function createTestClient(): SupabaseClient {
  const env = getTestSupabaseEnv();

  if (!env) {
    throw new Error(`Missing Supabase test env. ${TEST_ENV_HINT}`);
  }

  return createClient(env.url, env.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
