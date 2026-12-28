import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { PackagesPageClient } from "./_components/packages-page-client";
import type {
  AdminServicePackage,
  PackageEquipmentOption,
} from "./types";

export const metadata: Metadata = {
  title: "Packages",
};

async function fetchPackagesData() {
  // Supabase's auth client reads the clock when constructed, which Next flags
  // as an unstable value during prerender. Wait for a real request before
  // creating the client so the page streams in behind Suspense.
  await connection();
  await requireAdmin();

  const supabase = await createClient();

  const [{ data: packages }, { data: equipment }] = await Promise.all([
    supabase
      .from("service_packages")
      .select(
        "id, name, price, active, created_at, updated_at, service_package_services(id, title, description, sort_order), service_package_equipment(equipment_id, quantity, sort_order, equipment(id, name, archived))",
      )
      .order("created_at", { ascending: false }),
    supabase.from("equipment").select("id, name, archived").order("name"),
  ]);

  const packageRows = ((packages as AdminServicePackage[] | null) ?? []).map(
    (servicePackage) => ({
      ...servicePackage,
      service_package_services: [
        ...servicePackage.service_package_services,
      ].sort((a, b) => a.sort_order - b.sort_order),
      service_package_equipment: [
        ...servicePackage.service_package_equipment,
      ].sort((a, b) => a.sort_order - b.sort_order),
    }),
  );

  return {
    packages: packageRows,
    equipment: (equipment as PackageEquipmentOption[] | null) ?? [],
  };
}

async function PackagesBody() {
  const { packages, equipment } = await fetchPackagesData();

  return (
    <PackagesPageClient packages={packages} equipment={equipment} />
  );
}

export default function PackagesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1400px] px-6 py-8 xl:px-8">
          <div className="h-8 w-48 rounded bg-muted" />
          <div className="mt-6 h-64 rounded-xl border border-border bg-card" />
        </div>
      }
    >
      <PackagesBody />
    </Suspense>
  );
}
