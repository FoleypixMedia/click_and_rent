import { describe, expect, it } from "vitest";
import {
  MARKABLE_UNIT_STATUSES,
  UNAVAILABLE_UNIT_STATUSES,
  UNIT_STATUSES,
  UNIT_STATUS_LABELS,
  describeUnitChange,
  isUnitStatus,
  summarizeUnits,
  unavailableUnitCounts,
  unitStatusBadgeClass,
} from "@/lib/equipment/units";

describe("equipment unit helpers", () => {
  it("recognizes the five lifecycle statuses", () => {
    for (const status of UNIT_STATUSES) {
      expect(isUnitStatus(status)).toBe(true);
      expect(UNIT_STATUS_LABELS[status]).toBeTruthy();
    }

    expect(isUnitStatus("lost")).toBe(false);
    expect(isUnitStatus("")).toBe(false);
  });

  it("summarizes an empty list as zeros", () => {
    expect(summarizeUnits([])).toEqual({
      total: 0,
      available: 0,
      rented: 0,
      maintenance: 0,
      damaged: 0,
      retired: 0,
    });
  });

  it("counts units by status and totals every registered unit", () => {
    const summary = summarizeUnits([
      { status: "available" },
      { status: "available" },
      { status: "rented" },
      { status: "maintenance" },
      { status: "damaged" },
      { status: "retired" },
    ]);

    expect(summary).toEqual({
      total: 6,
      available: 2,
      rented: 1,
      maintenance: 1,
      damaged: 1,
      retired: 1,
    });
  });

  it("describes registrations and status transitions", () => {
    expect(describeUnitChange(null, "available")).toBe("Registered");
    expect(describeUnitChange("available", "rented")).toBe(
      "Available → Rented",
    );
    expect(describeUnitChange("available", "maintenance")).toBe(
      "Available → Maintenance",
    );
    expect(describeUnitChange("damaged", "retired")).toBe("Damaged → Retired");
  });

  it("gives every status a badge class", () => {
    for (const status of UNIT_STATUSES) {
      expect(unitStatusBadgeClass(status)).toContain("border");
    }
  });

  it("orders unavailable statuses and limits quick marks to repair states", () => {
    expect(UNAVAILABLE_UNIT_STATUSES).toEqual([
      "rented",
      "maintenance",
      "damaged",
      "retired",
    ]);
    expect(MARKABLE_UNIT_STATUSES).toEqual([
      "maintenance",
      "damaged",
      "retired",
    ]);
  });

  it("returns only non-zero unavailable counts in display order", () => {
    const summary = summarizeUnits([
      { status: "available" },
      { status: "available" },
      { status: "rented" },
      { status: "maintenance" },
      { status: "damaged" },
      { status: "retired" },
    ]);

    expect(unavailableUnitCounts(summary)).toEqual([
      { status: "rented", count: 1 },
      { status: "maintenance", count: 1 },
      { status: "damaged", count: 1 },
      { status: "retired", count: 1 },
    ]);
  });

  it("returns an empty unavailable breakdown when all units are available", () => {
    expect(
      unavailableUnitCounts(summarizeUnits([{ status: "available" }])),
    ).toEqual([]);
    expect(unavailableUnitCounts(summarizeUnits([]))).toEqual([]);
  });
});
