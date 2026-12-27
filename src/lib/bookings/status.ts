/**
 * Rental booking status and payment status vocabulary, shared by the database
 * read model, booking history list, and booking details.
 */

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "ongoing",
  "completed",
  "cancelled",
  "expired",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const CURRENT_BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "ongoing",
] as const;

export type CurrentBookingStatus = (typeof CURRENT_BOOKING_STATUSES)[number];

export const PAST_BOOKING_STATUSES = [
  "completed",
  "cancelled",
  "expired",
] as const;

export type PastBookingStatus = (typeof PAST_BOOKING_STATUSES)[number];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  ongoing: "Ongoing",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
};

export const PAYMENT_STATUSES = [
  "unpaid",
  "pending",
  "paid",
  "refunded",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  pending: "Pending",
  paid: "Paid",
  refunded: "Refunded",
};

export function isBookingStatus(value: unknown): value is BookingStatus {
  return (
    typeof value === "string" &&
    (BOOKING_STATUSES as readonly string[]).includes(value)
  );
}

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return (
    typeof value === "string" &&
    (PAYMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function isCurrentBookingStatus(
  status: BookingStatus,
): status is CurrentBookingStatus {
  return (CURRENT_BOOKING_STATUSES as readonly string[]).includes(status);
}

export function isPastBookingStatus(
  status: BookingStatus,
): status is PastBookingStatus {
  return (PAST_BOOKING_STATUSES as readonly string[]).includes(status);
}

/** Tailwind classes for a booking status pill (existing theme tokens only). */
export function bookingStatusBadgeClass(status: BookingStatus): string {
  switch (status) {
    case "pending":
      return "border-border bg-muted text-foreground";
    case "confirmed":
      return "border-primary/40 bg-primary/10 text-primary";
    case "ongoing":
      return "border-accent/40 bg-accent/10 text-accent";
    case "completed":
      return "border-accent/40 bg-accent/10 text-accent";
    case "cancelled":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "expired":
      return "border-border bg-background text-muted-foreground";
  }
}

/** Tailwind classes for a payment status pill (existing theme tokens only). */
export function paymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case "unpaid":
      return "border-border bg-muted text-foreground";
    case "pending":
      return "border-primary/40 bg-primary/10 text-primary";
    case "paid":
      return "border-accent/40 bg-accent/10 text-accent";
    case "refunded":
      return "border-border bg-background text-muted-foreground";
  }
}
