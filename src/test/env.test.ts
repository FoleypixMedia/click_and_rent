import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getTestSupabaseEnv, hasTestSupabaseEnv } from "./env";

const KEYS = [
  "TEST_SUPABASE_URL",
  "TEST_SUPABASE_PUBLISHABLE_KEY",
  "TEST_SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
] as const;

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
  for (const key of KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of KEYS) {
    const value = saved[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("getTestSupabaseEnv", () => {
  it("returns null when the test project is not configured", () => {
    expect(getTestSupabaseEnv()).toBeNull();
    expect(hasTestSupabaseEnv()).toBe(false);
  });

  it("returns null when only the URL is configured", () => {
    process.env.TEST_SUPABASE_URL = "http://127.0.0.1:54321";
    expect(getTestSupabaseEnv()).toBeNull();
  });

  it("refuses a test URL that is the app project", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://app.supabase.co";
    process.env.TEST_SUPABASE_URL = "https://app.supabase.co";
    process.env.TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    expect(() => getTestSupabaseEnv()).toThrow(/app project/);
  });

  it("returns the configured test credentials", () => {
    process.env.TEST_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.TEST_SUPABASE_SERVICE_ROLE_KEY = "service-role-test";

    expect(getTestSupabaseEnv()).toEqual({
      url: "http://127.0.0.1:54321",
      publishableKey: "sb_publishable_test",
      serviceRoleKey: "service-role-test",
    });
    expect(hasTestSupabaseEnv()).toBe(true);
  });

  it("allows tests without a service role key", () => {
    process.env.TEST_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    expect(getTestSupabaseEnv()?.serviceRoleKey).toBeUndefined();
  });
});
