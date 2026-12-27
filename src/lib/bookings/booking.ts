/**
 * Pure rental booking read model helpers: row parsing, price maths, rental
 * windows, and Current/Past history grouping.
 *
 * Snapshots (name, price per day, quantity, inclusive dates) are the source of
 * truth for a booking; totals are always derived from them so history stays
 * stable after equipment edits or archival.
 */

import { countInclusiveDays } from "@/lib/equipment/availability";
import {
  isBookingStatus,
  isCurrentBookingStatus,
  isPastBookingStatus,
  isPaymentStatus,
  type BookingStatus,
  type PaymentStatus,
} from "@/lib/bookings/status";

export const BOOKING_REFERENCE_PATTERN = /^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** PostgREST select used by both booking history and booking detail queries. */
export const BOOKING_SELECT =
  "id, reference, status, payment_status, created_at, rental_items(id, equipment_id, equipment_name, price_per_day, quantity, start_date, end_date)";

export const MAX_RENTAL_ITEM_QUANTITY = 99;

export type RentalItem = {
  id: string;
  equipmentId: string | null;
  equipmentName: string;
  pricePerDay: number;
  quantity: number;
  /** Inclusive first rental day, YYYY-MM-DD. */
  startDate: string;
  /** Inclusive last rental day, YYYY-MM-DD. */
  endDate: string;
};

export type Booking = {
  id: string;
  reference: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
  items: RentalItem[];
};

export type BookingWindow = {
  startDate: string;
  endDate: string;
};

export type BookingHistory = {
  current: Booking[];
  past: Booking[];
};

export function normalizeBookingReference(value: string): string | null {
  const normalized = value.trim().toUpperCase();
  return BOOKING_REFERENCE_PATTERN.test(normalized) ? normalized : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toMoney(value: unknown): number | null {
  const amount =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;

  if (!Number.isFinite(amount) || amount < 0) return null;
  return amount;
}

function parseRentalItem(raw: unknown): RentalItem | null {
  if (!isRecord(raw)) return null;

  const { id, equipment_id, equipment_name } = raw;

  if (typeof id !== "string" || !id.trim()) return null;
  if (typeof equipment_name !== "string" || !equipment_name.trim()) return null;

  const equipmentId =
    typeof equipment_id === "string" && equipment_id.trim()
      ? equipment_id
      : null;

  const pricePerDay = toMoney(raw.price_per_day);
  if (pricePerDay === null) return null;

  const quantity = raw.quantity;
  if (
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_RENTAL_ITEM_QUANTITY
  ) {
    return null;
  }

  const startDate = raw.start_date;
  const endDate = raw.end_date;
  if (typeof startDate !== "string" || typeof endDate !== "string") {
    return null;
  }
  if (countInclusiveDays(startDate, endDate) === null) return null;

  return {
    id,
    equipmentId,
    equipmentName: equipment_name.trim(),
    pricePerDay,
    quantity,
    startDate,
    endDate,
  };
}

/** Validates one Supabase rental row; returns null when any field is invalid. */
export function parseBooking(raw: unknown): Booking | null {
  if (!isRecord(raw)) return null;

  const { id, reference, status, payment_status, created_at } = raw;

  if (typeof id !== "string" || !id.trim()) return null;
  if (typeof reference !== "string" || !BOOKING_REFERENCE_PATTERN.test(reference)) {
    return null;
  }
  if (!isBookingStatus(status) || !isPaymentStatus(payment_status)) return null;
  if (
    typeof created_at !== "string" ||
    Number.isNaN(Date.parse(created_at))
  ) {
    return null;
  }

  const rawItems = raw.rental_items;
  if (!Array.isArray(rawItems)) return null;

  const items: RentalItem[] = [];
  for (const rawItem of rawItems) {
    const item = parseRentalItem(rawItem);
    if (!item) return null;
    items.push(item);
  }

  return {
    id,
    reference,
    status,
    paymentStatus: payment_status,
    createdAt: created_at,
    items,
  };
}

/** Inclusive rental day count for one item, or null for an invalid range. */
export function itemDays(
  item: Pick<RentalItem, "startDate" | "endDate">,
): number | null {
  return countInclusiveDays(item.startDate, item.endDate);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Price for one item: daily rate × inclusive days × quantity. */
export function itemLineTotal(
  item: Pick<
    RentalItem,
    "pricePerDay" | "quantity" | "startDate" | "endDate"
  >,
): number {
  const days = itemDays(item);
  if (days === null || !Number.isFinite(item.pricePerDay) || item.pricePerDay < 0) {
    return 0;
  }
  if (!Number.isInteger(item.quantity) || item.quantity < 1) return 0;
  return roundMoney(item.pricePerDay * days * item.quantity);
}

/** Sum of all item line totals, rounded to centavos. */
export function bookingTotal(
  items: ReadonlyArray<
    Pick<RentalItem, "pricePerDay" | "quantity" | "startDate" | "endDate">
  >,
): number {
  return roundMoney(
    items.reduce((sum, item) => sum + itemLineTotal(item), 0),
  );
}

/** Overall rental window spanning every item, or null when there are none. */
export function bookingWindow(
  items: ReadonlyArray<Pick<RentalItem, "startDate" | "endDate">>,
): BookingWindow | null {
  let startDate: string | null = null;
  let endDate: string | null = null;

  for (const item of items) {
    if (countInclusiveDays(item.startDate, item.endDate) === null) continue;
    if (startDate === null || item.startDate < startDate) {
      startDate = item.startDate;
    }
    if (endDate === null || item.endDate > endDate) {
      endDate = item.endDate;
    }
  }

  return startDate !== null && endDate !== null
    ? { startDate, endDate }
    : null;
}

/** Total number of physical units across all lines in a booking. */
export function bookingUnitCount(
  items: ReadonlyArray<Pick<RentalItem, "quantity">>,
): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

function createdAtDesc(a: Booking, b: Booking): number {
  return b.createdAt.localeCompare(a.createdAt);
}

function currentStartDate(booking: Booking): string {
  return bookingWindow(booking.items)?.startDate ?? "9999-12-31";
}

function pastEndDate(booking: Booking): string {
  return bookingWindow(booking.items)?.endDate ?? "";
}

/**
 * Splits bookings into Current (pending/confirmed/ongoing, soonest rental
 * start first) and Past (completed/cancelled/expired, most recent rental end
 * first). Ties fall back to newest created booking.
 */
export function splitBookingHistory(
  bookings: ReadonlyArray<Booking>,
): BookingHistory {
  const current = bookings
    .filter((booking) => isCurrentBookingStatus(booking.status))
    .sort((a, b) => {
      const byStart = currentStartDate(a).localeCompare(currentStartDate(b));
      return byStart !== 0 ? byStart : createdAtDesc(a, b);
    });

  const past = bookings
    .filter((booking) => isPastBookingStatus(booking.status))
    .sort((a, b) => {
      const byEnd = pastEndDate(b).localeCompare(pastEndDate(a));
      return byEnd !== 0 ? byEnd : createdAtDesc(a, b);
    });

  return { current, past };
}
