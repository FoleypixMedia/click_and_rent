import { describe, expect, it } from "vitest";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";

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

describe("formatDateTime", () => {
  it("formats a timestamp in Philippine time", () => {
    expect(formatDateTime("2026-12-19T06:51:29Z")).toBe(
      "Dec 19, 2026, 2:51 PM",
    );
  });

  it("rolls over to the next day in Manila when UTC is late evening", () => {
    expect(formatDateTime("2026-12-19T16:05:00Z")).toBe(
      "Dec 20, 2026, 12:05 AM",
    );
  });

  it("renders a dash for invalid or missing values", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDateTime("not a date")).toBe("—");
  });
});
