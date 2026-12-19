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
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

export async function resetPassword(
  _prevState: ResetPasswordState | null,
  formData: FormData,
): Promise<ResetPasswordState> {
  const password = (formData.get("password") as string) ?? "";
  const confirmPassword = (formData.get("confirmPassword") as string) ?? "";
  const fieldErrors: Record<string, string> = {};

  if (password.length < MIN_PASSWORD_LENGTH) {
    fieldErrors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (password !== confirmPassword) {
    fieldErrors.confirmPassword = "Password and confirmation do not match.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors,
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
