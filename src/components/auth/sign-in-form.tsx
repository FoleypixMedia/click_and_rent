"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  AuthError,
  AuthField,
  AuthHeading,
  AuthSubmit,
  AuthSwitch,
} from "@/components/auth/auth-shell";
import type { SignInState } from "@/app/auth/sign-in/action";

/**
 * Sign-in form matching the comp: email, password, one full-width action.
 *
 * A single generic error is shown for every failure, so the form cannot be
 * used to enumerate registered addresses.
 */
export function SignInForm({
  action,
}: {
  action: (
    prevState: SignInState | null,
    formData: FormData,
  ) => Promise<SignInState>;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const router = useRouter();

  useEffect(() => {
    if (!state?.data) return;
    router.replace(state.data.role === "admin" ? "/admin" : "/equipment");
    router.refresh();
  }, [state, router]);

  return (
    <>
      <AuthHeading
        title="Sign In"
        subtitle="Access your account and bookings"
      />

      {state?.error ? <AuthError>{state.error}</AuthError> : null}

      <form action={formAction} className="space-y-5">
        <AuthField
          label="Email address"
          name="email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          required
        />
        <AuthField
          label="Password"
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
        />

        <div className="pt-3">
          <AuthSubmit pending={isPending} pendingLabel="Signing in…">
            Sign In
          </AuthSubmit>
        </div>
      </form>
    </>
  );
}

export function SignInFooter() {
  return (
    <AuthSwitch
      prompt="Don't have an account?"
      label="Register"
      href="/auth/register"
    />
  );
}
