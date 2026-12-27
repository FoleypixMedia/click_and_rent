import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { EquipmentPageClient } from "./_components/equipment-page-client";
import type {
  AdminCategory,
  AdminEquipment,
  AdminEquipmentUnit,
  AdminUnitEvent,
} from "./types";

export const metadata: Metadata = {
  title: "Equipment",
};

async function fetchCatalogData() {
  // Supabase's auth client reads the clock when constructed, which Next flags
  // as an unstable value during prerender. Wait for a real request before
  // creating the client so the page streams in behind Suspense.
  await connection();
  await requireAdmin();

  const supabase = await createClient();

  const { data: categories } = await supabase
    .from("equipment_categories")
    .select("id, name, archived, created_at")
    .order("name");

  const { data: equipment } = await supabase
    .from("equipment")
    .select(
      "id, name, description, brand, specifications, price_per_day, deprecated_value, stock, image_url, archived, category_id, equipment_categories(name), created_at, updated_at",
    )
    .order("created_at", { ascending: false });

  const { data: units } = await supabase
    .from("equipment_units")
    .select(
      "id, equipment_id, serial_number, status, created_at, updated_at",
    )
    .order("created_at", { ascending: false });

  const { data: unitEvents } = await supabase
    .from("equipment_unit_events")
    .select(
      "id, unit_id, from_status, to_status, note, actor_id, actor_name, created_at, equipment_units(serial_number, equipment_id, equipment(name))",
    )
    .order("created_at", { ascending: false });

  return { categories, equipment, units, unitEvents };
}

async function EquipmentBody() {
  const { categories, equipment, units, unitEvents } = await fetchCatalogData();

  return (
    <EquipmentPageClient
      categories={(categories as AdminCategory[] | null) ?? []}
      equipment={(equipment as AdminEquipment[] | null) ?? []}
      units={(units as AdminEquipmentUnit[] | null) ?? []}
      unitEvents={(unitEvents as AdminUnitEvent[] | null) ?? []}
    />
  );
}

export default function EquipmentPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1400px] px-6 py-8 xl:px-8">
          <div className="h-8 w-48 rounded bg-muted" />
          <div className="mt-6 h-64 rounded-xl border border-border bg-card" />
        </div>
      }
    >
      <EquipmentBody />
    </Suspense>
  );
}
