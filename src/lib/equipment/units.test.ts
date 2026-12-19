import { describe, expect, it } from "vitest";
import {
  UNIT_STATUSES,
  UNIT_STATUS_LABELS,
  describeUnitChange,
  isUnitStatus,
  summarizeUnits,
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
});
