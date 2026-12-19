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
import type { AdminCategory, AdminEquipment } from "./types";

type Tab = "inventory" | "categories" | "stock-history";

const TABS: { key: Tab; label: string }[] = [
  { key: "inventory", label: "Inventory" },
  { key: "categories", label: "Categories" },
  { key: "stock-history", label: "Stock History" },
];

export function EquipmentPageClient({
  categories,
  equipment,
}: {
  categories: AdminCategory[];
  equipment: AdminEquipment[];
}) {
  const [activeTab, setActiveTab] = useState<Tab>("inventory");
  const [addEquipmentOpen, setAddEquipmentOpen] = useState(false);
  const [viewEquipmentOpen, setViewEquipmentOpen] = useState(false);
  const [editEquipmentOpen, setEditEquipmentOpen] = useState(false);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [editCategoryOpen, setEditCategoryOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<AdminEquipment | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<AdminCategory | null>(null);

  const activeCategories = categories.filter((c) => !c.archived);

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
          onView={(item) => {
            setSelectedEquipment(item);
            setViewEquipmentOpen(true);
          }}
          onEdit={(item) => {
            setSelectedEquipment(item);
            setEditEquipmentOpen(true);
          }}
        />
      )}

      {activeTab === "categories" && (
        <CategoriesTab
          items={categories}
          onEdit={(cat) => {
            setSelectedCategory(cat);
            setEditCategoryOpen(true);
          }}
        />
      )}

      {activeTab === "stock-history" && <StockHistoryTab />}

      {/* Modals */}
      {addEquipmentOpen && (
        <AddEquipmentModal
          categories={activeCategories}
          onClose={() => setAddEquipmentOpen(false)}
        />
      )}
      {viewEquipmentOpen && selectedEquipment && (
        <ViewEquipmentModal
          equipment={selectedEquipment}
          onClose={() => {
            setViewEquipmentOpen(false);
            setSelectedEquipment(null);
          }}
          onEdit={() => {
            setViewEquipmentOpen(false);
            setEditEquipmentOpen(true);
          }}
        />
      )}
      {editEquipmentOpen && selectedEquipment && (
        <EditEquipmentModal
          equipment={selectedEquipment}
          categories={activeCategories}
          onClose={() => {
            setEditEquipmentOpen(false);
            setSelectedEquipment(null);
          }}
        />
      )}
      {addCategoryOpen && (
        <AddCategoryModal onClose={() => setAddCategoryOpen(false)} />
      )}
      {editCategoryOpen && selectedCategory && (
        <EditCategoryModal
          category={selectedCategory}
          onClose={() => {
            setEditCategoryOpen(false);
            setSelectedCategory(null);
          }}
        />
      )}
    </div>
  );
}
