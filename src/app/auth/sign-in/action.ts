"use server";

/**
 * Sign an existing visitor in with email and password.
 *
 * Failures collapse to one generic message so the form never reveals whether
 * an email is registered. The role is read from the signed JWT's app metadata
 * (mirrored by the profiles trigger), never from user-editable metadata.
 */
import { safeNextPath } from "@/lib/auth/next";
import { createClient } from "@/lib/supabase/server";

export type SignInState =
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

const GENERIC_ERROR = "Invalid email or password.";

export async function signIn(
  _prevState: SignInState | null,
  formData: FormData,
): Promise<SignInState> {
  const email = ((formData.get("email") as string) ?? "").trim().toLowerCase();
  const password = (formData.get("password") as string) ?? "";
  const next = safeNextPath(formData.get("next"));
  const fieldErrors: Record<string, string> = {};

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = "Please enter a valid email address.";
  }
  if (password.length === 0) {
    fieldErrors.password = "Please enter your password.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: GENERIC_ERROR, data: null, fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { error: GENERIC_ERROR, data: null };
  }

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
