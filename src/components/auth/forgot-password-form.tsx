"use client";

import { useActionState, useState } from "react";
import { AuthField } from "@/components/auth/auth-field";
import {
  AuthError,
  AuthHeading,
  AuthPrimaryLink,
  AuthSubmit,
  AuthSuccess,
  AuthSwitch,
} from "@/components/auth/auth-shell";
import type { ForgotPasswordState } from "@/app/auth/forgot-password/action";

type ForgotPasswordAction = (
  prevState: ForgotPasswordState | null,
  formData: FormData,
) => Promise<ForgotPasswordState>;

/**
 * Forgot-password form matching the FoleyPix auth card.
 *
 * Displays a neutral confirmation state after submission without revealing
 * whether the entered address belongs to an account.
 */
export function ForgotPasswordForm({
  action,
}: {
  action: ForgotPasswordAction;
}) {
  const [attempt, setAttempt] = useState(0);

  return (
    <ForgotPasswordCard
      key={attempt}
      action={action}
      onReset={() => setAttempt((count) => count + 1)}
    />
  );
}

function ForgotPasswordCard({
  action,
  onReset,
}: {
  action: ForgotPasswordAction;
  onReset: () => void;
}) {
  const [state, formAction, isPending] = useActionState(action, null);

  if (state?.data?.message) {
    return (
      <>
        <AuthHeading
          title="Check Your Email"
          subtitle="Reset instructions have been requested"
        />

        <AuthSuccess>{state.data.message}</AuthSuccess>

        <AuthPrimaryLink href="/auth/sign-in">Back to Sign In</AuthPrimaryLink>

        <button
          type="button"
          onClick={onReset}
          className="mt-5 w-full text-center text-sm text-muted-foreground underline decoration-1 underline-offset-2 transition-colors hover:text-foreground hover:decoration-2"
        >
          Try a different email
        </button>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title="Forgot Password"
        subtitle="Enter your email to receive a password reset link"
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
          error={state?.fieldErrors?.email}
        />

        <div className="pt-3">
          <AuthSubmit pending={isPending} pendingLabel="Sending link…">
            Send Reset Link
          </AuthSubmit>
        </div>
      </form>
    </>
  );
}

export function ForgotPasswordFooter() {
  return (
    <AuthSwitch
      prompt="Remember your password?"
      label="Sign In"
      href="/auth/sign-in"
    />
  );
}
