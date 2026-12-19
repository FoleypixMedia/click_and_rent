import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  EQUIPMENT,
  categoryLabel,
  countByCategory,
  filterEquipment,
  hasActiveFilters,
  type CatalogFilters,
} from "@/lib/equipment/catalog";

function withFilters(overrides: Partial<CatalogFilters> = {}): CatalogFilters {
  return { ...DEFAULT_FILTERS, ...overrides };
}

describe("equipment catalogue filters", () => {
  it("sorts by name by default", () => {
    const results = filterEquipment(EQUIPMENT, DEFAULT_FILTERS);

    expect(results).toHaveLength(EQUIPMENT.length);
    expect(results.map((item) => item.name)).toEqual(
      [...EQUIPMENT].map((item) => item.name).sort((a, b) => a.localeCompare(b)),
    );
  });

  it("filters by category", () => {
    const results = filterEquipment(
      EQUIPMENT,
      withFilters({ category: "camera" }),
    );

    expect(results).toHaveLength(2);
    expect(results.every((item) => item.category === "camera")).toBe(true);
  });

  it("matches the search against name and category label", () => {
    expect(
      filterEquipment(EQUIPMENT, withFilters({ search: "zilla" })),
    ).toHaveLength(0);
    expect(
      filterEquipment(EQUIPMENT, withFilters({ search: "sony" })),
    ).toHaveLength(3);
    expect(
      filterEquipment(EQUIPMENT, withFilters({ search: "cinema" })),
    ).toHaveLength(1);
  });

  it("keeps prices at or below the maximum (Up to)", () => {
    const results = filterEquipment(
      EQUIPMENT,
      withFilters({ maxPrice: 1500 }),
    );

    expect(
      results.map((item) => item.pricePerDay).sort((a, b) => a - b),
    ).toEqual([600, 1200, 1500]);
  });

  it("filters out-of-stock items when availability is set", () => {
    const items = [
      ...EQUIPMENT,
      {
        ...EQUIPMENT[0],
        id: "sold-out",
        name: "Sold out rig",
        stock: 0,
      },
    ];

    const available = filterEquipment(
      items,
      withFilters({ availability: "available" }),
    );
    const unavailable = filterEquipment(
      items,
      withFilters({ availability: "unavailable" }),
    );

    expect(available.some((item) => item.stock === 0)).toBe(false);
    expect(unavailable.map((item) => item.id)).toEqual(["sold-out"]);
  });

  it("sorts by price in both directions", () => {
    const ascending = filterEquipment(
      EQUIPMENT,
      withFilters({ sort: "price-asc" }),
    );
    const descending = filterEquipment(
      EQUIPMENT,
      withFilters({ sort: "price-desc" }),
    );

    expect(ascending[0]?.pricePerDay).toBe(600);
    expect(ascending.at(-1)?.pricePerDay).toBe(4500);
    expect(descending[0]?.pricePerDay).toBe(4500);
    expect(descending.at(-1)?.pricePerDay).toBe(600);
  });

  it("combines filters", () => {
    const results = filterEquipment(
      EQUIPMENT,
      withFilters({ category: "camera", maxPrice: 3000 }),
    );

    expect(results.map((item) => item.id)).toEqual(["sony-zv-e1"]);
  });
});

describe("equipment catalogue helpers", () => {
  it("counts items per category", () => {
    const counts = countByCategory(EQUIPMENT);

    expect(counts.camera).toBe(2);
    expect(counts.lighting).toBe(1);
    expect(counts.monitor).toBe(1);
    expect(counts.headphones).toBe(1);
    expect(counts.support).toBe(1);
  });

  it("labels categories", () => {
    expect(categoryLabel("all")).toBe("All equipment");
    expect(categoryLabel("camera")).toBe("Camera");
  });

  it("detects active filters", () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters(withFilters({ category: "camera" }))).toBe(true);
    expect(hasActiveFilters(withFilters({ search: "  " }))).toBe(false);
    expect(hasActiveFilters(withFilters({ maxPrice: 3000 }))).toBe(true);
  });
});
