import { describe, expect, it } from "vitest";
import { hasSupabaseEnv } from "./env";
import { createTestClient } from "./supabase";

/**
 * Smoke test for the harness itself: prove we can reach the Supabase Auth
 * endpoint with the configured credentials. A deliberately invalid sign-in
 * must come back as an auth error (a real HTTP response), not a transport
 * failure.
 */
describe("Supabase test harness", () => {
  it.skipIf(!hasSupabaseEnv())(
    "reaches the auth endpoint (invalid credentials return an auth error)",
    async () => {
      const supabase = createTestClient();

      const { error } = await supabase.auth.signInWithPassword({
        email: "smoke-test-does-not-exist@example.com",
        password: "definitely-not-the-password",
      });

      expect(error).toBeTruthy();
      // A numeric status means the auth server answered. A transport failure
      // reports status 0 / undefined, which is what we want to catch here.
      expect(typeof error?.status).toBe("number");
      expect(error?.status).toBeGreaterThanOrEqual(400);
      expect(error?.status).toBeLessThan(500);
    },
  );
});
