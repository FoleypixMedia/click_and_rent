/**
 * Integration tests for the register server action (#8).
 *
 * Runs against a dedicated test Supabase project (never production).
 * Skipped when TEST_SUPABASE_* is not configured.
 */
import { afterEach, describe, expect, it } from "vitest";
import { register } from "@/app/auth/register/action";
import {
  createAdminTestClient,
  createTestUser,
  deleteTestUser,
  uniqueEmail,
} from "@/test/fixtures";
import { hasTestSupabaseEnv } from "@/test/env";

const isSkipped = !hasTestSupabaseEnv();
const registerTests = isSkipped ? describe.skip : describe;

function toFormData(fields: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword: string;
}): FormData {
  const fd = new FormData();
  fd.set("fullName", fields.fullName);
  fd.set("email", fields.email);
  fd.set("phone", fields.phone ?? "");
  fd.set("password", fields.password);
  fd.set("confirmPassword", fields.confirmPassword);
  return fd;
}

registerTests("register server action", () => {
  // Clean up any users we create so each test starts from scratch.
  afterEach(async () => {
    if (!hasTestSupabaseEnv()) return;
    const admin = createAdminTestClient();
    const { data: users } = await admin.auth.admin.listUsers();
    for (const user of users?.users ?? []) {
      if (user.email?.endsWith("@example.com")) {
        await admin.auth.admin.deleteUser(user.id).catch(() => {});
      }
    }
  });

  it("creates a user, auto-logs in, creates a customer profile, and returns the user + role", async () => {
    if (!hasTestSupabaseEnv()) return;

    const email = uniqueEmail("register");

    const result = await register(null, toFormData({
      fullName: "Rent Customer",
      email,
      phone: "",
      password: "Strong-password-123",
      confirmPassword: "Strong-password-123",
    }));

    expect(result.error).toBeNull();
    expect(result.data).toBeDefined();
    expect(result.data?.user.id).toBeDefined();
    expect(result.data?.user.email).toBe(email);
    expect(result.data?.role).toBe("customer");

    // Profile was created by the trigger.
    const admin = createAdminTestClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, role")
      .eq("id", result.data!.user.id)
      .single();
    expect(profile?.full_name).toBe("Rent Customer");
    expect(profile?.role).toBe("customer");

    await deleteTestUser(result.data!.user.id);
  });

  it("rejects a password shorter than 8 characters", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await register(null, toFormData({
      fullName: "Short Pw",
      email: uniqueEmail("short"),
      phone: "",
      password: "short",
      confirmPassword: "short",
    }));

    expect(result.error).toContain("8");
    expect(result.data).toBeNull();
  });

  it("rejects when password and confirm do not match", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await register(null, toFormData({
      fullName: "Mismatch",
      email: uniqueEmail("mismatch"),
      phone: "",
      password: "Strong-password-123",
      confirmPassword: "Different-password-123",
    }));

    expect(result.error).toContain("match");
    expect(result.data).toBeNull();
  });

  it("rejects an invalid email", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await register(null, toFormData({
      fullName: "Bad Email",
      email: "not-an-email",
      phone: "",
      password: "Strong-password-123",
      confirmPassword: "Strong-password-123",
    }));

    expect(result.error).toContain("email");
    expect(result.data).toBeNull();
  });

  it("requires a full name", async () => {
    if (!hasTestSupabaseEnv()) return;

    const result = await register(null, toFormData({
      fullName: "",
      email: uniqueEmail("no-name"),
      phone: "",
      password: "Strong-password-123",
      confirmPassword: "Strong-password-123",
    }));

    expect(result.error).toContain("name");
    expect(result.data).toBeNull();
  });

  it("returns a generic message for a duplicate email without revealing existence", async () => {
    if (!hasTestSupabaseEnv()) return;

    const email = uniqueEmail("dup");

    // Create the user first via admin.
    const existing = await createTestUser({ email, password: "Existing-password-123" });

    const result = await register(null, toFormData({
      fullName: "Duplicate",
      email,
      phone: "",
      password: "Strong-password-123",
      confirmPassword: "Strong-password-123",
    }));

    expect(result.error).toBeDefined();
    // Generic message — no "already registered" leak.
    expect(result.error).not.toContain("already");
    expect(result.error).not.toContain("exists");
    expect(result.data).toBeNull();

    await deleteTestUser(existing.id);
  });
});
