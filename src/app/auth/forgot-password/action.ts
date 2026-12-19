"use server";

/**
 * Request a password reset link for an email address.
 *
 * Per ADR-0002 and ADR-0004, always returns the same neutral success message
 * once the email format is valid so the form cannot be used to enumerate
 * registered accounts or probe mail delivery.
 */
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type ForgotPasswordState =
  | {
      error: null;
      data: { message: string };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

const GENERIC_SUCCESS =
  "If an account exists for that email address, a password reset link is on its way. Check your inbox and spam folder.";

const DEFAULT_ORIGIN = "http://localhost:3000";

function configuredOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  if (!raw) return null;

  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

async function getAppOrigin(): Promise<string> {
  const configured = configuredOrigin();
  if (configured) return configured;

  try {
    const headerStore = await headers();
    const originHeader = headerStore.get("origin");
    if (originHeader) {
      return new URL(originHeader).origin;
    }
  } catch {
    // Outside a Next.js request context (e.g. unit tests).
  }

  return DEFAULT_ORIGIN;
}

export async function requestPasswordReset(
  _prevState: ForgotPasswordState | null,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = ((formData.get("email") as string) ?? "").trim().toLowerCase();

  const fieldErrors: Record<string, string> = {};

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = "Please enter a valid email address.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please fix the field marked below and try again.", data: null, fieldErrors };
  }

  const origin = await getAppOrigin();
  const redirectTo = `${origin}/auth/reset-password`;

  const supabase = await createClient();
  try {
    await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  } catch (error) {
    // Still generic: a thrown transport error must not reveal whether the
    // address exists or whether delivery succeeded.
    console.error("Password reset request failed", error);
  }

  return {
    error: null,
    data: { message: GENERIC_SUCCESS },
  };
}
