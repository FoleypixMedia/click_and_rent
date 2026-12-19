import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetUser,
  mockSignInWithPassword,
  mockUpdateUser,
  mockSignOut,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockSignOut: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
      signInWithPassword: mockSignInWithPassword,
      updateUser: mockUpdateUser,
      signOut: mockSignOut,
    },
  }),
}));

import { changePassword } from "@/app/account/action";

function toFormData(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string = newPassword,
): FormData {
  const fd = new FormData();
  fd.set("currentPassword", currentPassword);
  fd.set("newPassword", newPassword);
  fd.set("confirmPassword", confirmPassword);
  return fd;
}

describe("changePassword server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });
    mockSignInWithPassword.mockResolvedValue({
      data: { user: { id: "user-1" }, session: {} },
      error: null,
    });
    mockUpdateUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
  });

  it("requires the current password", async () => {
    const result = await changePassword(
      null,
      toFormData("", "New-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      currentPassword: "Enter your current password.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("rejects a short new password", async () => {
    const result = await changePassword(
      null,
      toFormData("Old-password-123", "short"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      newPassword: "New password must be at least 8 characters.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("rejects mismatched confirmation", async () => {
    const result = await changePassword(
      null,
      toFormData("Old-password-123", "New-password-123", "Other-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      confirmPassword: "New password and confirmation do not match.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("rejects a new password equal to the current one", async () => {
    const result = await changePassword(
      null,
      toFormData("Same-password-123", "Same-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      newPassword: "New password must be different from your current password.",
    });
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("fails cleanly when there is no authenticated user", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Auth session missing" },
    });

    const result = await changePassword(
      null,
      toFormData("Old-password-123", "New-password-123"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("sign in");
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it("reports an incorrect current password without updating", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    const result = await changePassword(
      null,
      toFormData("Wrong-password-1", "New-password-123"),
    );

    expect(result.error).toBe("Current password is incorrect.");
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("reports rate limiting distinctly", async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Request rate limit reached", status: 429 },
    });

    const result = await changePassword(
      null,
      toFormData("Old-password-123", "New-password-123"),
    );

    expect(result.error).toContain("Too many");
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("maps a same-password error from Supabase", async () => {
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: null },
      error: {
        code: "same_password",
        message: "New password should be different from the old password.",
      },
    });

    const result = await changePassword(
      null,
      toFormData("Old-password-123", "Old-password-124"),
    );

    expect(result.error).toContain("different");
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("updates the password and signs out other sessions", async () => {
    const result = await changePassword(
      null,
      toFormData("Old-password-123", "New-password-123"),
    );

    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "Old-password-123",
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({
      password: "New-password-123",
    });
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "others" });
    expect(result).toEqual({ error: null, data: { othersSignedOut: true } });
  });

  it("still succeeds but reports when other sessions could not be revoked", async () => {
    mockSignOut.mockResolvedValueOnce({ error: { message: "boom" } });

    const result = await changePassword(
      null,
      toFormData("Old-password-123", "New-password-123"),
    );

    expect(result.error).toBeNull();
    expect(result.data).toEqual({ othersSignedOut: false });
  });
});
