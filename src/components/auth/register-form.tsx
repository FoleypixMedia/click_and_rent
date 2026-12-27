"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthField } from "@/components/auth/auth-field";
import {
  AuthError,
  AuthHeading,
  AuthSubmit,
  AuthSwitch,
} from "@/components/auth/auth-shell";
import type { RegisterState } from "@/app/auth/register/action";
import { signInHref } from "@/lib/auth/next";
import {
  MIN_PASSWORD_LENGTH,
  passwordsMismatch,
} from "@/lib/auth/password";

/**
 * Create-account form, matching the auth screenshot: full name, email,
 * phone, password and confirmation, with a full-width primary action.
 *
 * The password placeholder follows ADR-0002 (eight-character minimum) rather
 * than the six shown in the visual comp.
 */
export function RegisterForm({
  action,
  next = null,
}: {
  action: (
    prevState: RegisterState | null,
    formData: FormData,
  ) => Promise<RegisterState>;
  next?: string | null;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const router = useRouter();

  const confirmPasswordError = passwordsMismatch(password, confirmPassword)
    ? "Password and confirmation do not match."
    : undefined;

  // Auto-login is on, so a successful sign-up already has a session. Send the
  // new account to the surface for its role.
  useEffect(() => {
    if (!state?.data) return;
    router.replace(
      state.data.next ??
        (state.data.role === "admin" ? "/admin" : "/equipment"),
    );
    router.refresh();
  }, [state, router]);

  return (
    <>
      <AuthHeading
        title="Create Account"
        subtitle="Join FoleyPix to book services and rent equipment"
      />

      {state?.error ? <AuthError>{state.error}</AuthError> : null}

      <form action={formAction} className="space-y-5">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <AuthField
          label="Full name"
          name="fullName"
          placeholder="Juan dela Cruz"
          autoComplete="name"
          required
          error={state?.fieldErrors?.fullName}
        />
        <AuthField
          label="Email address"
          name="email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={state?.fieldErrors?.email}
        />
        <AuthField
          label="Phone number"
          name="phone"
          type="tel"
          placeholder="09123456789"
          autoComplete="tel"
          error={state?.fieldErrors?.phone}
        />
        <AuthField
          label="Password"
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
          label="Confirm password"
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
          <AuthSubmit pending={isPending} pendingLabel="Creating account…">
            Create Account
          </AuthSubmit>
        </div>
      </form>

      <noscript>
        <p className="mt-6 text-sm text-muted-foreground">
          JavaScript is required to create an account.
        </p>
      </noscript>
    </>
  );
}

export function RegisterFooter({ next = null }: { next?: string | null }) {
  return (
    <AuthSwitch
      prompt="Already have an account?"
      label="Sign In"
      href={signInHref(next)}
    />
  );
}
