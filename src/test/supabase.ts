import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * A Supabase client for tests.
 *
 * Session persistence is off so a signed-in state can never leak between
 * cases or into the developer's browser.
 */
export function createTestClient(): SupabaseClient {
  const { url, publishableKey } = getSupabaseEnv();

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase env for tests. Set TEST_SUPABASE_URL and " +
        "TEST_SUPABASE_PUBLISHABLE_KEY (or the NEXT_PUBLIC_ equivalents).",
    );
  }

  return createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
