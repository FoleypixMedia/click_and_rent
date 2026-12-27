import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  bookingStatusBadgeClass,
  paymentStatusBadgeClass,
  type BookingStatus,
  type PaymentStatus,
} from "@/lib/bookings/status";

const BADGE_BASE =
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide";

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`${BADGE_BASE} ${bookingStatusBadgeClass(status)}`}>
      <span className="sr-only">Booking status: </span>
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={`${BADGE_BASE} ${paymentStatusBadgeClass(status)}`}>
      <span className="sr-only">Payment status: </span>
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}
