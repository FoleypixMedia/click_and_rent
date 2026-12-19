import { describe, expect, it } from "vitest";
import { formatCurrency } from "@/lib/equipment/format";

describe("formatCurrency", () => {
  it("formats whole pesos with the en-PH currency symbol", () => {
    expect(formatCurrency(3500)).toBe("₱3,500");
  });

  it("rounds to the nearest peso", () => {
    expect(formatCurrency(3499.5)).toBe("₱3,500");
  });

  it("formats zero", () => {
    expect(formatCurrency(0)).toBe("₱0");
  });

  it("renders a dash for null or undefined", () => {
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency(undefined)).toBe("—");
  });
});
