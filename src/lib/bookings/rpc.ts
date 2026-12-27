/**
 * Pure parsers for rental booking RPC payloads.
 *
 * The database RPCs return JSON that must be validated before the app trusts
 * it, especially when it decides where to navigate or whether a mutation
 * succeeded.
 */
import { BOOKING_REFERENCE_PATTERN } from "@/lib/bookings/booking";
import { isBookingStatus, type BookingStatus } from "@/lib/bookings/status";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Extracts the booking reference from `submit_rental_booking`'s payload. */
export function parseSubmissionBookingReference(data: unknown): string | null {
  if (!isRecord(data)) return null;
  const { reference } = data;
  if (
    typeof reference !== "string" ||
    !BOOKING_REFERENCE_PATTERN.test(reference)
  ) {
    return null;
  }
  return reference;
}

export type TransitionRpcOutcome =
  | {
      ok: true;
      bookingId: string;
      reference: string;
      status: BookingStatus;
    }
  | {
      ok: false;
      code: "expired";
      bookingId: string;
      reference: string;
      status: "expired";
    };

type TransitionBookingIdentity = {
  bookingId: string;
  reference: string;
  status: BookingStatus;
};

function parseTransitionBookingRow(
  raw: Record<string, unknown>,
): TransitionBookingIdentity | null {
  const { id, reference, status } = raw;
  if (typeof id !== "string" || !id.trim()) return null;
  if (
    typeof reference !== "string" ||
    !BOOKING_REFERENCE_PATTERN.test(reference)
  ) {
    return null;
  }
  if (!isBookingStatus(status)) return null;
  return { bookingId: id, reference, status };
}

/**
 * Parses `transition_rental_booking` output. The RPC returns the updated
 * booking row on success, and the expired booking row when a lapsed pending
 * booking was swept instead.
 */
export function parseTransitionRpcOutcome(
  data: unknown,
): TransitionRpcOutcome | null {
  if (!isRecord(data)) return null;

  const rawBooking = data.booking;
  if (!isRecord(rawBooking)) return null;

  const booking = parseTransitionBookingRow(rawBooking);
  if (!booking) return null;

  if (data.ok === true) {
    return { ok: true, ...booking };
  }

  if (
    data.ok === false &&
    data.code === "expired" &&
    booking.status === "expired"
  ) {
    return { ok: false, code: "expired", ...booking, status: "expired" };
  }

  return null;
}
