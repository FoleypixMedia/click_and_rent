import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { EquipmentPageClient } from "./equipment-page-client";

export const metadata: Metadata = {
  title: "Equipment",
};

type DbCategory = {
  id: string;
  name: string;
  archived: boolean;
};

type DbEquipment = {
  id: string;
  name: string;
  serial_number: string;
  price_per_day: number;
  deprecated_value: number;
  stock: number;
  image_url: string | null;
  archived: boolean;
  category_id: string;
  equipment_categories: { name: string } | null;
};

async function fetchCatalogData() {
  await requireAdmin();

  const supabase = await createClient();

  const { data: categories } = await supabase
    .from("equipment_categories")
    .select("id, name, archived, created_at")
    .order("name");

  const { data: equipment } = await supabase
    .from("equipment")
    .select(
      "id, name, serial_number, price_per_day, deprecated_value, stock, image_url, archived, category_id, equipment_categories(name)",
    )
    .order("created_at", { ascending: false });

  return { categories, equipment };
}

export default async function EquipmentPage() {
  const { categories, equipment } = await fetchCatalogData();

  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1400px] px-6 py-8 xl:px-8">
          <div className="h-8 w-48 rounded bg-muted" />
          <div className="mt-6 h-64 rounded-xl border border-border bg-card" />
        </div>
      }
    >
      <EquipmentPageClient
        categories={(categories as DbCategory[] | null) ?? []}
        equipment={(equipment as DbEquipment[] | null) ?? []}
      />
    </Suspense>
  );
}
