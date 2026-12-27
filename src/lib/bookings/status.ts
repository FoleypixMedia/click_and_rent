/**
 * Rental booking status, payment status, transition, and timeline vocabulary,
 * shared by the database read model, booking history, details, and admin
 * tracking surfaces.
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

export const BOOKING_ACTOR_ROLES = ["customer", "admin", "system"] as const;

export type BookingActorRole = (typeof BOOKING_ACTOR_ROLES)[number];

export type BookingStatusEvent = {
  id: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actorId: string | null;
  actorRole: BookingActorRole;
  note: string | null;
  createdAt: string;
};

export type TimelineViewer = "customer" | "admin";

/** Allowed lifecycle changes; terminal statuses have no outgoing transitions. */
export const BOOKING_TRANSITIONS: Record<
  BookingStatus,
  readonly BookingStatus[]
> = {
  pending: ["confirmed", "cancelled", "expired"],
  confirmed: ["ongoing", "cancelled"],
  ongoing: ["completed"],
  completed: [],
  cancelled: [],
  expired: [],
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

export function isBookingActorRole(
  value: unknown,
): value is BookingActorRole {
  return (
    typeof value === "string" &&
    (BOOKING_ACTOR_ROLES as readonly string[]).includes(value)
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

export function allowedBookingTransitions(
  status: BookingStatus,
): readonly BookingStatus[] {
  return BOOKING_TRANSITIONS[status];
}

export function isAllowedBookingTransition(
  from: BookingStatus,
  to: BookingStatus,
): boolean {
  return allowedBookingTransitions(from).includes(to);
}

/** Customers may cancel their own pending or confirmed bookings only. */
export function canCustomerCancelBooking(status: BookingStatus): boolean {
  return status === "pending" || status === "confirmed";
}

/** Human action label for one allowed transition. */
export function bookingTransitionLabel(
  from: BookingStatus,
  to: BookingStatus,
): string {
  if (from === "pending" && to === "confirmed") return "Confirm booking";
  if (to === "cancelled") return "Cancel booking";
  if (from === "pending" && to === "expired") return "Expire booking";
  if (from === "confirmed" && to === "ongoing") return "Mark as ongoing";
  if (from === "ongoing" && to === "completed") return "Mark as completed";
  return `Move to ${BOOKING_STATUS_LABELS[to].toLowerCase()}`;
}

/** Timeline wording for a creation or transition event. */
export function bookingEventDescription(event: {
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
}): string {
  if (event.fromStatus === null) {
    return `Created as ${BOOKING_STATUS_LABELS[event.toStatus]}`;
  }
  return `${BOOKING_STATUS_LABELS[event.fromStatus]} → ${BOOKING_STATUS_LABELS[event.toStatus]}`;
}

/**
 * Actor label shown in the status timeline. Customers see "You" for their
 * own actions; admins see "Customer" instead to stay unambiguous.
 */
export function bookingEventActorLabel(
  actorRole: BookingActorRole,
  viewer: TimelineViewer,
): string {
  if (actorRole === "system") return "System";
  if (actorRole === "admin") return "Rental team";
  return viewer === "customer" ? "You" : "Customer";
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
