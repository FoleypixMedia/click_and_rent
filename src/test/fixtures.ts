import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getTestSupabaseEnv } from "./env";

/** Shared test data helpers. */

export const TEST_PASSWORD = "test-password-123";

/** A unique, clearly-test email so parallel runs never collide. */
export function uniqueEmail(prefix = "test"): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}+${stamp}${rand}@example.com`;
}

/**
 * Service-role client for seeding and cleanup.
 *
 * Server-side only: it bypasses RLS, so tests must use it to arrange state,
 * never to assert behaviour.
 */
export function createAdminTestClient(): SupabaseClient {
  const env = getTestSupabaseEnv();
  const serviceRoleKey = env?.serviceRoleKey;

  if (!env || !serviceRoleKey) {
    throw new Error(
      "Missing TEST_SUPABASE_SERVICE_ROLE_KEY. It is required to seed and " +
        "clean up test users (see .env.test.example).",
    );
  }

  return createClient(env.url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export type TestUser = { id: string; email: string; password: string };

/** Creates a confirmed user, so tests can sign in immediately. */
export async function createTestUser(
  overrides: { email?: string; password?: string; fullName?: string } = {},
): Promise<TestUser> {
  const admin = createAdminTestClient();
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? TEST_PASSWORD;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: overrides.fullName ?? "Test User" },
  });

  if (error) {
    throw error;
  }

  return { id: data.user.id, email, password };
}

/** Deletes a seeded user (and, by cascade, their profile and sessions). */
export async function deleteTestUser(id: string): Promise<void> {
  const admin = createAdminTestClient();
  const { error } = await admin.auth.admin.deleteUser(id);

  if (error) {
    throw error;
  }
}
