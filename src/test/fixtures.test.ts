import { describe, expect, it } from "vitest";
import { getTestSupabaseEnv } from "./env";
import { createTestUser, deleteTestUser } from "./fixtures";
import { createTestClient } from "./supabase";

const canSeed = Boolean(getTestSupabaseEnv()?.serviceRoleKey);

/**
 * Proves the fixture helpers work against a real test project: create a user,
 * sign in as them, then delete them and confirm access is gone.
 */
describe.skipIf(!canSeed)("test fixtures", () => {
  it("creates a confirmed user that can sign in", async () => {
    const user = await createTestUser({ fullName: "Fixture User" });

    try {
      const { data, error } = await createTestClient().auth.signInWithPassword({
        email: user.email,
        password: user.password,
      });

      expect(error).toBeNull();
      expect(data.user?.id).toBe(user.id);
    } finally {
      await deleteTestUser(user.id);
    }
  });

  it("deletes a seeded user so they can no longer sign in", async () => {
    const user = await createTestUser();
    await deleteTestUser(user.id);

    const { error } = await createTestClient().auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });

    expect(error).not.toBeNull();
  });
});
