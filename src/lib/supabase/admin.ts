import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Privileged client for admin operations (e.g. `auth.admin.createUser`,
 * queries that must bypass RLS).
 *
 * Uses the service role key, which must never reach the browser. Only import
 * this module from server-only code (Server Actions, Route Handlers).
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
        "Set both in .env.local before using the admin client.",
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
