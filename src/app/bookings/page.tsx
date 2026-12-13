import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeaderSession } from "@/components/site-header-session";
import { Skeleton } from "@/components/feedback/skeleton";

export const metadata: Metadata = {
  title: "My Bookings",
  robots: { index: false, follow: false },
};

export default function BookingsPage({
  isLoading = false,
}: {
  isLoading?: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/bookings" />

      <main className="mx-auto w-full max-w-[900px] flex-1 px-6 py-16">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
          Account
        </p>
        <h1 className="mt-3 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase sm:text-5xl">
          My Bookings
        </h1>
        <p className="mt-4 text-muted-foreground">
          Rental and production bookings linked to your account.
        </p>

        {isLoading ? (
          <div className="mt-10 flex flex-col items-center gap-4">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ) : (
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
              When you reserve equipment or a production package, it will appear
              here with its schedule and status.
            </p>
            <Link
              href="/equipment"
              className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Browse equipment
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
