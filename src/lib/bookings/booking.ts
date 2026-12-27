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
  isBookingActorRole,
  isBookingStatus,
  isCurrentBookingStatus,
  isPastBookingStatus,
  isPaymentStatus,
  type BookingActorRole,
  type BookingStatus,
  type BookingStatusEvent,
  type PaymentStatus,
} from "@/lib/bookings/status";

export type { BookingStatusEvent } from "@/lib/bookings/status";

export const BOOKING_REFERENCE_PATTERN = /^CR-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** PostgREST select used by booking history, detail, and admin tracking queries. */
export const BOOKING_SELECT =
  "id, reference, status, payment_status, hold_expires_at, created_at, rental_items(id, equipment_id, equipment_name, price_per_day, quantity, start_date, end_date), rental_status_events(id, from_status, to_status, actor_id, actor_role, note, created_at)";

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
  /** Pending booking hold deadline; null for every non-pending status. */
  holdExpiresAt: string | null;
  createdAt: string;
  items: RentalItem[];
  events: BookingStatusEvent[];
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

function parseStatusEvent(raw: unknown): BookingStatusEvent | null {
  if (!isRecord(raw)) return null;

  const { id, from_status, to_status, actor_id, actor_role, note, created_at } =
    raw;

  if (typeof id !== "string" || !id.trim()) return null;
  if (
    from_status !== null &&
    from_status !== undefined &&
    !isBookingStatus(from_status)
  ) {
    return null;
  }
  if (!isBookingStatus(to_status)) return null;
  if (
    actor_id !== null &&
    actor_id !== undefined &&
    (typeof actor_id !== "string" || !actor_id.trim())
  ) {
    return null;
  }
  if (!isBookingActorRole(actor_role)) return null;
  if (
    note !== null &&
    note !== undefined &&
    typeof note !== "string"
  ) {
    return null;
  }
  if (
    typeof created_at !== "string" ||
    Number.isNaN(Date.parse(created_at))
  ) {
    return null;
  }

  return {
    id,
    fromStatus: (from_status ?? null) as BookingStatus | null,
    toStatus: to_status,
    actorId: (actor_id ?? null) as string | null,
    actorRole: actor_role as BookingActorRole,
    note: note ?? null,
    createdAt: created_at,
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

  let holdExpiresAt: string | null = null;
  if (raw.hold_expires_at !== null && raw.hold_expires_at !== undefined) {
    if (
      typeof raw.hold_expires_at !== "string" ||
      Number.isNaN(Date.parse(raw.hold_expires_at))
    ) {
      return null;
    }
    holdExpiresAt = raw.hold_expires_at;
  }
  if (status === "pending" && holdExpiresAt === null) return null;

  const rawItems = raw.rental_items;
  if (!Array.isArray(rawItems)) return null;

  const items: RentalItem[] = [];
  for (const rawItem of rawItems) {
    const item = parseRentalItem(rawItem);
    if (!item) return null;
    items.push(item);
  }

  const rawEvents = raw.rental_status_events;
  if (!Array.isArray(rawEvents)) return null;

  const events: BookingStatusEvent[] = [];
  for (const rawEvent of rawEvents) {
    const event = parseStatusEvent(rawEvent);
    if (!event) return null;
    events.push(event);
  }
  events.sort((a, b) => {
    const byTime = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return byTime !== 0 ? byTime : a.id.localeCompare(b.id);
  });

  return {
    id,
    reference,
    status,
    paymentStatus: payment_status,
    holdExpiresAt,
    createdAt: created_at,
    items,
    events,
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
