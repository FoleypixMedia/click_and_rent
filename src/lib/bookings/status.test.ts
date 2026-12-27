import { describe, expect, it } from "vitest";
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  bookingStatusBadgeClass,
  isBookingStatus,
  isCurrentBookingStatus,
  isPastBookingStatus,
  isPaymentStatus,
  paymentStatusBadgeClass,
} from "@/lib/bookings/status";

describe("booking status vocabulary", () => {
  it("accepts exactly the six booking statuses", () => {
    expect(BOOKING_STATUSES).toEqual([
      "pending",
      "confirmed",
      "ongoing",
      "completed",
      "cancelled",
      "expired",
    ]);

    for (const status of BOOKING_STATUSES) {
      expect(isBookingStatus(status)).toBe(true);
      expect(BOOKING_STATUS_LABELS[status]).toBeTruthy();
      expect(bookingStatusBadgeClass(status)).toContain("border-");
    }

    expect(isBookingStatus("held")).toBe(false);
    expect(isBookingStatus("PENDING")).toBe(false);
    expect(isBookingStatus(null)).toBe(false);
  });

  it("classifies current and past statuses", () => {
    expect(isCurrentBookingStatus("pending")).toBe(true);
    expect(isCurrentBookingStatus("confirmed")).toBe(true);
    expect(isCurrentBookingStatus("ongoing")).toBe(true);

    expect(isCurrentBookingStatus("completed")).toBe(false);
    expect(isCurrentBookingStatus("cancelled")).toBe(false);
    expect(isCurrentBookingStatus("expired")).toBe(false);

    expect(isPastBookingStatus("completed")).toBe(true);
    expect(isPastBookingStatus("cancelled")).toBe(true);
    expect(isPastBookingStatus("expired")).toBe(true);
    expect(isPastBookingStatus("pending")).toBe(false);
  });
});

describe("payment status vocabulary", () => {
  it("accepts exactly the four payment statuses", () => {
    expect(PAYMENT_STATUSES).toEqual(["unpaid", "pending", "paid", "refunded"]);

    for (const status of PAYMENT_STATUSES) {
      expect(isPaymentStatus(status)).toBe(true);
      expect(PAYMENT_STATUS_LABELS[status]).toBeTruthy();
      expect(paymentStatusBadgeClass(status)).toContain("border-");
    }

    expect(isPaymentStatus("overdue")).toBe(false);
    expect(isPaymentStatus(undefined)).toBe(false);
  });
});
