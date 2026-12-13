import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetUser,
  mockSignOut,
  mockDeleteUser,
  mockRedirect,
  mockCreateAdminClient,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockSignOut: vi.fn(),
  mockDeleteUser: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

import { deleteAccount } from "@/app/account/delete-action";

function toFormData(confirmation: string, extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set("confirmation", confirmation);
  for (const [key, value] of Object.entries(extra)) fd.set(key, value);
  return fd;
}

describe("deleteAccount server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "jane@example.com" } },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockDeleteUser.mockResolvedValue({ data: {}, error: null });
    mockCreateAdminClient.mockReturnValue({
      auth: { admin: { deleteUser: mockDeleteUser } },
    });
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("fails cleanly when there is no authenticated user", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Auth session missing" },
    });

    const result = await deleteAccount(null, toFormData("jane@example.com"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("sign in");
    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("refuses to delete without the typed confirmation", async () => {
    const result = await deleteAccount(null, toFormData("   "));

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the field");
    expect(result.fieldErrors).toEqual({
      confirmation: "Type your account email to confirm deletion.",
    });
    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("refuses a confirmation that does not match the signed-in email", async () => {
    const result = await deleteAccount(
      null,
      toFormData("john@example.com"),
    );

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the field");
    expect(result.fieldErrors).toEqual({
      confirmation: "Type your account email to confirm deletion.",
    });
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });

  it("only ever deletes the signed-in user, ignoring a supplied id", async () => {
    await expect(
      deleteAccount(
        null,
        toFormData("jane@example.com", { id: "someone-else" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    expect(mockDeleteUser).not.toHaveBeenCalledWith("someone-else");
  });

  it("keeps the session when the delete fails", async () => {
    mockDeleteUser.mockResolvedValueOnce({
      data: null,
      error: { message: "boom" },
    });

    const result = await deleteAccount(null, toFormData("jane@example.com"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("Unable to delete");
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("fails cleanly when the admin client is not configured", async () => {
    mockCreateAdminClient.mockImplementationOnce(() => {
      throw new Error("Missing service role key");
    });

    const result = await deleteAccount(null, toFormData("jane@example.com"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("unavailable");
    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("deletes the user, clears the session, and redirects home", async () => {
    await expect(
      deleteAccount(null, toFormData("  Jane@Example.com  ")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("still redirects when clearing the local session fails", async () => {
    mockSignOut.mockRejectedValueOnce(new Error("offline"));

    await expect(
      deleteAccount(null, toFormData("jane@example.com")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("still redirects when sign-out reports an error", async () => {
    mockSignOut.mockResolvedValueOnce({ error: { message: "session gone" } });

    await expect(
      deleteAccount(null, toFormData("jane@example.com")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });
});
