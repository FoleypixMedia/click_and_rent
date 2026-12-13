"use client";

import { useActionState, useState } from "react";
import { AccountField } from "@/components/account/account-field";
import { isDeletionConfirmed } from "@/lib/account/delete-confirmation";
import type { DeleteAccountState } from "@/app/account/delete-action";

function TrashIcon() {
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
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

/**
 * Danger zone for deleting the signed-in account.
 *
 * Typing the account email is required before the destructive button enables,
 * and the server action re-checks the same rule. Deleting removes the auth
 * user, profile, and sessions, then redirects to the signed-out home.
 */
export function DeleteAccountCard({
  action,
  email,
}: {
  action: (
    prevState: DeleteAccountState | null,
    formData: FormData,
  ) => Promise<DeleteAccountState>;
  email: string;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const [confirmation, setConfirmation] = useState("");
  const confirmed = isDeletionConfirmed(email, confirmation);

  return (
    <section className="rounded-2xl border border-destructive/30 bg-card p-7 sm:p-9">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-destructive">
          <TrashIcon />
        </span>
        <div>
          <h2 className="font-display text-2xl leading-none font-bold">
            Delete Account
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Permanently remove your account, profile, and every active session.
            This cannot be undone.
          </p>
        </div>
      </div>

      <details className="group mt-6 rounded-lg border border-destructive/30">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/5 [&::-webkit-details-marker]:hidden">
          Delete my account
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4 transition-transform group-open:rotate-180"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>

        <form
          action={formAction}
          className="space-y-5 border-t border-destructive/30 px-4 py-5"
        >
          {state?.error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {state.error}
            </p>
          ) : null}

          <AccountField
            label="Confirm your email"
            name="confirmation"
            type="email"
            value={confirmation}
            onChange={setConfirmation}
            autoComplete="off"
            required
            helper={
              <>
                Type{" "}
                <span className="font-medium text-foreground">{email}</span> to
                confirm deletion.
              </>
            }
          />

          <button
            type="submit"
            disabled={isPending || !confirmed}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-destructive px-6 text-sm font-semibold text-white transition-colors hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Deleting account…" : "Delete Account"}
          </button>
        </form>
      </details>
    </section>
  );
}
