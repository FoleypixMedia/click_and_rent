import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  passwordUpdateErrorMessage,
  signOutOtherSessions,
} from "@/lib/auth/password";

describe("passwordUpdateErrorMessage", () => {
  it("maps the same-password code", () => {
    expect(
      passwordUpdateErrorMessage({ code: "same_password", message: "nope" }),
    ).toContain("different");
  });

  it("maps the same-password message from older auth servers", () => {
    expect(
      passwordUpdateErrorMessage({
        message: "New password should be different from the old password.",
      }),
    ).toContain("different");
  });

  it("maps a weak password", () => {
    expect(
      passwordUpdateErrorMessage({ code: "weak_password", message: "weak" }),
    ).toContain("8");
  });

  it("leaves other errors to the caller", () => {
    expect(
      passwordUpdateErrorMessage({ code: "unknown", message: "boom" }),
    ).toBeNull();
    expect(passwordUpdateErrorMessage(null)).toBeNull();
  });
});

function clientWithSignOut(
  signOut: () => Promise<{ error: { message: string } | null }>,
): SupabaseClient {
  return { auth: { signOut } } as unknown as SupabaseClient;
}

describe("signOutOtherSessions", () => {
  it("signs out every session except the current one", async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });

    await expect(signOutOtherSessions(clientWithSignOut(signOut))).resolves.toBe(
      true,
    );
    expect(signOut).toHaveBeenCalledWith({ scope: "others" });
  });

  it("reports failure when the server rejects the sign-out", async () => {
    const signOut = vi
      .fn()
      .mockResolvedValue({ error: { message: "session_not_found" } });

    await expect(signOutOtherSessions(clientWithSignOut(signOut))).resolves.toBe(
      false,
    );
  });

  it("reports failure when the call throws", async () => {
    const signOut = vi.fn().mockRejectedValue(new Error("offline"));

    await expect(signOutOtherSessions(clientWithSignOut(signOut))).resolves.toBe(
      false,
    );
  });
});
