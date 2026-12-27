"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthField } from "@/components/auth/auth-field";
import {
  AuthError,
  AuthHeading,
  AuthSubmit,
  AuthSwitch,
} from "@/components/auth/auth-shell";
import type { SignInState } from "@/app/auth/sign-in/action";
import { registerHref } from "@/lib/auth/next";

/**
 * Sign-in form matching the comp: email, password, one full-width action.
 *
 * A single generic error is shown for every failure, so the form cannot be
 * used to enumerate registered addresses.
 */
export function SignInForm({
  action,
  next = null,
}: {
  action: (
    prevState: SignInState | null,
    formData: FormData,
  ) => Promise<SignInState>;
  next?: string | null;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const router = useRouter();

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
        title="Sign In"
        subtitle="Access your account and bookings"
      />

      {state?.error ? <AuthError>{state.error}</AuthError> : null}

      <form action={formAction} className="space-y-5">
        {next ? <input type="hidden" name="next" value={next} /> : null}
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
          label="Password"
          labelAction={
            <Link
              href="/auth/forgot-password"
              className="text-xs font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Forgot password?
            </Link>
          }
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          required
          error={state?.fieldErrors?.password}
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

export function SignInFooter({ next = null }: { next?: string | null }) {
  return (
    <AuthSwitch
      prompt="Don't have an account?"
      label="Register"
      href={registerHref(next)}
    />
  );
}
