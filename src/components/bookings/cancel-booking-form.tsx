"use client";

import { useActionState } from "react";
import {
  cancelBooking,
  type CancelBookingState,
} from "@/app/bookings/[reference]/cancel-action";

/**
 * Customer self-service cancellation for pending or confirmed bookings, with
 * an optional note that becomes part of the status timeline.
 */
export function CancelBookingForm({
  rentalId,
  reference,
}: {
  rentalId: string;
  reference: string;
}) {
  const [state, formAction, isPending] = useActionState<
    CancelBookingState | null,
    FormData
  >(cancelBooking, null);
  const fieldErrors =
    state && "fieldErrors" in state ? state.fieldErrors : undefined;

  return (
    <section
      aria-labelledby="cancel-booking-heading"
      className="mt-10 rounded-xl border border-destructive/30 bg-card p-5 sm:p-6"
    >
      <h2
        id="cancel-booking-heading"
        className="font-display text-xl font-bold tracking-tight uppercase"
      >
        Cancel booking
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Cancelling releases the selected units and cannot be undone. You can
        add an optional note for the rental team.
      </p>

      {state?.error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {state.error}
        </p>
      ) : null}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="rentalId" value={rentalId} />
        <input type="hidden" name="reference" value={reference} />
        <div>
          <label
            htmlFor="cancel-note"
            className="block text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase"
          >
            Note (optional)
          </label>
          <textarea
            id="cancel-note"
            name="note"
            rows={3}
            maxLength={500}
            aria-invalid={fieldErrors?.note ? true : undefined}
            aria-describedby={
              fieldErrors?.note ? "cancel-note-error" : undefined
            }
            placeholder="Let the rental team know why you are cancelling."
            className="mt-2 w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
          {fieldErrors?.note ? (
            <p
              id="cancel-note-error"
              className="mt-1.5 text-xs text-destructive"
            >
              {fieldErrors.note}
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-destructive/40 bg-destructive/10 px-4 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Cancelling booking…" : "Cancel booking"}
        </button>
      </form>
    </section>
  );
}
