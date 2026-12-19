import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetUser,
  mockUpdateUser,
  mockRefreshSession,
  mockFrom,
  mockUpdate,
  mockEq,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockRefreshSession: vi.fn(),
  mockFrom: vi.fn(),
  mockUpdate: vi.fn(),
  mockEq: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      refreshSession: mockRefreshSession,
    },
    from: mockFrom,
  }),
}));

import { updateProfile } from "@/app/account/action";

function toFormData(fullName: string, phone = ""): FormData {
  const fd = new FormData();
  fd.set("fullName", fullName);
  fd.set("phone", phone);
  return fd;
}

describe("updateProfile server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({ update: mockUpdate });
    mockUpdate.mockReturnValue({ eq: mockEq });
    mockEq.mockResolvedValue({ error: null });
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });
    mockUpdateUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockRefreshSession.mockResolvedValue({ data: {}, error: null });
  });

  it("rejects an empty full name", async () => {
    const result = await updateProfile(null, toFormData("   "));

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      fullName: "Full name is required.",
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects an invalid phone number", async () => {
    const result = await updateProfile(null, toFormData("Jane Doe", "abc"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      phone: "Please enter a valid phone number.",
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns field errors for an invalid full name and phone", async () => {
    const result = await updateProfile(null, toFormData("   ", "abc"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("fix the fields");
    expect(result.fieldErrors).toEqual({
      fullName: "Full name is required.",
      phone: "Please enter a valid phone number.",
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns a field error for an over-long full name", async () => {
    const result = await updateProfile(
      null,
      toFormData("A".repeat(121)),
    );

    expect(result.data).toBeNull();
    expect(result.fieldErrors).toEqual({
      fullName: "Full name must be 120 characters or fewer.",
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("omits fieldErrors on success", async () => {
    const result = await updateProfile(
      null,
      toFormData("Jane Doe", "0912 345 6789"),
    );

    expect(result.error).toBeNull();
    expect(result.fieldErrors).toBeUndefined();
  });

  it("fails cleanly when there is no authenticated user", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Auth session missing" },
    });

    const result = await updateProfile(null, toFormData("Jane Doe"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("sign in");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("reports when the profile row cannot be saved", async () => {
    mockEq.mockResolvedValueOnce({ error: { message: "denied" } });

    const result = await updateProfile(null, toFormData("Jane Doe"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("Unable to save");
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("saves the profile and keeps auth metadata in sync", async () => {
    const result = await updateProfile(
      null,
      toFormData("Jane Doe", "0912 345 6789"),
    );

    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockUpdate).toHaveBeenCalledWith({
      full_name: "Jane Doe",
      phone: "0912 345 6789",
    });
    expect(mockEq).toHaveBeenCalledWith("id", "user-1");
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: { full_name: "Jane Doe", phone: "0912 345 6789" },
    });
    expect(mockRefreshSession).toHaveBeenCalled();
    expect(result).toEqual({
      error: null,
      data: { fullName: "Jane Doe", phone: "0912 345 6789" },
    });
  });

  it("stores a blank phone as null", async () => {
    const result = await updateProfile(null, toFormData("Jane Doe", "   "));

    expect(mockUpdate).toHaveBeenCalledWith({
      full_name: "Jane Doe",
      phone: null,
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: { full_name: "Jane Doe", phone: "" },
    });
    expect(result.data).toEqual({ fullName: "Jane Doe", phone: null });
  });

  it("still succeeds when the auth metadata sync fails", async () => {
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "boom" },
    });

    const result = await updateProfile(null, toFormData("Jane Doe"));

    expect(result.error).toBeNull();
    expect(result.data).toEqual({ fullName: "Jane Doe", phone: null });
  });
});
