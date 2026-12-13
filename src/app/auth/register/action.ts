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
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

type RegisterState =
  | { error: null; data: { user: { id: string; email: string }; role: "customer" | "admin" } }
  | { error: string; data: null };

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

  // --- Validation -----------------------------------------------------------

  if (!fullName) {
    return { error: "Full name is required.", data: null };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address.", data: null };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      data: null,
    };
  }

  if (password !== confirmPassword) {
    return { error: "Password and confirm password do not match.", data: null };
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
    },
  };
}

export type { RegisterState };
