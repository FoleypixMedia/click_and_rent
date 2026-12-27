/**
 * Pure admin rental booking read-model helpers.
 *
 * Admin tracking rows carry the booking read model plus the customer profile
 * shown alongside it. The database remains the source of truth for statuses,
 * transitions, and payment status.
 */
import {
  BOOKING_SELECT,
  parseBooking,
  type Booking,
} from "@/lib/bookings/booking";

export const ADMIN_BOOKING_SELECT = `${BOOKING_SELECT}, customer_id, profiles(full_name, phone)`;

export type AdminBookingRow = {
  booking: Booking;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProfile(raw: unknown): {
  fullName: string | null;
  phone: string | null;
} {
  let profile: unknown = raw;
  if (Array.isArray(raw)) profile = raw[0];

  if (!isRecord(profile)) return { fullName: null, phone: null };

  const fullName =
    typeof profile.full_name === "string" && profile.full_name.trim()
      ? profile.full_name.trim()
      : null;
  const phone =
    typeof profile.phone === "string" && profile.phone.trim()
      ? profile.phone.trim()
      : null;

  return { fullName, phone };
}

export function parseAdminBookingRow(raw: unknown): AdminBookingRow | null {
  const booking = parseBooking(raw);
  if (!booking || !isRecord(raw)) return null;

  const customerId =
    typeof raw.customer_id === "string" && raw.customer_id.trim()
      ? raw.customer_id
      : null;
  if (!customerId) return null;

  const profile = parseProfile(raw.profiles);

  return {
    booking,
    customerId,
    customerName: profile.fullName ?? "Customer",
    customerPhone: profile.phone,
  };
}
