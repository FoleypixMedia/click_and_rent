import { describe, expect, it } from "vitest";
import {
  ADMIN_BOOKING_SELECT,
  parseAdminBookingRow,
} from "@/lib/bookings/admin";

function rawRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "rental-1",
    reference: "CR-AB12-CD34",
    status: "pending",
    payment_status: "unpaid",
    hold_expires_at: "2026-12-21T10:00:00.000Z",
    created_at: "2026-12-20T10:00:00.000Z",
    customer_id: "22222222-2222-4222-8222-222222222222",
    profiles: { full_name: "  Maria Santos  ", phone: " 0917 555 0100 " },
    rental_items: [],
    rental_status_events: [],
    ...overrides,
  };
}

describe("admin booking read model", () => {
  it("selects the shared booking shape plus customer profile", () => {
    expect(ADMIN_BOOKING_SELECT).toContain("hold_expires_at");
    expect(ADMIN_BOOKING_SELECT).toContain("rental_status_events");
    expect(ADMIN_BOOKING_SELECT).toContain("customer_id");
    expect(ADMIN_BOOKING_SELECT).toContain("profiles(full_name, phone)");
  });

  it("parses a booking with its customer profile", () => {
    const parsed = parseAdminBookingRow(rawRow());

    expect(parsed?.booking.reference).toBe("CR-AB12-CD34");
    expect(parsed?.booking.holdExpiresAt).toBe("2026-12-21T10:00:00.000Z");
    expect(parsed?.customerId).toBe("22222222-2222-4222-8222-222222222222");
    expect(parsed?.customerName).toBe("Maria Santos");
    expect(parsed?.customerPhone).toBe("0917 555 0100");
  });

  it("handles an array-shaped profile, missing profile, and missing phone", () => {
    expect(
      parseAdminBookingRow(
        rawRow({
          profiles: [{ full_name: "Array Customer", phone: "" }, { full_name: "Other" }],
        }),
      ),
    ).toMatchObject({ customerName: "Array Customer", customerPhone: null });

    expect(parseAdminBookingRow(rawRow({ profiles: null }))).toMatchObject({
      customerName: "Customer",
      customerPhone: null,
    });
  });

  it("returns null for invalid booking or customer fields", () => {
    expect(parseAdminBookingRow(null)).toBeNull();
    expect(
      parseAdminBookingRow(rawRow({ customer_id: "" })),
    ).toBeNull();
    expect(
      parseAdminBookingRow(rawRow({ payment_status: "overdue" })),
    ).toBeNull();
    expect(
      parseAdminBookingRow(rawRow({ hold_expires_at: null })),
    ).toBeNull();
  });
});
