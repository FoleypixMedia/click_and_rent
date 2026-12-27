import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SiteHeaderSession } from "@/components/site-header-session";
import { Skeleton } from "@/components/feedback/skeleton";
import { BookingList } from "@/components/bookings/booking-list";
import { BookingLoadError } from "@/components/bookings/booking-load-error";
import { signInHref } from "@/lib/auth/next";
import {
  BOOKING_SELECT,
  parseBooking,
  splitBookingHistory,
  type Booking,
  type BookingHistory,
} from "@/lib/bookings/booking";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "My Bookings",
  robots: { index: false, follow: false },
};

type BookingHistoryResult =
  | { status: "ready"; history: BookingHistory }
  | { status: "error" };

async function loadBookingHistory(): Promise<BookingHistoryResult> {
  // Session cookies and the live database cannot be prerendered.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(signInHref("/bookings"));
  }

  const { error: sweepError } = await supabase.rpc(
    "expire_lapsed_rental_bookings",
  );
  if (sweepError) {
    console.error("Booking expiry sweep failed", sweepError);
    return { status: "error" };
  }

  const { data, error } = await supabase
    .from("rentals")
    .select(BOOKING_SELECT)
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data)) {
    return { status: "error" };
  }

  const bookings: Booking[] = [];
  for (const row of data) {
    const booking = parseBooking(row);
    if (!booking) return { status: "error" };
    bookings.push(booking);
  }

  return { status: "ready", history: splitBookingHistory(bookings) };
}

async function BookingHistoryLoader() {
  const result = await loadBookingHistory();
  if (result.status === "error") return <BookingLoadError />;
  return <BookingList history={result.history} />;
}

function BookingListSkeleton() {
  return (
    <div className="mt-10 space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="mt-8 h-8 w-24" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export default function BookingsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/bookings" />

      <main className="mx-auto w-full max-w-[900px] flex-1 px-6 py-12 sm:py-16">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
          Account
        </p>
        <h1 className="mt-3 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase sm:text-5xl">
          My Bookings
        </h1>
        <p className="mt-4 text-muted-foreground">
          Review your current and past rental bookings, their dates, and
          payment status.
        </p>

        <Suspense fallback={<BookingListSkeleton />}>
          <BookingHistoryLoader />
        </Suspense>
      </main>
    </div>
  );
}
