import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getTestSupabaseEnv } from "./env";
import { createTestUser } from "./fixtures";
import { createTestClient } from "./supabase";

const env = getTestSupabaseEnv();
const enabled = Boolean(env?.serviceRoleKey);

/**
 * The contract `deleteAccount` relies on: the service-role admin delete removes
 * the auth user, cascades the profile row, and leaves no session behind. The
 * action itself is unit-tested; this proves the platform side against a real
 * test project.
 */
describe.skipIf(!enabled)("account deletion", () => {
  it("removes the user and profile, and denies the old session and a new login", async () => {
    // `enabled` guarantees the key is present.
    const admin = createClient(env!.url, env!.serviceRoleKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const user = await createTestUser();

    const client = createTestClient();
    const { data: signIn, error: signInError } =
      await client.auth.signInWithPassword({
        email: user.email,
        password: user.password,
      });
    expect(signInError).toBeNull();
    expect(signIn.session).toBeTruthy();

    // Same call the server action makes.
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    expect(deleteError).toBeNull();

    // The profile row is gone through the FK cascade.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    expect(profileError).toBeNull();
    expect(profile).toBeNull();

    // A token issued before deletion no longer resolves to a user.
    const { data: userData, error: userError } = await client.auth.getUser(
      signIn.session!.access_token,
    );
    expect(userError).not.toBeNull();
    expect(userData.user).toBeNull();

    // The refresh token cannot mint a replacement session.
    const { error: refreshError } = await client.auth.refreshSession({
      refresh_token: signIn.session!.refresh_token,
    });
    expect(refreshError).not.toBeNull();

    // A fresh sign-in is refused.
    const { error: retryError } = await createTestClient().auth.signInWithPassword(
      { email: user.email, password: user.password },
    );
    expect(retryError).not.toBeNull();
  });
});
