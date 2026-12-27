import Link from "next/link";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/bookings/booking-badges";
import {
  bookingTotal,
  bookingUnitCount,
  bookingWindow,
  type Booking,
  type BookingHistory,
} from "@/lib/bookings/booking";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

function BookingCard({ booking }: { booking: Booking }) {
  const rentalWindow = bookingWindow(booking.items);
  const rentalWindowLabel = rentalWindow
    ? formatSelectedDates(rentalWindow.startDate, rentalWindow.endDate)
    : null;
  const unitCount = bookingUnitCount(booking.items);
  const total = bookingTotal(booking.items);
  const detailHref = `/bookings/${booking.reference}`;

  return (
    <article className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Booking reference
          </p>
          <h3 className="mt-1 font-mono text-base font-bold tracking-wide text-foreground">
            <Link href={detailHref} className="hover:underline">
              {booking.reference}
            </Link>
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <BookingStatusBadge status={booking.status} />
          <PaymentStatusBadge status={booking.paymentStatus} />
        </div>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Rental window
          </dt>
          <dd className="mt-1 font-medium text-foreground">
            {rentalWindowLabel ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Equipment
          </dt>
          <dd className="mt-1 font-medium text-foreground">
            {booking.items.length === 0
              ? "—"
              : `${unitCount} ${unitCount === 1 ? "unit" : "units"}`}
          </dd>
        </div>
      </dl>

      {booking.items.length > 0 ? (
        <ul className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm text-muted-foreground">
          {booking.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-4">
              <span className="min-w-0 truncate text-foreground">
                {item.equipmentName}
              </span>
              <span className="shrink-0">× {item.quantity}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {booking.status === "pending" && booking.holdExpiresAt ? (
        <p className="mt-4 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          Hold expires{" "}
          <span className="font-semibold text-foreground">
            {formatDateTime(booking.holdExpiresAt)}
          </span>
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          Total{" "}
          <span className="font-display text-lg font-bold text-foreground">
            {formatCurrency(total)}
          </span>
        </p>
        <Link
          href={detailHref}
          className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          View details
        </Link>
      </div>
    </article>
  );
}

function BookingSection({
  id,
  title,
  emptyMessage,
  bookings,
}: {
  id: string;
  title: string;
  emptyMessage: string;
  bookings: ReadonlyArray<Booking>;
}) {
  const headingId = `${id}-heading`;
  const countLabel = `${bookings.length} ${
    bookings.length === 1 ? "booking" : "bookings"
  }`;

  return (
    <section aria-labelledby={headingId} className="mt-10 first:mt-0">
      <div className="flex items-center gap-3">
        <h2
          id={headingId}
          className="font-display text-2xl font-bold tracking-tight uppercase"
        >
          {title}
        </h2>
        <span
          aria-label={countLabel}
          className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground"
        >
          {bookings.length}
        </span>
      </div>

      {bookings.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {bookings.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </div>
      )}
    </section>
  );
}

export function BookingList({ history }: { history: BookingHistory }) {
  if (history.current.length === 0 && history.past.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
        </span>
        <h2 className="mt-5 font-display text-xl font-semibold uppercase">
          No bookings yet
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          When you reserve rental equipment, it will appear here with its
          dates, status, and payment status.
        </p>
        <Link
          href="/equipment"
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Browse equipment
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <BookingSection
        id="current-bookings"
        title="Current"
        emptyMessage="No current bookings."
        bookings={history.current}
      />
      <BookingSection
        id="past-bookings"
        title="Past"
        emptyMessage="No past bookings yet."
        bookings={history.past}
      />
    </div>
  );
}
