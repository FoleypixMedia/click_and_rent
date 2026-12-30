import Link from "next/link";
import { PackageInclusions } from "@/components/packages/package-inclusions";
import { formatPackagePrice } from "@/lib/packages/format";
import type { PublicServicePackage } from "@/lib/packages/public";

function ChevronLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function PackageDetail({
  servicePackage,
}: {
  servicePackage: PublicServicePackage;
}) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      >
        <Link
          href="/packages"
          className="transition-colors hover:text-foreground"
        >
          Packages
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{servicePackage.name}</span>
      </nav>

      <Link
        href="/packages"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeftIcon />
        Back to packages
      </Link>

      <article className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
        <header className="grid gap-8 border-b border-border p-8 sm:p-10 lg:grid-cols-[1.5fr_1fr] lg:items-end">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              Media service package
            </p>
            <h1 className="mt-4 font-display text-4xl leading-[0.98] font-bold tracking-[-0.01em] uppercase sm:text-5xl">
              {servicePackage.name}
            </h1>
          </div>
          <div className="lg:text-right">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              Total package price
            </p>
            <p className="mt-2 font-display text-4xl font-bold tracking-[-0.01em]">
              {formatPackagePrice(servicePackage.price)}
            </p>
          </div>
        </header>

        <div className="p-8 sm:p-10">
          <PackageInclusions servicePackage={servicePackage} columns />
        </div>

        <footer className="border-t border-border bg-muted/30 px-8 py-6 sm:px-10">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              Package booking is coming soon.
            </span>{" "}
            Online booking for media service packages will be available in an
            upcoming update.
          </p>
        </footer>
      </article>
    </div>
  );
}
