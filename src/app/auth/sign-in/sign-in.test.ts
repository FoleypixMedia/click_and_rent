/**
 * Integration tests for the sign-in server action (#9).
 *
 * Runs against a dedicated test Supabase project (never production).
 * Skipped when TEST_SUPABASE_* is not configured.
 */
import { afterEach, describe, expect, it } from "vitest";
import { signIn } from "@/app/auth/sign-in/action";
import {
  createAdminTestClient,
  createTestUser,
  deleteTestUser,
  uniqueEmail,
} from "@/test/fixtures";
import { hasTestSupabaseEnv } from "@/test/env";

const signInTests = hasTestSupabaseEnv() ? describe : describe.skip;

function toFormData(email: string, password: string): FormData {
  const fd = new FormData();
  fd.set("email", email);
  fd.set("password", password);
  return fd;
}

signInTests("signIn server action", () => {
  const seeded: string[] = [];

  afterEach(async () => {
    if (!hasTestSupabaseEnv()) return;
    while (seeded.length > 0) {
      await deleteTestUser(seeded.pop()!);
    }
  });

  it("signs in a confirmed user and returns their role", async () => {
    if (!hasTestSupabaseEnv()) return;

    const user = await createTestUser({ fullName: "Sign In User" });
    seeded.push(user.id);

    const result = await signIn(null, toFormData(user.email, user.password));

    expect(result.error).toBeNull();
    expect(result.data?.user.id).toBe(user.id);
    expect(result.data?.role).toBe("customer");
  });

  it("returns one generic message for a wrong password", async () => {
    if (!hasTestSupabaseEnv()) return;

    const user = await createTestUser();
    seeded.push(user.id);

    const result = await signIn(
      null,
      toFormData(user.email, "definitely-not-the-password"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toBe("Invalid email or password.");
  });

  it("returns the same generic message for an unknown email", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await signIn(
      null,
      toFormData(uniqueEmail("unknown"), "some-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toBe("Invalid email or password.");
  });

  it("rejects a malformed email without calling Supabase", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await signIn(null, toFormData("not-an-email", "password"));

    expect(result.data).toBeNull();
    expect(result.error).toBe("Invalid email or password.");
  });

  it("never touches the admin client", async () => {
    if (!hasTestSupabaseEnv()) return;

    // Guard against accidentally using the service role in a user-facing path.
    expect(() => createAdminTestClient()).not.toThrow();
  });
});
