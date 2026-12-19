import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetClaims,
  mockRedirect,
  mockCreateAdminClient,
  mockFrom,
  mockUpdate,
  mockEq,
  mockSelect,
  mockMaybeSingle,
  mockRevalidatePath,
  guardFrom,
  guardSelect,
  guardEq,
  guardMaybeSingle,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockFrom: vi.fn(),
  mockUpdate: vi.fn(),
  mockEq: vi.fn(),
  mockSelect: vi.fn(),
  mockMaybeSingle: vi.fn(),
  mockRevalidatePath: vi.fn(),
  guardFrom: vi.fn(),
  guardSelect: vi.fn(),
  guardEq: vi.fn(),
  guardMaybeSingle: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: mockGetClaims },
    from: guardFrom,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

import { updateUserRole } from "@/app/admin/users/action";

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const USER_ID = "22222222-2222-2222-2222-222222222222";

function claimsFor(role: string) {
  return {
    data: {
      claims: {
        sub: ADMIN_ID,
        email: "admin@example.com",
        app_metadata: { role },
        user_metadata: { full_name: "Ada Admin" },
      },
    },
    error: null,
  };
}

function toFormData(userId: string, role: string): FormData {
  const fd = new FormData();
  fd.set("userId", userId);
  fd.set("role", role);
  return fd;
}

describe("updateUserRole server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClaims.mockResolvedValue(claimsFor("admin"));
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    guardFrom.mockReturnValue({ select: guardSelect });
    guardSelect.mockReturnValue({ eq: guardEq });
    guardEq.mockReturnValue({ maybeSingle: guardMaybeSingle });
    guardMaybeSingle.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });

    mockCreateAdminClient.mockReturnValue({ from: mockFrom });
    mockFrom.mockReturnValue({ update: mockUpdate });
    mockUpdate.mockReturnValue({ eq: mockEq });
    mockEq.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ maybeSingle: mockMaybeSingle });
    mockMaybeSingle.mockResolvedValue({ data: { id: USER_ID }, error: null });
  });

  it("denies anonymous callers before touching the database", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    await expect(
      updateUserRole(null, toFormData(USER_ID, "admin")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/auth/sign-in");
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("denies customers before touching the database", async () => {
    mockGetClaims.mockResolvedValue(claimsFor("customer"));
    guardMaybeSingle.mockResolvedValue({
      data: { role: "customer" },
      error: null,
    });

    await expect(
      updateUserRole(null, toFormData(USER_ID, "admin")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("rejects an invalid role", async () => {
    const result = await updateUserRole(null, toFormData(USER_ID, "owner"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("role");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects a missing user id", async () => {
    const result = await updateUserRole(null, toFormData("  ", "admin"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("user");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("does not let an admin change their own role", async () => {
    const result = await updateUserRole(null, toFormData(ADMIN_ID, "customer"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("your own");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("reports a missing target and skips revalidation", async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const result = await updateUserRole(null, toFormData(USER_ID, "admin"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("no longer exists");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("reports a database failure", async () => {
    mockMaybeSingle.mockResolvedValue({
      data: null,
      error: { message: "denied" },
    });

    const result = await updateUserRole(null, toFormData(USER_ID, "admin"));

    expect(result.data).toBeNull();
    expect(result.error).toContain("Unable to update");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("updates another user's role and revalidates the list", async () => {
    const result = await updateUserRole(null, toFormData(USER_ID, "admin"));

    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockUpdate).toHaveBeenCalledWith({ role: "admin" });
    expect(mockEq).toHaveBeenCalledWith("id", USER_ID);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/users");
    expect(result).toEqual({
      error: null,
      data: { userId: USER_ID, role: "admin" },
    });
  });
});
