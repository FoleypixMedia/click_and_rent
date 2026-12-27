"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  transitionRentalBooking,
  type TransitionBookingState,
} from "@/app/admin/rental-equipment/[reference]/transition-action";
import {
  BOOKING_STATUS_LABELS,
  allowedBookingTransitions,
  bookingTransitionLabel,
  type BookingStatus,
} from "@/lib/bookings/status";

/**
 * Admin lifecycle controls for one rental booking. Only allowed next statuses
 * are offered; the database still enforces the transition graph and logs the
 * actor + optional note.
 */
export function BookingTransitionForm({
  rentalId,
  reference,
  status,
}: {
  rentalId: string;
  reference: string;
  status: BookingStatus;
}) {
  const [state, formAction, isPending] = useActionState<
    TransitionBookingState | null,
    FormData
  >(transitionRentalBooking, null);
  const fieldErrors =
    state && "fieldErrors" in state ? state.fieldErrors : undefined;
  const router = useRouter();

  useEffect(() => {
    if (state?.data) router.refresh();
  }, [state, router]);

  const transitions = allowedBookingTransitions(status);

  if (transitions.length === 0) {
    return (
      <section
        aria-labelledby="booking-transition-heading"
        className="mt-10 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        <h2
          id="booking-transition-heading"
          className="font-display text-xl font-bold tracking-tight uppercase"
        >
          Update status
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This booking is {BOOKING_STATUS_LABELS[status].toLowerCase()}. No
          further status changes are available.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="booking-transition-heading"
      className="mt-10 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <h2
        id="booking-transition-heading"
        className="font-display text-xl font-bold tracking-tight uppercase"
      >
        Update status
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Move this booking to an allowed next status. The change is recorded in
        the status timeline with your admin account.
      </p>

      {state?.error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {state.error}
        </p>
      ) : null}
      {state?.data ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent"
        >
          Booking status updated to{" "}
          {BOOKING_STATUS_LABELS[state.data.status]}.
        </p>
      ) : null}

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="rentalId" value={rentalId} />
        <input type="hidden" name="reference" value={reference} />
        <div>
          <label
            htmlFor="transition-note"
            className="block text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase"
          >
            Note (optional)
          </label>
          <textarea
            id="transition-note"
            name="note"
            rows={3}
            maxLength={500}
            aria-invalid={fieldErrors?.note ? true : undefined}
            aria-describedby={
              fieldErrors?.note ? "transition-note-error" : undefined
            }
            placeholder="Add context for the customer timeline."
            className="mt-2 w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
          {fieldErrors?.note ? (
            <p
              id="transition-note-error"
              className="mt-1.5 text-xs text-destructive"
            >
              {fieldErrors.note}
            </p>
          ) : null}
        </div>
        {fieldErrors?.toStatus ? (
          <p className="text-xs text-destructive">{fieldErrors.toStatus}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {transitions.map((nextStatus) => {
            const isDestructive =
              nextStatus === "cancelled" || nextStatus === "expired";
            return (
              <button
                key={nextStatus}
                type="submit"
                name="toStatus"
                value={nextStatus}
                disabled={isPending}
                className={`inline-flex h-10 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  isDestructive
                    ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
                    : "border-border bg-background text-foreground hover:bg-muted"
                }`}
              >
                {isPending
                  ? `${bookingTransitionLabel(status, nextStatus)}…`
                  : bookingTransitionLabel(status, nextStatus)}
              </button>
            );
          })}
        </div>
      </form>
    </section>
  );
}
