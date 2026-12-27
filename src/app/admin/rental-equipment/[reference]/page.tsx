import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookingTransitionForm } from "@/components/admin/booking-transition-form";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/bookings/booking-badges";
import { StatusTimeline } from "@/components/bookings/status-timeline";
import {
  ADMIN_BOOKING_SELECT,
  parseAdminBookingRow,
  type AdminBookingRow,
} from "@/lib/bookings/admin";
import {
  bookingTotal,
  bookingWindow,
  itemDays,
  itemLineTotal,
  normalizeBookingReference,
  type RentalItem,
} from "@/lib/bookings/booking";
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/bookings/status";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

export const metadata: Metadata = {
  title: "Booking Tracking",
};

function BookingTrackingSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto w-full max-w-[1100px] px-6 py-8 xl:px-8">
      <div className="h-4 w-40 rounded bg-muted" />
      <div className="mt-6 h-10 w-64 rounded bg-muted" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-20 rounded bg-muted" />
        <div className="h-20 rounded bg-muted" />
        <div className="h-20 rounded bg-muted" />
        <div className="h-20 rounded bg-muted" />
      </div>
      <div className="mt-8 h-56 rounded-xl border border-border bg-card" />
    </div>
  );
}

function ErrorPanel({ message }: { message: string }) {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-6 py-8 xl:px-8">
      <Link
        href="/admin/rental-equipment"
        className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Back to rental equipment
      </Link>
      <p
        role="alert"
        className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
      >
        {message}
      </p>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 px-4 py-3">
      <dt className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold break-words text-foreground">
        {value}
      </dd>
    </div>
  );
}

function AdminItemCard({ item }: { item: RentalItem }) {
  const datesLabel = formatSelectedDates(item.startDate, item.endDate);
  const days = itemDays(item);
  const lineTotal = itemLineTotal(item);

  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-foreground">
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
        <span>
          {formatCurrency(item.pricePerDay)} / day
          {days !== null ? ` × ${days} × ${item.quantity}` : ""}
        </span>
        <span className="font-semibold text-foreground">
          {formatCurrency(lineTotal)}
        </span>
      </div>
    </li>
  );
}

async function loadAdminBooking(
  referenceParam: string,
): Promise<
  | { status: "ready"; row: AdminBookingRow }
  | { status: "notFound" }
  | { status: "error" }
> {
  await connection();
  await requireAdmin();

  const reference = normalizeBookingReference(referenceParam);
  if (!reference) return { status: "notFound" };

  let service;
  try {
    service = createAdminClient();
  } catch (error) {
    console.error("Admin booking tracking unavailable", error);
    return { status: "error" };
  }

  const { error: sweepError } = await service.rpc(
    "expire_lapsed_rental_bookings",
  );
  if (sweepError) {
    console.error("Admin booking expiry sweep failed", sweepError);
    return { status: "error" };
  }

  const { data, error } = await service
    .from("rentals")
    .select(ADMIN_BOOKING_SELECT)
    .eq("reference", reference)
    .maybeSingle();

  if (error) {
    console.error("Admin booking tracking query failed", error);
    return { status: "error" };
  }
  if (!data) return { status: "notFound" };

  const row = parseAdminBookingRow(data);
  if (!row) {
    console.error("Admin booking tracking row was invalid", data);
    return { status: "error" };
  }

  return { status: "ready", row };
}

async function AdminBookingTrackingLoader({
  reference,
}: {
  reference: string;
}) {
  const result = await loadAdminBooking(reference);
  if (result.status === "notFound") notFound();
  if (result.status === "error") {
    return (
      <ErrorPanel message="Unable to load this booking right now. Please refresh." />
    );
  }

  const { row } = result;
  const { booking } = row;
  const rentalWindow = bookingWindow(booking.items);
  const rentalWindowLabel = rentalWindow
    ? formatSelectedDates(rentalWindow.startDate, rentalWindow.endDate)
    : null;
  const total = bookingTotal(booking.items);

  return (
    <div className="mx-auto w-full max-w-[1100px] px-6 py-8 xl:px-8">
      <Link
        href="/admin/rental-equipment"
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
        Back to rental equipment
      </Link>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Booking tracking
          </p>
          <h1 className="mt-2 font-display text-3xl leading-none font-bold tracking-[-0.01em] break-all uppercase sm:text-4xl">
            {booking.reference}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <BookingStatusBadge status={booking.status} />
          <PaymentStatusBadge status={booking.paymentStatus} />
        </div>
      </div>

      <dl className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Customer" value={row.customerName} />
        <SummaryCard
          label="Phone"
          value={row.customerPhone ?? "Not provided"}
        />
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
        {booking.status === "pending" && booking.holdExpiresAt ? (
          <SummaryCard
            label="Hold expires"
            value={formatDateTime(booking.holdExpiresAt)}
          />
        ) : null}
      </dl>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Payment status is read-only here and is managed separately from booking
        tracking.
      </p>

      <section aria-labelledby="admin-booking-items-heading" className="mt-8">
        <h2
          id="admin-booking-items-heading"
          className="font-display text-2xl font-bold tracking-tight uppercase"
        >
          Items
        </h2>
        {booking.items.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-8 text-center text-sm text-muted-foreground">
            No rental items recorded for this booking.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {booking.items.map((item) => (
              <AdminItemCard key={item.id} item={item} />
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-sm font-semibold text-foreground">
            Booking total
          </p>
          <p className="font-display text-2xl font-bold text-foreground">
            {formatCurrency(total)}
          </p>
        </div>
      </section>

      <section aria-labelledby="admin-booking-history-heading" className="mt-10">
        <h2
          id="admin-booking-history-heading"
          className="font-display text-2xl font-bold tracking-tight uppercase"
        >
          Status history
        </h2>
        <StatusTimeline events={booking.events} viewer="admin" />
      </section>

      <BookingTransitionForm
        rentalId={booking.id}
        reference={booking.reference}
        status={booking.status}
      />
    </div>
  );
}

export default function AdminRentalBookingPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  return (
    <Suspense fallback={<BookingTrackingSkeleton />}>
      {params.then(({ reference }) => (
        <AdminBookingTrackingLoader reference={reference} />
      ))}
    </Suspense>
  );
}
