import type { Metadata } from "next";
import { SiteHeaderSession } from "@/components/site-header-session";
import { EquipmentCatalog } from "@/components/equipment/equipment-catalog";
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
      "id, name, serial_number, price_per_day, stock, image_url, category_id, equipment_categories(name)",
    )
    .eq("archived", false)
    .order("name");

  const items: EquipmentItem[] =
    (equipment as Array<{
      id: string;
      name: string;
      serial_number: string;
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

export default async function EquipmentPage() {
  const { items, categories } = await fetchCatalog();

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

        <EquipmentCatalog items={items} categories={categories} />
      </main>
    </div>
  );
}
