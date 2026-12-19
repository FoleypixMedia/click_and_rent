import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockHeaders, mockResetPasswordForEmail } = vi.hoisted(() => ({
  mockHeaders: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
  }),
}));

import { requestPasswordReset } from "@/app/auth/forgot-password/action";

function toFormData(email: string): FormData {
  const fd = new FormData();
  fd.set("email", email);
  return fd;
}

describe("requestPasswordReset server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(
      new Headers({ origin: "https://clickandrent-one.vercel.app" }),
    );
    mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  });

  it("rejects an invalid email without calling Supabase", async () => {
    const result = await requestPasswordReset(null, toFormData("not-an-email"));

    expect(result.data).toBeNull();
    expect(result.error).toBe("Please fix the field marked below and try again.");
    expect(result.fieldErrors).toEqual({
      email: "Please enter a valid email address.",
    });
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("normalizes email and forwards origin/auth/reset-password as redirectTo", async () => {
    const result = await requestPasswordReset(
      null,
      toFormData("  User@Example.COM "),
    );

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "https://clickandrent-one.vercel.app/auth/reset-password",
    });
    expect(result.error).toBeNull();
    expect(result.data?.message).toContain("If an account exists");
  });

  it("ignores x-forwarded-host and falls back to localhost", async () => {
    mockHeaders.mockResolvedValue(
      new Headers({ "x-forwarded-host": "preview.example.com" }),
    );

    await requestPasswordReset(null, toFormData("user@example.com"));

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "http://localhost:3000/auth/reset-password",
    });
  });

  it("prefers NEXT_PUBLIC_SITE_URL over the request origin", async () => {
    const previous = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
    mockHeaders.mockResolvedValue(
      new Headers({ origin: "https://preview.example.com" }),
    );

    try {
      await requestPasswordReset(null, toFormData("user@example.com"));
    } finally {
      if (previous === undefined) {
        delete process.env.NEXT_PUBLIC_SITE_URL;
      } else {
        process.env.NEXT_PUBLIC_SITE_URL = previous;
      }
    }

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "https://example.com/auth/reset-password",
    });
  });

  it("returns the same neutral success message even when Supabase returns an error", async () => {
    const okResult = await requestPasswordReset(
      null,
      toFormData("known@example.com"),
    );

    mockResetPasswordForEmail.mockResolvedValueOnce({
      data: null,
      error: { message: "Rate limit exceeded", status: 429 },
    });

    const limitedResult = await requestPasswordReset(
      null,
      toFormData("unknown@example.com"),
    );

    expect(limitedResult).toEqual(okResult);
  });

  it("still returns the generic message when Supabase throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockResetPasswordForEmail.mockRejectedValueOnce(
      new Error("network failure"),
    );

    const result = await requestPasswordReset(
      null,
      toFormData("known@example.com"),
    );

    expect(result.error).toBeNull();
    expect(result.data?.message).toContain("If an account exists");
    errorSpy.mockRestore();
  });

  it("returns an identical result for an existing and a non-existing email", async () => {
    mockResetPasswordForEmail
      .mockResolvedValueOnce({ data: { user: { id: "user-1" } }, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Email not found", status: 400 },
      });

    const existing = await requestPasswordReset(
      null,
      toFormData("known@example.com"),
    );
    const missing = await requestPasswordReset(
      null,
      toFormData("nobody@example.com"),
    );

    expect(missing).toEqual(existing);
    expect(existing.data?.message).toContain("If an account exists");
  });
});
