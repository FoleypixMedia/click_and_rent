import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { PackageCard } from "@/components/packages/package-card";
import { SiteHeaderSession } from "@/components/site-header-session";
import {
  parsePublicPackages,
  type PublicServicePackage,
} from "@/lib/packages/public";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Packages",
  description:
    "Browse media service packages with clear inclusions, required equipment, and total pricing.",
};

type PackagesResult =
  | { status: "ready"; packages: PublicServicePackage[] }
  | { status: "error" };

async function fetchPackages(): Promise<PackagesResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(
      "get_public_service_packages",
    );

    if (error) {
      console.error("Could not load public service packages", error);
      return { status: "error" };
    }

    return { status: "ready", packages: parsePublicPackages(data) };
  } catch (error) {
    console.error("Could not load public service packages", error);
    return { status: "error" };
  }
}

function PackagesPlaceholder() {
  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-6 px-6 py-12 sm:grid-cols-2 xl:grid-cols-3">
      {[1, 2, 3].map((item) => (
        <Skeleton key={item} className="h-[460px] w-full" />
      ))}
    </div>
  );
}

async function PackagesContent() {
  // Supabase's auth client reads the clock when constructed; wait for a real
  // request so the public catalogue stays out of the static prerender.
  await connection();

  const result = await fetchPackages();

  if (result.status === "error") {
    return (
      <section className="mx-auto w-full max-w-[1600px] px-6 py-12">
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-12 text-center"
        >
          <h2 className="font-display text-xl font-semibold uppercase">
            Packages are temporarily unavailable
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            We couldn&apos;t load the service packages right now. Please try
            again in a moment.
          </p>
        </div>
      </section>
    );
  }

  if (result.packages.length === 0) {
    return (
      <section className="mx-auto w-full max-w-[1600px] px-6 py-12">
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <h2 className="font-display text-xl font-semibold uppercase">
            No packages are available right now
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Check back soon for media service packages.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Available service packages"
      className="mx-auto w-full max-w-[1600px] px-6 py-12"
    >
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">
          {result.packages.length} package
          {result.packages.length === 1 ? "" : "s"}
        </span>{" "}
        available
      </p>
      <div className="mt-6 grid items-start gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {result.packages.map((servicePackage) => (
          <PackageCard
            key={servicePackage.id}
            servicePackage={servicePackage}
          />
        ))}
      </div>
    </section>
  );
}

export default function PackagesPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/packages" />

      <main className="flex-1">
        <section className="border-b border-border bg-gradient-to-b from-background via-background to-muted/40 px-6 pt-20 pb-16">
          <div className="mx-auto w-full max-w-[1600px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent/10 px-3.5 py-1.5 text-xs font-medium text-accent">
              <span className="size-1.5 rounded-full bg-accent" /> Clear scopes,
              one total price
            </span>

            <h1 className="mt-8 font-display text-[52px] leading-[0.95] font-bold tracking-[-0.01em] sm:text-6xl lg:text-[84px]">
              Explore Our Packages
            </h1>

            <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-muted-foreground">
              Compare media service packages, including every service and
              equipment requirement, with a clear total price.
            </p>
          </div>
        </section>

        <Suspense fallback={<PackagesPlaceholder />}>
          <PackagesContent />
        </Suspense>
      </main>
    </div>
  );
}
