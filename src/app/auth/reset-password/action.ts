"use server";

/**
 * Set a new password during an active Supabase recovery session.
 *
 * Per ADR-0002, enforces the 8-character password minimum, updates the user's
 * password via Supabase Auth, and signs out all other sessions afterwards.
 */
import { createClient } from "@/lib/supabase/server";
import {
  MIN_PASSWORD_LENGTH,
  passwordUpdateErrorMessage,
  signOutOtherSessions,
} from "@/lib/auth/password";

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

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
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
    const mapped = passwordUpdateErrorMessage(error);
    if (mapped) {
      return { error: mapped, data: null };
    }
    return {
      error:
        error?.message ??
        "Unable to update password. Please request a new reset link.",
      data: null,
    };
  }

  // Invalidate any sessions on other devices while keeping the current one
  // (ADR-0001).
  const othersSignedOut = await signOutOtherSessions(supabase);

  const role =
    (data.user.app_metadata?.role as "customer" | "admin" | undefined) ??
    "customer";

  return {
    error: null,
    data: { role, othersSignedOut },
  };
}
