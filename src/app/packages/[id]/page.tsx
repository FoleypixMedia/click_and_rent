import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadErrorCard } from "@/components/feedback/load-error-card";
import { Skeleton } from "@/components/feedback/skeleton";
import { PackageDetail } from "@/components/packages/package-detail";
import { SiteHeaderSession } from "@/components/site-header-session";
import {
  parsePublicPackage,
  type PublicServicePackage,
} from "@/lib/packages/public";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Package Details",
  description:
    "Included media services, equipment requirements, and total price for a media service package.",
};

type PackageDetailResult =
  | { status: "found"; servicePackage: PublicServicePackage }
  | { status: "not-found" }
  | { status: "error" };

async function fetchPackageDetail(id: string): Promise<PackageDetailResult> {
  if (!isUuid(id)) return { status: "not-found" };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_service_package", {
      p_package_id: id,
    });

    if (error) {
      console.error("Could not load public service package", error);
      return { status: "error" };
    }

    // The RPC returns SQL null for inactive, unknown, or null ids; any other
    // unparseable payload is a contract failure, not a missing package.
    if (data === null) return { status: "not-found" };

    const servicePackage = parsePublicPackage(data);
    if (!servicePackage) {
      console.error("Could not load public service package: unexpected payload");
      return { status: "error" };
    }

    return { status: "found", servicePackage };
  } catch (error) {
    console.error("Could not load public service package", error);
    return { status: "error" };
  }
}

function PackageDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="mt-6 h-4 w-36" />
      <div className="mt-6 rounded-2xl border border-border bg-card p-8 sm:p-10">
        <Skeleton className="h-12 w-2/3" />
        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    </div>
  );
}

async function PackageDetailLoader({ id }: { id: string }) {
  // Supabase's auth client reads the clock when constructed; wait for a real
  // request so this data access stays out of the static prerender.
  await connection();
  const result = await fetchPackageDetail(id);

  if (result.status === "not-found") notFound();

  if (result.status === "error") {
    return (
      <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
        <LoadErrorCard
          headingLevel="h1"
          title="Package is temporarily unavailable"
          message="We couldn't load this service package right now. Please try again in a moment."
        />
      </div>
    );
  }

  return <PackageDetail servicePackage={result.servicePackage} />;
}

// Dynamic `params` are runtime data under Cache Components, so they are read
// inside the Suspense boundary; the page shell prerenders statically and the
// detail content streams in on the first request.
export default function PackageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/packages" />

      <main className="flex-1">
        <Suspense fallback={<PackageDetailSkeleton />}>
          {params.then(({ id }) => (
            <PackageDetailLoader id={id} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}
