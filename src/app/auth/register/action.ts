"use server";

/**
 * Register a new visitor.
 *
 * Creates the Supabase Auth user (email confirmation is disabled, so sign-up
 * returns a session immediately), then returns the user, session, and role.
 * The public.profiles row is created by the `on_auth_user_created` trigger
 * (#6), so we don't insert it here.
 *
 * Duplicate email returns a generic error — never reveals whether an account
 * exists (no account enumeration).
 *
 * Signature matches Next.js server actions: `(prevState, formData)`.
 */
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/next";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

type RegisterState =
  | {
      error: null;
      data: {
        user: { id: string; email: string };
        role: "customer" | "admin";
        next: string | null;
      };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

export async function register(
  _prevState: RegisterState | null,
  formData: FormData,
): Promise<RegisterState> {
  // --- Extract fields -------------------------------------------------------

  const fullName = (formData.get("fullName") as string ?? "").trim();
  const email = (formData.get("email") as string ?? "").trim().toLowerCase();
  const phone = (formData.get("phone") as string ?? "").trim();
  const password = formData.get("password") as string ?? "";
  const confirmPassword = formData.get("confirmPassword") as string ?? "";
  const next = safeNextPath(formData.get("next"));

  // --- Validation -----------------------------------------------------------

  const fieldErrors: Record<string, string> = {};

  if (!fullName) {
    fieldErrors.fullName = "Full name is required.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = "Please enter a valid email address.";
  }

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

  // --- Sign up --------------------------------------------------------------

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, phone: phone || undefined },
      // Email confirmation is disabled (ADR-0001), so signUp returns a
      // session immediately. No redirectTo needed here; the client navigates
      // after the action returns.
    },
  });

  if (error || !data.user) {
    // Map common Supabase errors to generic messages so we never leak
    // whether an email is already registered.
    const message = (error?.message ?? "").toLowerCase();
    if (
      message.includes("already registered") ||
      message.includes("user already exists")
    ) {
      return { error: "Unable to create an account with those details. Try again.", data: null };
    }
    return { error: error?.message ?? "Unable to create an account. Try again.", data: null };
  }

  // --- Resolve role ---------------------------------------------------------

  // The profile trigger mirrors role into raw_app_meta_data, so read it from
  // the user's app_metadata. Default to customer.
  const role =
    (data.user.app_metadata?.role as "customer" | "admin" | undefined) ??
    "customer";

  return {
    error: null,
    data: {
      user: { id: data.user.id, email: data.user.email ?? email },
      role,
      next,
    },
  };
}

export type { RegisterState };
