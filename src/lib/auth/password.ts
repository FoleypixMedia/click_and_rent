import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Password policy shared by every flow (ADR-0002): length only, no
 * composition rules.
 */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * True once the person has typed a confirmation that differs from the
 * password. An empty confirmation stays quiet so the warning only appears
 * after there is something to compare.
 */
export function passwordsMismatch(
  password: string,
  confirmation: string,
): boolean {
  return confirmation.length > 0 && confirmation !== password;
}

type PasswordUpdateError = { code?: string; message?: string } | null;

/**
 * Maps the two password errors ADR-0001/0002 call out. Anything else returns
 * null so the caller can choose context-appropriate wording (change vs reset).
 */
export function passwordUpdateErrorMessage(
  error: PasswordUpdateError,
): string | null {
  const message = (error?.message ?? "").toLowerCase();

  if (
    error?.code === "same_password" ||
    message.includes("different from the old password")
  ) {
    return "New password must be different from your current password.";
  }

  if (error?.code === "weak_password") {
    return "Please choose a stronger password (at least 8 characters).";
  }

  return null;
}

/**
 * Ends every session except the current one after a password change
 * (ADR-0001). A failed revocation must not fail the change — the password is
 * already updated — but the caller should not claim sessions ended.
 */
export async function signOutOtherSessions(
  supabase: SupabaseClient,
): Promise<boolean> {
  try {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    return !error;
  } catch {
    return false;
  }
}
