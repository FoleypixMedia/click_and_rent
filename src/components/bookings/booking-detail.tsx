import Link from "next/link";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/bookings/booking-badges";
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
} from "@/lib/bookings/status";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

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

export function BookingDetail({ booking }: { booking: Booking }) {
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
        <SummaryCard
          label="Booked"
          value={formatDateTime(booking.createdAt)}
        />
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
    </div>
  );
}
