import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/bookings/booking-badges";
import {
  ADMIN_BOOKING_SELECT,
  parseAdminBookingRow,
  type AdminBookingRow,
} from "@/lib/bookings/admin";
import { bookingTotal, bookingWindow } from "@/lib/bookings/booking";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

export const metadata: Metadata = {
  title: "Rental Equipment",
};

function RentalEquipmentSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="h-8 w-48 rounded bg-muted" />
      <div className="mt-6 h-72 rounded-xl border border-border bg-card" />
    </div>
  );
}

function ErrorPanel({ message }: { message: string }) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        Rentals
      </p>
      <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
        Rental Equipment
      </h1>
      <p
        role="alert"
        className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
      >
        {message}
      </p>
    </div>
  );
}

function RentalWindowCell({ row }: { row: AdminBookingRow }) {
  const window = bookingWindow(row.booking.items);
  return window
    ? (formatSelectedDates(window.startDate, window.endDate) ?? "—")
    : "—";
}

async function RentalEquipmentBody() {
  await connection();
  await requireAdmin();

  let service;
  try {
    service = createAdminClient();
  } catch (error) {
    console.error("Admin rental bookings unavailable", error);
    return (
      <ErrorPanel message="Unable to load rental bookings right now. Please refresh." />
    );
  }

  const { error: sweepError } = await service.rpc(
    "expire_lapsed_rental_bookings",
  );
  if (sweepError) {
    console.error("Admin booking expiry sweep failed", sweepError);
    return (
      <ErrorPanel message="Unable to load rental bookings right now. Please refresh." />
    );
  }

  const { data, error } = await service
    .from("rentals")
    .select(ADMIN_BOOKING_SELECT)
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data)) {
    console.error("Admin rental bookings query failed", error);
    return (
      <ErrorPanel message="Unable to load rental bookings right now. Please refresh." />
    );
  }

  const rows: AdminBookingRow[] = [];
  for (const raw of data) {
    const row = parseAdminBookingRow(raw);
    if (!row) {
      console.error("Admin rental booking row was invalid", raw);
      return (
        <ErrorPanel message="Unable to load rental bookings right now. Please refresh." />
      );
    }
    rows.push(row);
  }

  const pendingCount = rows.filter((row) => row.booking.status === "pending").length;
  const activeCount = rows.filter((row) =>
    ["pending", "confirmed", "ongoing"].includes(row.booking.status),
  ).length;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Rentals
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
            Rental Equipment
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            Track customer rental bookings, their held units, and every allowed
            booking status change.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-medium">
            {rows.length} {rows.length === 1 ? "booking" : "bookings"}
          </span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-medium">
            {activeCount} active
          </span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-medium">
            {pendingCount} pending
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          No rental bookings yet. Customer submissions will appear here.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Rental bookings with customer, dates, status, and payment status
            </caption>
            <thead>
              <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <th scope="col" className="px-5 py-3">
                  Booking
                </th>
                <th scope="col" className="px-5 py-3">
                  Customer
                </th>
                <th scope="col" className="px-5 py-3">
                  Rental window
                </th>
                <th scope="col" className="px-5 py-3">
                  Total
                </th>
                <th scope="col" className="px-5 py-3">
                  Status
                </th>
                <th scope="col" className="px-5 py-3">
                  Payment
                </th>
                <th scope="col" className="px-5 py-3">
                  Hold / Submitted
                </th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const { booking } = row;
                const href = `/admin/rental-equipment/${booking.reference}`;
                const firstItem = booking.items[0];
                const extraItems = booking.items.length - 1;
                return (
                  <tr
                    key={booking.id}
                    className="border-b border-border align-top last:border-0"
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={href}
                        className="font-mono text-sm font-bold tracking-wide text-foreground hover:underline"
                      >
                        {booking.reference}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {firstItem
                          ? `${firstItem.equipmentName}${
                              extraItems > 0
                                ? ` +${extraItems} more`
                                : ` × ${firstItem.quantity}`
                            }`
                          : "No items"}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">
                        {row.customerName}
                      </p>
                      {row.customerPhone ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {row.customerPhone}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">
                      <RentalWindowCell row={row} />
                    </td>
                    <td className="px-5 py-4 font-semibold text-foreground">
                      {formatCurrency(bookingTotal(booking.items))}
                    </td>
                    <td className="px-5 py-4">
                      <BookingStatusBadge status={booking.status} />
                    </td>
                    <td className="px-5 py-4">
                      <PaymentStatusBadge status={booking.paymentStatus} />
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">
                      {booking.status === "pending" && booking.holdExpiresAt ? (
                        <>
                          <span className="block text-[10px] font-semibold tracking-[0.14em] uppercase">
                            Hold expires
                          </span>
                          <span className="mt-0.5 block text-foreground">
                            {formatDateTime(booking.holdExpiresAt)}
                          </span>
                        </>
                      ) : (
                        formatDateTime(booking.createdAt)
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        href={href}
                        className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        Track booking
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function RentalEquipmentPage() {
  return (
    <Suspense fallback={<RentalEquipmentSkeleton />}>
      <RentalEquipmentBody />
    </Suspense>
  );
}
