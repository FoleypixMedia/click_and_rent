import Link from "next/link";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/bookings/booking-badges";
import { CancelBookingForm } from "@/components/bookings/cancel-booking-form";
import { StatusTimeline } from "@/components/bookings/status-timeline";
import {
  bookingTotal,
  bookingWindow,
  itemDays,
  itemLineTotal,
  type Booking,
  type RentalItem,
} from "@/lib/bookings/booking";
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  canCustomerCancelBooking,
} from "@/lib/bookings/status";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

export type BookingFlash = "submitted" | "cancelled" | "expired";

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 px-4 py-3">
      <dt className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function RentalItemCard({ item }: { item: RentalItem }) {
  const datesLabel = formatSelectedDates(item.startDate, item.endDate);
  const days = itemDays(item);
  const lineTotal = itemLineTotal(item);

  return (
    <li className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-foreground">
            {item.equipmentName}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {datesLabel ?? "—"}
            {days !== null ? ` · ${days} ${days === 1 ? "day" : "days"}` : ""}
          </p>
        </div>
        <p className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
          Qty {item.quantity}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">
          {formatCurrency(item.pricePerDay)} / day
          {days !== null ? ` × ${days} × ${item.quantity}` : ""}
        </p>
        <p className="text-sm text-muted-foreground">
          Line total{" "}
          <span className="font-display text-lg font-bold text-foreground">
            {formatCurrency(lineTotal)}
          </span>
        </p>
      </div>
    </li>
  );
}

function BookingFlashNotice({
  flash,
  booking,
}: {
  flash: BookingFlash;
  booking: Booking;
}) {
  if (flash === "submitted") {
    const holdMessage =
      booking.status === "pending" && booking.holdExpiresAt
        ? ` Selected units are held until ${formatDateTime(booking.holdExpiresAt)}.`
        : "";
    return (
      <div
        role="status"
        className="mt-6 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
      >
        <p className="font-semibold">Booking submitted</p>
        <p className="mt-1 text-xs leading-relaxed">
          Your booking reference is {booking.reference}.{holdMessage} Payment
          remains unpaid until handled separately.
        </p>
      </div>
    );
  }

  if (flash === "cancelled") {
    return (
      <div
        role="status"
        className="mt-6 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground"
      >
        <p className="font-semibold">Booking cancelled</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          This booking has been cancelled and its reserved units released.
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="mt-6 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground"
    >
      <p className="font-semibold">Booking expired</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        The hold window for this booking lapsed, so it can no longer be
        continued.
      </p>
    </div>
  );
}

export function BookingDetail({
  booking,
  flash = null,
}: {
  booking: Booking;
  flash?: BookingFlash | null;
}) {
  const rentalWindow = bookingWindow(booking.items);
  const rentalWindowLabel = rentalWindow
    ? formatSelectedDates(rentalWindow.startDate, rentalWindow.endDate)
    : null;
  const total = bookingTotal(booking.items);

  return (
    <div>
      <Link
        href="/bookings"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-3.5"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back to my bookings
      </Link>

      {flash ? <BookingFlashNotice flash={flash} booking={booking} /> : null}

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
            Booking details
          </p>
          <h1 className="mt-3 font-display text-3xl leading-none font-bold tracking-[-0.01em] break-all uppercase sm:text-4xl">
            {booking.reference}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <BookingStatusBadge status={booking.status} />
          <PaymentStatusBadge status={booking.paymentStatus} />
        </div>
      </div>

      <dl className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="Booking status"
          value={BOOKING_STATUS_LABELS[booking.status]}
        />
        <SummaryCard
          label="Payment status"
          value={PAYMENT_STATUS_LABELS[booking.paymentStatus]}
        />
        <SummaryCard label="Rental window" value={rentalWindowLabel ?? "—"} />
        {booking.status === "pending" && booking.holdExpiresAt ? (
          <SummaryCard
            label="Hold expires"
            value={formatDateTime(booking.holdExpiresAt)}
          />
        ) : (
          <SummaryCard
            label="Booked"
            value={formatDateTime(booking.createdAt)}
          />
        )}
        {booking.status === "pending" && booking.holdExpiresAt ? (
          <SummaryCard
            label="Booked"
            value={formatDateTime(booking.createdAt)}
          />
        ) : null}
      </dl>

      <section aria-labelledby="booking-items-heading" className="mt-10">
        <h2
          id="booking-items-heading"
          className="font-display text-2xl font-bold tracking-tight uppercase"
        >
          Items
        </h2>

        {booking.items.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            No rental items recorded for this booking.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {booking.items.map((item) => (
              <RentalItemCard key={item.id} item={item} />
            ))}
          </ul>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-foreground">Total</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Based on the prices and inclusive dates recorded at booking.
            </p>
          </div>
          <p className="font-display text-2xl font-bold text-foreground">
            {formatCurrency(total)}
          </p>
        </div>
      </section>

      <section aria-labelledby="booking-history-heading" className="mt-10">
        <h2
          id="booking-history-heading"
          className="font-display text-2xl font-bold tracking-tight uppercase"
        >
          Status history
        </h2>
        <StatusTimeline events={booking.events} viewer="customer" />
      </section>

      {canCustomerCancelBooking(booking.status) ? (
        <CancelBookingForm
          rentalId={booking.id}
          reference={booking.reference}
        />
      ) : null}
    </div>
  );
}
