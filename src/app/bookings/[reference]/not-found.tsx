import Link from "next/link";
import { SiteHeaderSession } from "@/components/site-header-session";

export default function BookingNotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/bookings" />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          Booking not found
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">
          We couldn&apos;t find that booking
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          The reference may be incorrect, or the booking isn&apos;t linked to
          your account.
        </p>
        <Link
          href="/bookings"
          className="mt-8 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Back to my bookings
        </Link>
      </main>
    </div>
  );
}
