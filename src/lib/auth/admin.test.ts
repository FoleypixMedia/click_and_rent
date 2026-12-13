import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetClaims, mockFrom, mockSelect, mockEq, mockMaybeSingle, mockRedirect } =
  vi.hoisted(() => ({
    mockGetClaims: vi.fn(),
    mockFrom: vi.fn(),
    mockSelect: vi.fn(),
    mockEq: vi.fn(),
    mockMaybeSingle: vi.fn(),
    mockRedirect: vi.fn(),
  }));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: mockGetClaims },
    from: mockFrom,
  }),
}));

import { requireAdmin } from "@/lib/auth/admin";

function claimsFor(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      claims: {
        sub: "admin-1",
        email: "admin@example.com",
        app_metadata: { role: "admin" },
        user_metadata: { full_name: "Ada Admin" },
        ...overrides,
      },
    },
    error: null,
  };
}

function profileRole(role: string | null) {
  mockMaybeSingle.mockResolvedValue({
    data: role ? { role } : null,
    error: null,
  });
}

describe("requireAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    mockFrom.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ eq: mockEq });
    mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
    profileRole("admin");
  });

  it("sends anonymous visitors to sign-in", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/auth/sign-in");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("sends customers to the customer home", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());
    profileRole("customer");

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("denies a demoted admin even when the token still says admin", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());
    profileRole("customer");

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("allows an admin whose token and profile agree", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());
    profileRole("admin");

    await expect(requireAdmin()).resolves.toMatchObject({ role: "admin" });
  });

  it("denies a promoted admin whose token still says customer", async () => {
    mockGetClaims.mockResolvedValue(
      claimsFor({ app_metadata: { role: "customer" } }),
    );
    profileRole("admin");

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("denies a signed-in user with no profile", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());
    profileRole(null);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("denies when the role cannot be read", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());
    mockMaybeSingle.mockResolvedValue({
      data: null,
      error: { message: "unavailable" },
    });

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("allows an admin and returns their identity", async () => {
    mockGetClaims.mockResolvedValue(claimsFor());

    await expect(requireAdmin()).resolves.toEqual({
      id: "admin-1",
      email: "admin@example.com",
      fullName: "Ada Admin",
      role: "admin",
    });
    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(mockEq).toHaveBeenCalledWith("id", "admin-1");
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("falls back to the email local part when no name is set", async () => {
    mockGetClaims.mockResolvedValue(claimsFor({ user_metadata: {} }));

    const admin = await requireAdmin();

    expect(admin.fullName).toBe("admin");
  });
});
