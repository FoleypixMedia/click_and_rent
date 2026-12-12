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
  | { error: null; data: { message: string } }
  | { error: string; data: null };

const GENERIC_SUCCESS =
  "If an account exists for that email address, a password reset link is on its way. Check your inbox and spam folder.";

async function getAppOrigin(): Promise<string> {
  try {
    const headerStore = await headers();
    const originHeader = headerStore.get("origin");
    if (originHeader) {
      return new URL(originHeader).origin;
    }

    const rawHost =
      headerStore.get("x-forwarded-host") ?? headerStore.get("host");
    const host = rawHost?.split(",")[0]?.trim();
    if (host) {
      const rawProto = headerStore.get("x-forwarded-proto");
      const proto =
        rawProto?.split(",")[0]?.trim() ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return new URL(`${proto}://${host}`).origin;
    }
  } catch {
    // Outside a Next.js request context (e.g. unit tests) or malformed header.
  }

  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export async function requestPasswordReset(
  _prevState: ForgotPasswordState | null,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = ((formData.get("email") as string) ?? "").trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address.", data: null };
  }

  const origin = await getAppOrigin();
  const redirectTo = `${origin}/auth/reset-password`;

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });

  return {
    error: null,
    data: { message: GENERIC_SUCCESS },
  };
}
