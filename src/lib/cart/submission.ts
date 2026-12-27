/**
 * Cart booking submission contracts: untrusted input parsing, RPC payload
 * shaping, and result/error vocabulary.
 *
 * The cart view sends only equipment ids, inclusive civil dates, quantities,
 * and a per-attempt idempotency UUID. The server action revalidates every field
 * before calling `submit_rental_booking`; displayed names and prices are never
 * trusted from the browser.
 */
import {
  manilaCalendarDate,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";
import {
  CART_LINE_ERRORS,
  isValidCartLineQuantity,
  type CartLine,
} from "@/lib/cart/cart";
import { isUuid } from "@/lib/validation";

export const MAX_CART_SUBMISSION_LINES = 50;

export const CART_SUBMISSION_ERRORS = {
  signIn: "Sign in to submit your booking.",
  invalidRequest: "Could not submit your booking. Please try again.",
  emptyCart: "Your cart is empty.",
  tooManyLines: "Your cart has too many lines to submit at once.",
  unavailable:
    "Booking submission is temporarily unavailable. Please try again.",
  equipmentUnavailable:
    "Some equipment in your cart is no longer available. Update your cart and try again.",
  unitsUnavailable:
    "One or more selected units are no longer available for those dates. Update your cart and try again.",
  datesInPast: "Rental dates cannot be in the past. Update your cart and try again.",
} as const;

export type CartSubmissionLineInput = {
  equipmentId: string;
  startDate: string;
  endDate: string;
  quantity: number;
};

export type CartSubmissionRequest = {
  idempotencyKey: string;
  lines: CartSubmissionLineInput[];
};

export type CartSubmissionRpcLine = {
  equipment_id: string;
  start_date: string;
  end_date: string;
  quantity: number;
};

export type ParsedCartSubmissionInput =
  | {
      ok: true;
      idempotencyKey: string;
      lines: CartSubmissionRpcLine[];
    }
  | { ok: false; error: string };

export type CartSubmissionResult =
  | { status: "success"; reference: string }
  | { status: "signIn"; error: string }
  | { status: "invalid"; error: string }
  | { status: "unavailable"; error: string };

export function parseCartSubmissionInput(
  input: unknown,
  minDate: string = manilaCalendarDate(),
): ParsedCartSubmissionInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: CART_SUBMISSION_ERRORS.invalidRequest };
  }

  const record = input as Record<string, unknown>;
  if (!isUuid(record.idempotencyKey)) {
    return { ok: false, error: CART_SUBMISSION_ERRORS.invalidRequest };
  }

  const lines = record.lines;
  if (!Array.isArray(lines)) {
    return { ok: false, error: CART_SUBMISSION_ERRORS.invalidRequest };
  }
  if (lines.length === 0) {
    return { ok: false, error: CART_SUBMISSION_ERRORS.emptyCart };
  }
  if (lines.length > MAX_CART_SUBMISSION_LINES) {
    return { ok: false, error: CART_SUBMISSION_ERRORS.tooManyLines };
  }

  const parsedLines: CartSubmissionRpcLine[] = [];
  for (const raw of lines) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: CART_SUBMISSION_ERRORS.invalidRequest };
    }

    const line = raw as Record<string, unknown>;
    const equipmentId =
      typeof line.equipmentId === "string" ? line.equipmentId.trim() : "";
    if (!isUuid(equipmentId)) {
      return { ok: false, error: CART_LINE_ERRORS.lineMissing };
    }

    if (!isValidCartLineQuantity(line.quantity)) {
      return { ok: false, error: CART_LINE_ERRORS.quantityInvalid };
    }

    const startDate = typeof line.startDate === "string" ? line.startDate : "";
    const endDate = typeof line.endDate === "string" ? line.endDate : "";
    const range = parseAvailabilityDates(startDate, endDate, minDate);
    if (!range.ok) {
      return { ok: false, error: range.error };
    }

    parsedLines.push({
      equipment_id: equipmentId,
      start_date: startDate,
      end_date: endDate,
      quantity: line.quantity,
    });
  }

  return {
    ok: true,
    idempotencyKey: record.idempotencyKey,
    lines: parsedLines,
  };
}

export function buildCartSubmissionRequest(
  lines: ReadonlyArray<CartLine>,
  idempotencyKey: string,
): CartSubmissionRequest {
  return {
    idempotencyKey,
    lines: lines.map(({ equipmentId, startDate, endDate, quantity }) => ({
      equipmentId,
      startDate,
      endDate,
      quantity,
    })),
  };
}
