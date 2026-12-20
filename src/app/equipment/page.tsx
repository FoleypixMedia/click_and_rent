import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteHeaderSession } from "@/components/site-header-session";
import { EquipmentCatalog } from "@/components/equipment/equipment-catalog";
import { Skeleton } from "@/components/feedback/skeleton";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Equipment",
  description:
    "Browse professional photography, videography, and production equipment available for rent.",
};

type EquipmentItem = {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  pricePerDay: number;
  stock: number;
  image: string | null;
  imageHasBadge?: boolean;
};

async function fetchCatalog() {
  const supabase = await createClient();

  const { data: categories } = await supabase
    .from("equipment_categories")
    .select("id, name")
    .eq("archived", false)
    .order("name");

  const { data: equipment } = await supabase
    .from("equipment")
    .select(
      "id, name, price_per_day, stock, image_url, category_id, equipment_categories(name)",
    )
    .eq("archived", false)
    .order("name");

  const items: EquipmentItem[] =
    (equipment as Array<{
      id: string;
      name: string;
      price_per_day: number;
      stock: number;
      image_url: string | null;
      category_id: string;
      equipment_categories: { name: string } | null;
    }> | null)?.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category_id,
      categoryLabel: `${item.equipment_categories?.name ?? "Uncategorized"} · Item`,
      pricePerDay: Number(item.price_per_day),
      stock: item.stock,
      image: item.image_url,
      imageHasBadge: false,
    })) ?? [];

  return { items, categories: categories as Array<{ id: string; name: string }> | null };
}

// The catalogue reads live inventory from Supabase, which cannot be
// prerendered. Fetch it behind Suspense so the page shell stays static and
// the catalogue streams in on the first real request (same pattern as
// SiteHeaderSession).
async function CatalogContainer() {
  // Supabase's auth client reads the clock when it is constructed, which
  // Next flags as an unstable value during prerender. Wait for a real request
  // before creating the client so the catalogue streams in behind Suspense.
  await connection();
  const { items, categories } = await fetchCatalog();
  return <EquipmentCatalog items={items} categories={categories} />;
}

function CatalogPlaceholder() {
  return (
    <div className="mt-12 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <Skeleton key={i} className="h-[420px]" />
      ))}
    </div>
  );
}

export default function EquipmentPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/equipment" />

      <main className="flex-1">
        <section className="border-b border-border bg-gradient-to-b from-background via-background to-muted/40 px-6 pt-20 pb-16">
          <div className="mx-auto w-full max-w-[1600px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent/10 px-3.5 py-1.5 text-xs font-medium text-accent">
              <span className="size-1.5 rounded-full bg-accent" />{" "}
              Live Rental Availability
            </span>

            <h1 className="mt-8 font-display text-[52px] leading-[0.95] font-bold tracking-[-0.01em] sm:text-6xl lg:text-[84px]">
              Explore Our Equipment
            </h1>

            <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-muted-foreground">
              Discover professional photography, videography, and production
              equipment available for rent.
            </p>
          </div>
        </section>

        <Suspense fallback={<CatalogPlaceholder />}>
          <CatalogContainer />
        </Suspense>
      </main>
    </div>
  );
}
