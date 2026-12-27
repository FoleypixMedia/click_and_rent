"use client";

import { useState } from "react";
import { EquipmentTab } from "./tabs/inventory-tab";
import { CategoriesTab } from "./tabs/categories-tab";
import { StockHistoryTab } from "./tabs/stock-history-tab";
import { AddEquipmentModal } from "./modals/add-equipment-modal";
import { ViewEquipmentModal } from "./modals/view-equipment-modal";
import { EditEquipmentModal } from "./modals/edit-equipment-modal";
import { AddCategoryModal } from "./modals/add-category-modal";
import { EditCategoryModal } from "./modals/edit-category-modal";
import type {
  AdminCategory,
  AdminEquipment,
  AdminEquipmentUnit,
  AdminUnitEvent,
} from "../types";

type Tab = "inventory" | "categories" | "stock-history";

const TABS: { key: Tab; label: string }[] = [
  { key: "inventory", label: "Inventory" },
  { key: "categories", label: "Categories" },
  { key: "stock-history", label: "Stock History" },
];

export function EquipmentPageClient({
  categories,
  equipment,
  units,
  unitEvents,
}: {
  categories: AdminCategory[];
  equipment: AdminEquipment[];
  units: AdminEquipmentUnit[];
  unitEvents: AdminUnitEvent[];
}) {
  const [activeTab, setActiveTab] = useState<Tab>("inventory");
  const [addEquipmentOpen, setAddEquipmentOpen] = useState(false);
  const [viewEquipmentId, setViewEquipmentId] = useState<string | null>(null);
  const [editEquipmentId, setEditEquipmentId] = useState<string | null>(null);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);

  const activeCategories = categories.filter((c) => !c.archived);

  // Derive open records from the latest server props so a unit action's
  // revalidation refreshes the view modal in place.
  const viewEquipment =
    equipment.find((item) => item.id === viewEquipmentId) ?? null;
  const editEquipment =
    equipment.find((item) => item.id === editEquipmentId) ?? null;
  const editCategory =
    categories.find((cat) => cat.id === editCategoryId) ?? null;

  const viewUnits = viewEquipment
    ? units.filter((unit) => unit.equipment_id === viewEquipment.id)
    : [];
  const viewUnitIds = new Set(viewUnits.map((unit) => unit.id));
  const viewEvents = viewEquipment
    ? unitEvents.filter((event) => viewUnitIds.has(event.unit_id))
    : [];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 py-8 xl:px-8">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Rental fleet
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
            Equipment
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            Manage rental equipment categories and inventory. Archived items
            are hidden from the customer catalogue.
          </p>
        </div>

        <div className="flex gap-2">
          {activeTab === "inventory" && (
            <button
              onClick={() => setAddEquipmentOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Add Equipment
            </button>
          )}
          {activeTab === "categories" && (
            <button
              onClick={() => setAddCategoryOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Add Category
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-1 border-b border-border pb-2 mb-4">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`-mb-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "inventory" && (
        <EquipmentTab
          items={equipment}
          units={units}
          onView={(item) => setViewEquipmentId(item.id)}
          onEdit={(item) => setEditEquipmentId(item.id)}
        />
      )}

      {activeTab === "categories" && (
        <CategoriesTab
          items={categories}
          onEdit={(cat) => setEditCategoryId(cat.id)}
        />
      )}

      {activeTab === "stock-history" && <StockHistoryTab events={unitEvents} />}

      {/* Modals */}
      {addEquipmentOpen && (
        <AddEquipmentModal
          categories={activeCategories}
          onClose={() => setAddEquipmentOpen(false)}
        />
      )}
      {viewEquipment && (
        <ViewEquipmentModal
          equipment={viewEquipment}
          units={viewUnits}
          events={viewEvents}
          onClose={() => setViewEquipmentId(null)}
          onEdit={() => {
            setEditEquipmentId(viewEquipment.id);
            setViewEquipmentId(null);
          }}
        />
      )}
      {editEquipment && (
        <EditEquipmentModal
          equipment={editEquipment}
          categories={activeCategories}
          onClose={() => setEditEquipmentId(null)}
        />
      )}
      {addCategoryOpen && (
        <AddCategoryModal onClose={() => setAddCategoryOpen(false)} />
      )}
      {editCategory && (
        <EditCategoryModal
          category={editCategory}
          onClose={() => setEditCategoryId(null)}
        />
      )}
    </div>
  );
}
