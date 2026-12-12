"use server";

/**
 * Set a new password during an active Supabase recovery session.
 *
 * Per ADR-0002, enforces the 8-character password minimum, updates the user's
 * password via Supabase Auth, and signs out all other sessions afterwards.
 */
import { createClient } from "@/lib/supabase/server";

export type ResetPasswordState =
  | {
      error: null;
      data: { role: "customer" | "admin"; othersSignedOut: boolean };
    }
  | { error: string; data: null };

export async function resetPassword(
  _prevState: ResetPasswordState | null,
  formData: FormData,
): Promise<ResetPasswordState> {
  const password = (formData.get("password") as string) ?? "";
  const confirmPassword = (formData.get("confirmPassword") as string) ?? "";

  if (password.length < 8) {
    return {
      error: "Password must be at least 8 characters.",
      data: null,
    };
  }

  if (password !== confirmPassword) {
    return {
      error: "Password and confirm password do not match.",
      data: null,
    };
  }

  const supabase = await createClient();

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      error:
        "Your password reset link is invalid or has expired. Please request a new one.",
      data: null,
    };
  }

  const { data, error } = await supabase.auth.updateUser({ password });

  if (error || !data.user) {
    const message = (error?.message ?? "").toLowerCase();
    if (
      error?.code === "same_password" ||
      message.includes("different from the old password")
    ) {
      return {
        error: "New password must be different from your current password.",
        data: null,
      };
    }
    if (error?.code === "weak_password") {
      return {
        error: "Please choose a stronger password (at least 8 characters).",
        data: null,
      };
    }
    return {
      error:
        error?.message ??
        "Unable to update password. Please request a new reset link.",
      data: null,
    };
  }

  // Invalidate any sessions on other devices while keeping the current one.
  // A failed sign-out must not fail the password change, but the UI must not
  // claim sessions were ended when they weren't.
  let othersSignedOut = true;
  try {
    const { error: signOutError } = await supabase.auth.signOut({
      scope: "others",
    });
    othersSignedOut = !signOutError;
  } catch {
    othersSignedOut = false;
  }

  const role =
    (data.user.app_metadata?.role as "customer" | "admin" | undefined) ??
    "customer";

  return {
    error: null,
    data: { role, othersSignedOut },
  };
}
