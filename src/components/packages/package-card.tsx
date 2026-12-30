import Link from "next/link";
import { PackageInclusions } from "@/components/packages/package-inclusions";
import { formatPackagePrice } from "@/lib/packages/format";
import type { PublicServicePackage } from "@/lib/packages/public";

export function PackageCard({
  servicePackage,
}: {
  servicePackage: PublicServicePackage;
}) {
  const detailsHref = `/packages/${servicePackage.id}`;

  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-6 transition-colors hover:border-foreground/25">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Service package
          </p>
          <h2 className="mt-2 font-display text-2xl leading-tight font-bold tracking-[-0.01em] uppercase">
            <Link href={detailsHref} className="hover:underline">
              {servicePackage.name}
            </Link>
          </h2>
        </div>
        <p className="font-display text-2xl font-semibold tracking-[-0.01em] whitespace-nowrap">
          {formatPackagePrice(servicePackage.price)}
        </p>
      </div>

      <div className="mt-5 flex-1 border-t border-border pt-5">
        <PackageInclusions servicePackage={servicePackage} />
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <Link
          href={detailsHref}
          className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          View package details
        </Link>
      </div>
    </article>
  );
}
