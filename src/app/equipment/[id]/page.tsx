import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SiteHeaderSession } from "@/components/site-header-session";
import {
  EquipmentDetail,
  type EquipmentDetailItem,
} from "@/components/equipment/equipment-detail";
import { Skeleton } from "@/components/feedback/skeleton";
import { createClient } from "@/lib/supabase/server";
import {
  manilaCalendarDate,
  parseAvailabilityCounts,
} from "@/lib/equipment/availability";
import { parseStoredSpecifications } from "@/lib/equipment/specifications";

export const metadata: Metadata = {
  title: "Equipment Details",
  description:
    "Rental rate, availability, overview, and specifications for a piece of equipment.",
};

async function fetchEquipmentDetail(
  id: string,
): Promise<EquipmentDetailItem | null> {
  // Supabase's auth client reads the clock when constructed; wait for a real
  // request so this data access stays out of the static prerender.
  await connection();
  const supabase = await createClient();

  const { data } = await supabase
    .from("equipment")
    .select(
      "id, name, description, brand, specifications, price_per_day, stock, image_url, equipment_categories(name)",
    )
    .eq("id", id)
    .eq("archived", false)
    .maybeSingle();

  if (!data) return null;

  const record = data as unknown as {
    id: string;
    name: string;
    description: string | null;
    brand: string | null;
    specifications: unknown;
    price_per_day: number;
    stock: number;
    image_url: string | null;
    equipment_categories: { name: string } | null;
  };

  // Unit rows are admin-only (they expose serial numbers), so customers read
  // aggregate counts through a security-definer RPC that returns counts only.
  let available = record.stock;
  let total = record.stock;
  const { data: rawCounts } = await supabase.rpc("equipment_unit_counts", {
    p_equipment_id: id,
  });
  const counts = parseAvailabilityCounts(rawCounts);
  if (counts) {
    available = counts.available;
    total = counts.total;
  }

  return {
    id: record.id,
    name: record.name,
    category: record.equipment_categories?.name ?? "Uncategorized",
    brand: record.brand,
    description: record.description,
    pricePerDay: Number(record.price_per_day),
    available,
    total,
    image: record.image_url,
    specifications: parseStoredSpecifications(record.specifications),
  };
}

async function EquipmentDetailLoader({ id }: { id: string }) {
  const detail = await fetchEquipmentDetail(id);
  if (!detail) notFound();
  return <EquipmentDetail equipment={detail} minDate={manilaCalendarDate()} />;
}

function EquipmentDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <div className="grid gap-8 lg:grid-cols-2">
        <Skeleton className="aspect-[4/3] w-full" />
        <Skeleton className="h-[460px] w-full" />
      </div>
      <Skeleton className="mt-8 h-56 w-full" />
    </div>
  );
}

// Dynamic `params` are runtime data under Cache Components, so they are read
// inside the Suspense boundary; the page shell prerenders statically and the
// detail content streams in on the first request.
export default function EquipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/equipment" />

      <main className="flex-1">
        <Suspense fallback={<EquipmentDetailSkeleton />}>
          {params.then(({ id }) => (
            <EquipmentDetailLoader id={id} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}
