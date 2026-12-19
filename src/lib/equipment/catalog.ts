/**
 * Demo equipment catalogue plus the pure filtering/sorting logic behind the
 * equipment page. Kept separate from the UI so the rules are unit-testable.
 *
 * The six items match the six product photos in `public/equipment`. Those
 * photos already carry a "3 Available" badge, so stock is three for each until
 * real inventory data replaces this demo list.
 */

export const CATEGORY_OPTIONS = [
  { value: "all", label: "All equipment" },
  { value: "camera", label: "Camera" },
  { value: "lighting", label: "Lighting" },
  { value: "monitor", label: "Monitor" },
  { value: "headphones", label: "Headphones" },
  { value: "support", label: "Support" },
] as const;

export type CategoryFilter = (typeof CATEGORY_OPTIONS)[number]["value"];
export type EquipmentCategory = Exclude<CategoryFilter, "all">;
export type AvailabilityFilter = "all" | "available" | "unavailable";
export type SortOrder = "name" | "price-asc" | "price-desc";

/** Bounds of the "price range" slider, in pesos per day. */
export const PRICE_MIN = 200;
export const PRICE_MAX = 6000;

export const AVAILABILITY_OPTIONS: {
  value: AvailabilityFilter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "unavailable", label: "Unavailable" },
];

export type EquipmentItem = {
  id: string;
  name: string;
  category: EquipmentCategory;
  /** Short "Category · Type" label, also matched by search. */
  categoryLabel: string;
  pricePerDay: number;
  stock: number;
  image: string;
  /** The photo already has a stock badge baked in, so don't overlay another. */
  imageHasBadge?: boolean;
};

export type CatalogFilters = {
  search: string;
  category: CategoryFilter;
  /** Maximum price per day; the slider is "Up to" this value. */
  maxPrice: number;
  availability: AvailabilityFilter;
  sort: SortOrder;
};

export const DEFAULT_FILTERS: CatalogFilters = {
  search: "",
  category: "all",
  maxPrice: PRICE_MAX,
  availability: "all",
  sort: "name",
};

export const EQUIPMENT: EquipmentItem[] = [
  {
    id: "manfrotto-502-tripod",
    name: "Manfrotto 502",
    category: "support",
    categoryLabel: "Support · Tripod",
    pricePerDay: 1200,
    stock: 3,
    image: "/equipment/tripod.png",
  },
  {
    id: "feelworld-lut7-monitor",
    name: "Feelworld LUT7",
    category: "monitor",
    categoryLabel: "Monitor · Field",
    pricePerDay: 1500,
    stock: 3,
    image: "/equipment/monitor.png",
  },
  {
    id: "sony-mdr-7506-headphones",
    name: "Sony MDR-7506",
    category: "headphones",
    categoryLabel: "Audio · Headphones",
    pricePerDay: 600,
    stock: 3,
    image: "/equipment/headphones.png",
  },
  {
    id: "nanlite-fs300c",
    name: "Nanlite FS-300C",
    category: "lighting",
    categoryLabel: "Lighting · LED",
    pricePerDay: 1800,
    stock: 3,
    image: "/equipment/nanlite-fs300c.png",
    imageHasBadge: true,
  },
  {
    id: "sony-fx3",
    name: "Sony FX3",
    category: "camera",
    categoryLabel: "Camera · Cinema",
    pricePerDay: 4500,
    stock: 3,
    image: "/equipment/sony-fx3.png",
    imageHasBadge: true,
  },
  {
    id: "sony-zv-e1",
    name: "Sony ZV-E1",
    category: "camera",
    categoryLabel: "Camera · Mirrorless",
    pricePerDay: 2800,
    stock: 3,
    image: "/equipment/sony-zv-e1.png",
    imageHasBadge: true,
  },
];

/** Applies search, category, price, and availability filters, then sorts. */
export function filterEquipment(
  items: readonly EquipmentItem[],
  filters: CatalogFilters,
): EquipmentItem[] {
  const query = filters.search.trim().toLowerCase();

  const results = items.filter((item) => {
    if (filters.category !== "all" && item.category !== filters.category) {
      return false;
    }

    if (
      query &&
      !`${item.name} ${item.categoryLabel}`.toLowerCase().includes(query)
    ) {
      return false;
    }

    if (item.pricePerDay > filters.maxPrice) {
      return false;
    }

    if (filters.availability === "available" && item.stock <= 0) {
      return false;
    }

    if (filters.availability === "unavailable" && item.stock > 0) {
      return false;
    }

    return true;
  });

  switch (filters.sort) {
    case "price-asc":
      return results.sort((a, b) => a.pricePerDay - b.pricePerDay);
    case "price-desc":
      return results.sort((a, b) => b.pricePerDay - a.pricePerDay);
    default:
      return results.sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** Item counts per category, used for the sidebar badges. */
export function countByCategory(
  items: readonly EquipmentItem[],
): Record<EquipmentCategory, number> {
  const counts: Record<EquipmentCategory, number> = {
    camera: 0,
    lighting: 0,
    monitor: 0,
    headphones: 0,
    support: 0,
  };

  for (const item of items) {
    counts[item.category] += 1;
  }

  return counts;
}

export function categoryLabel(value: CategoryFilter): string {
  return CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? "";
}

/** True when any control differs from its default, for the "Clear" affordance. */
export function hasActiveFilters(filters: CatalogFilters): boolean {
  return (
    filters.search.trim() !== DEFAULT_FILTERS.search ||
    filters.category !== DEFAULT_FILTERS.category ||
    filters.maxPrice !== DEFAULT_FILTERS.maxPrice ||
    filters.availability !== DEFAULT_FILTERS.availability ||
    filters.sort !== DEFAULT_FILTERS.sort
  );
}
