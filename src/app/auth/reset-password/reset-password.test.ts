import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetUser, mockUpdateUser, mockSignOut } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockSignOut: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      signOut: mockSignOut,
    },
  }),
}));

import { resetPassword } from "@/app/auth/reset-password/action";

function toFormData(password: string, confirmPassword: string): FormData {
  const fd = new FormData();
  fd.set("password", password);
  fd.set("confirmPassword", confirmPassword);
  return fd;
}

describe("resetPassword server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", app_metadata: { role: "customer" } } },
      error: null,
    });
    mockUpdateUser.mockResolvedValue({
      data: { user: { id: "user-1", app_metadata: { role: "customer" } } },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
  });

  it("rejects a password shorter than 8 characters", async () => {
    const result = await resetPassword(null, toFormData("short", "short"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      password: "Password must be at least 8 characters.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("rejects mismatched password confirmation", async () => {
    const result = await resetPassword(
      null,
      toFormData("New-password-123", "Other-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      confirmPassword: "Password and confirmation do not match.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("fails cleanly when there is no active recovery session", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Auth session missing" },
    });

    const result = await resetPassword(
      null,
      toFormData("New-password-123", "New-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("invalid or has expired");
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("maps same-password errors without signing out other sessions", async () => {
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: null },
      error: {
        code: "same_password",
        message: "New password should be different from the old password.",
      },
    });

    const result = await resetPassword(
      null,
      toFormData("Same-password-123", "Same-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toBe(
      "New password must be different from your current password.",
    );
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("updates the password, signs out other sessions, and returns the user role", async () => {
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: { id: "user-1", app_metadata: { role: "admin" } } },
      error: null,
    });

    const result = await resetPassword(
      null,
      toFormData("Brand-new-password-123", "Brand-new-password-123"),
    );

    expect(mockUpdateUser).toHaveBeenCalledWith({
      password: "Brand-new-password-123",
    });
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "others" });
    expect(result).toEqual({
      error: null,
      data: { role: "admin", othersSignedOut: true },
    });
  });

  it("still succeeds but reports when other sessions could not be revoked", async () => {
    mockSignOut.mockResolvedValueOnce({ error: { message: "boom" } });

    const result = await resetPassword(
      null,
      toFormData("Brand-new-password-123", "Brand-new-password-123"),
    );

    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      role: "customer",
      othersSignedOut: false,
    });
  });
});
