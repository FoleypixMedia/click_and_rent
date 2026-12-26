"use client";

import { useActionState, useState } from "react";
import {
  ACCOUNT_PRIMARY_BUTTON,
  AccountField,
} from "@/components/account/account-field";
import { FormError } from "@/components/account/form-error";
import type { ChangePasswordState } from "@/app/account/action";
import {
  MIN_PASSWORD_LENGTH,
  passwordsMismatch,
} from "@/lib/auth/password";

function KeyIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <circle cx="7.5" cy="15.5" r="3.5" />
      <path d="m10 13 9-9M17 4l3 3M14 7l3 3" />
    </svg>
  );
}

/**
 * Change-password card matching the profile mock.
 *
 * Re-authenticates with the current password and signs out other sessions, as
 * decided in ADR-0001. The form clears its fields after a successful change.
 */
export function PasswordCard({
  action,
}: {
  action: (
    prevState: ChangePasswordState | null,
    formData: FormData,
  ) => Promise<ChangePasswordState>;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [state, formAction, isPending] = useActionState(
    async (
      prevState: ChangePasswordState | null,
      formData: FormData,
    ): Promise<ChangePasswordState> => {
      const result = await action(prevState, formData);
      if (!result.error) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
      return result;
    },
    null,
  );

  const confirmPasswordError = passwordsMismatch(newPassword, confirmPassword)
    ? "New password and confirmation do not match."
    : undefined;

  return (
    <section className="rounded-2xl border border-border bg-card p-7 sm:p-9">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-foreground">
          <KeyIcon />
        </span>
        <div>
          <h2 className="font-display text-2xl leading-none font-bold">
            Change Password
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Current-password confirmation is required. Passwords stay hidden
            until you choose to show them and are never logged.
          </p>
        </div>
      </div>

      {state?.error ? (
        <FormError className="mt-5">{state.error}</FormError>
      ) : null}

      {state?.data ? (
        <p
          role="status"
          className="mt-5 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
        >
          {state.data.othersSignedOut
            ? "Password changed. All other sessions have been signed out."
            : "Password changed. You may need to sign in again on other devices."}
        </p>
      ) : null}

      <form action={formAction} className="mt-6 space-y-5">
        <AccountField
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={setCurrentPassword}
          error={state?.fieldErrors?.currentPassword}
        />
        <AccountField
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          helper="At least 8 characters."
          value={newPassword}
          onChange={setNewPassword}
          error={state?.fieldErrors?.newPassword}
        />
        <AccountField
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={confirmPasswordError}
        />

        <div className="pt-1">
          <button
            type="submit"
            disabled={isPending}
            className={ACCOUNT_PRIMARY_BUTTON}
          >
            {isPending ? "Updating password…" : "Change Password"}
          </button>
        </div>
      </form>
    </section>
  );
}
