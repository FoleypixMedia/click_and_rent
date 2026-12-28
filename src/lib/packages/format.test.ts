import { describe, expect, it } from "vitest";
import { formatPackagePrice } from "@/lib/packages/format";

describe("formatPackagePrice", () => {
  it("shows two decimal places for package prices", () => {
    expect(formatPackagePrice(1500.5)).toBe("₱1,500.50");
    expect(formatPackagePrice(2499.99)).toBe("₱2,499.99");
  });

  it("formats whole-peso and zero prices with cents", () => {
    expect(formatPackagePrice(3500)).toBe("₱3,500.00");
    expect(formatPackagePrice(0)).toBe("₱0.00");
  });

  it("renders a dash for null or undefined", () => {
    expect(formatPackagePrice(null)).toBe("—");
    expect(formatPackagePrice(undefined)).toBe("—");
  });
});
