import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { SiteHeaderSession } from "@/components/site-header-session";
import { Skeleton } from "@/components/feedback/skeleton";
import { BookingDetail } from "@/components/bookings/booking-detail";
import { BookingLoadError } from "@/components/bookings/booking-load-error";
import {
  BOOKING_SELECT,
  normalizeBookingReference,
  parseBooking,
  type Booking,
} from "@/lib/bookings/booking";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Booking Details",
  robots: { index: false, follow: false },
};

type BookingDetailResult =
  | { status: "ready"; booking: Booking }
  | { status: "notFound" }
  | { status: "error" };

async function loadBooking(referenceParam: string): Promise<BookingDetailResult> {
  // Session cookies and the live database cannot be prerendered.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/sign-in");
  }

  const reference = normalizeBookingReference(referenceParam);
  if (!reference) return { status: "notFound" };

  const { data, error } = await supabase
    .from("rentals")
    .select(BOOKING_SELECT)
    .eq("reference", reference)
    .eq("customer_id", user.id)
    .maybeSingle();

  if (error) return { status: "error" };
  if (!data) return { status: "notFound" };

  const booking = parseBooking(data);
  if (!booking) return { status: "error" };

  return { status: "ready", booking };
}

async function BookingDetailLoader({ reference }: { reference: string }) {
  const result = await loadBooking(reference);
  if (result.status === "notFound") notFound();
  if (result.status === "error") return <BookingLoadError />;
  return <BookingDetail booking={result.booking} />;
}

function BookingDetailSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="h-4 w-36" />
      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-3 h-10 w-64" />
        </div>
        <Skeleton className="h-6 w-36 rounded-full" />
      </div>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      <Skeleton className="mt-10 h-8 w-24" />
      <div className="mt-4 space-y-3">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  );
}

// Dynamic params are runtime data under Cache Components, so they are read
// inside the Suspense boundary.
export default function BookingDetailPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/bookings" />

      <main className="mx-auto w-full max-w-[900px] flex-1 px-6 py-12">
        <Suspense fallback={<BookingDetailSkeleton />}>
          {params.then(({ reference }) => (
            <BookingDetailLoader reference={reference} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}
