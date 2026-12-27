"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthField } from "@/components/auth/auth-field";
import {
  AuthError,
  AuthHeading,
  AuthPrimaryLink,
  AuthSubmit,
  AuthSuccess,
  AuthSwitch,
} from "@/components/auth/auth-shell";
import { Skeleton } from "@/components/feedback/skeleton";
import type { ResetPasswordState } from "@/app/auth/reset-password/action";
import { createClient } from "@/lib/supabase/client";
import {
  MIN_PASSWORD_LENGTH,
  passwordsMismatch,
} from "@/lib/auth/password";
import {
  parseRecoveryLink,
  type RecoveryLink,
} from "@/lib/auth/recovery-link";

type RecoveryStatus = "verifying" | "ready" | "invalid";

const RECOVERY_SESSION_KEY = "fp_password_recovery_active";
let inFlightVerification: Promise<RecoveryStatus> | null = null;

async function verifyOtpToken(
  supabase: ReturnType<typeof createClient>,
  tokenHash: string,
): Promise<boolean> {
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });
  return !error;
}

async function exchangeImplicitSession(
  supabase: ReturnType<typeof createClient>,
  intent: Extract<RecoveryLink, { kind: "session" }>,
): Promise<boolean> {
  const { error } = await supabase.auth.setSession({
    access_token: intent.accessToken,
    refresh_token: intent.refreshToken,
  });
  return !error;
}

function clearRecoveryUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("token_hash");
  url.searchParams.delete("type");
  url.searchParams.delete("code");
  url.searchParams.delete("access_token");
  url.searchParams.delete("refresh_token");
  url.hash = "";
  window.history.replaceState(window.history.state, "", url.toString());
}

function verifyRecoverySession(): Promise<RecoveryStatus> {
  if (inFlightVerification) {
    return inFlightVerification;
  }

  const promise = (async (): Promise<RecoveryStatus> => {
    const intent = parseRecoveryLink(
      window.location.search,
      window.location.hash,
    );

    if (intent.kind === "error") {
      sessionStorage.removeItem(RECOVERY_SESSION_KEY);
      return "invalid";
    }

    const supabase = createClient();

    if (intent.kind === "token_hash" || intent.kind === "session") {
      const ok =
        intent.kind === "token_hash"
          ? await verifyOtpToken(supabase, intent.tokenHash)
          : await exchangeImplicitSession(supabase, intent);

      if (ok) {
        clearRecoveryUrl();
        sessionStorage.setItem(RECOVERY_SESSION_KEY, "1");
        return "ready";
      }

      sessionStorage.removeItem(RECOVERY_SESSION_KEY);
      return "invalid";
    }

    if (intent.kind === "code") {
      // createBrowserClient exchanges ?code= during _initialize() and strips it
      // from window.location.search once exchanged; getUser() awaits init.
      const { data, error } = await supabase.auth.getUser();
      const codeStillPresent = new URLSearchParams(window.location.search).has(
        "code",
      );
      if (!codeStillPresent && !error && data.user) {
        sessionStorage.setItem(RECOVERY_SESSION_KEY, "1");
        return "ready";
      }
      sessionStorage.removeItem(RECOVERY_SESSION_KEY);
      return "invalid";
    }

    if (sessionStorage.getItem(RECOVERY_SESSION_KEY) === "1") {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user) {
        return "ready";
      }
      sessionStorage.removeItem(RECOVERY_SESSION_KEY);
    }

    return "invalid";
  })().finally(() => {
    inFlightVerification = null;
  });

  inFlightVerification = promise;
  return promise;
}

/**
 * Reset-password form matching the FoleyPix auth card.
 *
 * Exchanges the Supabase recovery callback (PKCE `code` or `token_hash`)
 * before letting the visitor set a new password.
 */
export function ResetPasswordForm({
  action,
}: {
  action: (
    prevState: ResetPasswordState | null,
    formData: FormData,
  ) => Promise<ResetPasswordState>;
}) {
  const [recoveryStatus, setRecoveryStatus] =
    useState<RecoveryStatus>("verifying");
  const [state, formAction, isPending] = useActionState(action, null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const router = useRouter();

  const confirmPasswordError = passwordsMismatch(password, confirmPassword)
    ? "Password and confirmation do not match."
    : undefined;

  useEffect(() => {
    let cancelled = false;
    verifyRecoverySession().then((status) => {
      if (!cancelled) {
        setRecoveryStatus(status);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!state?.data) return;
    sessionStorage.removeItem(RECOVERY_SESSION_KEY);
    router.refresh();
  }, [state, router]);

  if (state?.data) {
    const destination =
      state.data.role === "admin" ? "/admin" : "/equipment";
    const destinationLabel =
      state.data.role === "admin"
        ? "Go to Admin Dashboard"
        : "Browse Equipment";

    return (
      <>
        <AuthHeading
          title="Password Updated"
          subtitle="Your new password is active"
        />

        <AuthSuccess>
          {state.data.othersSignedOut
            ? "Your password has been updated and all other sessions have been signed out."
            : "Your password has been updated. You may need to sign in again on other devices."}
        </AuthSuccess>

        <AuthPrimaryLink href={destination}>
          {destinationLabel}
        </AuthPrimaryLink>
      </>
    );
  }

  if (recoveryStatus === "verifying") {
    return (
      <>
        <AuthHeading
          title="Reset Password"
          subtitle="Choose a new password for your account"
        />

        <div
          role="status"
          className="flex flex-col items-center gap-3 border border-border bg-muted/50 px-6 py-8 text-center"
        >
          <Skeleton className="w-24 h-24 rounded-full mb-2" />
          <p className="text-sm text-muted-foreground">Verifying your reset link…</p>
        </div>
      </>
    );
  }

  if (recoveryStatus === "invalid") {
    return (
      <>
        <AuthHeading
          title="Reset Link Invalid"
          subtitle="We could not verify this password reset link"
        />

        <AuthError>
          This password reset link is invalid, expired, or was opened in a
          different browser. Please request a new reset link.
        </AuthError>

        <AuthPrimaryLink href="/auth/forgot-password">
          Request New Reset Link
        </AuthPrimaryLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title="Reset Password"
        subtitle="Choose a new password for your account"
      />

      {state?.error ? <AuthError>{state.error}</AuthError> : null}

      <form action={formAction} className="space-y-5">
        <AuthField
          label="New password"
          name="password"
          type="password"
          placeholder="Min. 8 characters"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={setPassword}
          error={state?.fieldErrors?.password}
        />
        <AuthField
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          placeholder="Repeat password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={confirmPasswordError}
        />

        <div className="pt-3">
          <AuthSubmit pending={isPending} pendingLabel="Updating password…">
            Update Password
          </AuthSubmit>
        </div>
      </form>
    </>
  );
}

export function ResetPasswordFooter() {
  return (
    <AuthSwitch
      prompt="Remember your password?"
      label="Sign In"
      href="/auth/sign-in"
    />
  );
}
