import { describe, expect, it } from "vitest";
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  allowedBookingTransitions,
  bookingEventActorLabel,
  bookingEventDescription,
  bookingStatusBadgeClass,
  bookingTransitionLabel,
  canCustomerCancelBooking,
  isAllowedBookingTransition,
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

describe("booking status transitions", () => {
  it("allows only the documented transitions", () => {
    expect(allowedBookingTransitions("pending")).toEqual([
      "confirmed",
      "cancelled",
      "expired",
    ]);
    expect(allowedBookingTransitions("confirmed")).toEqual([
      "ongoing",
      "cancelled",
    ]);
    expect(allowedBookingTransitions("ongoing")).toEqual(["completed"]);
    expect(allowedBookingTransitions("completed")).toEqual([]);
    expect(allowedBookingTransitions("cancelled")).toEqual([]);
    expect(allowedBookingTransitions("expired")).toEqual([]);

    expect(isAllowedBookingTransition("pending", "confirmed")).toBe(true);
    expect(isAllowedBookingTransition("pending", "completed")).toBe(false);
    expect(isAllowedBookingTransition("ongoing", "cancelled")).toBe(false);
    expect(isAllowedBookingTransition("cancelled", "pending")).toBe(false);
  });

  it("lets customers cancel only pending or confirmed bookings", () => {
    expect(canCustomerCancelBooking("pending")).toBe(true);
    expect(canCustomerCancelBooking("confirmed")).toBe(true);
    expect(canCustomerCancelBooking("ongoing")).toBe(false);
    expect(canCustomerCancelBooking("completed")).toBe(false);
    expect(canCustomerCancelBooking("cancelled")).toBe(false);
    expect(canCustomerCancelBooking("expired")).toBe(false);
  });

  it("labels transitions and timeline events", () => {
    expect(bookingTransitionLabel("pending", "confirmed")).toBe(
      "Confirm booking",
    );
    expect(bookingTransitionLabel("confirmed", "ongoing")).toBe(
      "Mark as ongoing",
    );
    expect(bookingTransitionLabel("ongoing", "completed")).toBe(
      "Mark as completed",
    );
    expect(bookingTransitionLabel("confirmed", "cancelled")).toBe(
      "Cancel booking",
    );

    expect(
      bookingEventDescription({ fromStatus: null, toStatus: "pending" }),
    ).toBe("Created as Pending");
    expect(
      bookingEventDescription({ fromStatus: "pending", toStatus: "confirmed" }),
    ).toBe("Pending → Confirmed");

    expect(bookingEventActorLabel("customer", "customer")).toBe("You");
    expect(bookingEventActorLabel("customer", "admin")).toBe("Customer");
    expect(bookingEventActorLabel("admin", "customer")).toBe("Rental team");
    expect(bookingEventActorLabel("system", "customer")).toBe("System");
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
