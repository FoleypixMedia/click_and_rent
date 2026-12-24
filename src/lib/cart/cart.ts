/**
 * Pure booking-cart model: cart lines, validation, and price maths.
 *
 * Dates are inclusive civil calendar days in Asia/Manila (same convention as
 * the equipment detail availability picker). The cart only stores what the
 * customer selected and recorded availability caps; the whole selection is
 * validated on the server before booking submission arrives in the later
 * booking stories.
 */
import {
  AVAILABILITY_DATE_ERRORS,
  countInclusiveDays,
  manilaCalendarDate,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";

export const CART_STORAGE_KEY = "click_and_rent.cart.v1";
export const MAX_CART_LINE_QUANTITY = 99;

export const CART_LINE_ERRORS = {
  equipmentMissing: "Equipment details are missing.",
  priceInvalid: "Rental price is invalid.",
  quantityInvalid: `Quantity must be a whole number between 1 and ${MAX_CART_LINE_QUANTITY}.`,
  lineMissing: "That cart item is no longer available.",
} as const;

export function quantityUnavailableError(available: number): string {
  if (available <= 0) {
    return "This equipment is unavailable for the selected dates.";
  }
  return available === 1
    ? "Only 1 unit is available for the selected dates."
    : `Only ${available} units are available for the selected dates.`;
}

export type CartLine = {
  equipmentId: string;
  name: string;
  pricePerDay: number;
  image: string | null;
  /** Inclusive first rental day, YYYY-MM-DD. */
  startDate: string;
  /** Inclusive last rental day, YYYY-MM-DD. */
  endDate: string;
  quantity: number;
  /** Availability cap recorded when the line was added. */
  maxQuantity: number;
};

export type CartLineErrors = Partial<
  Record<"equipment" | "price" | "startDate" | "endDate" | "quantity", string>
>;

export type CartLineValidation =
  | { ok: true }
  | { ok: false; errors: CartLineErrors };

export type CartMutationResult =
  | { ok: true; lines: CartLine[] }
  | { ok: false; error: string; errors?: CartLineErrors };

export type CartLineOptions = {
  /** Earliest bookable day; defaults to today in Asia/Manila. */
  minDate?: string;
  /** Available unit count for the selected dates, when known. */
  maxQuantity?: number;
};

export function cartLineKey(line: Pick<CartLine, "equipmentId" | "startDate" | "endDate">): string {
  return `${line.equipmentId}::${line.startDate}::${line.endDate}`;
}

function resolveMaxQuantity(
  requested: unknown,
): number | null {
  if (
    typeof requested !== "number" ||
    !Number.isInteger(requested) ||
    requested < 0
  ) {
    return null;
  }
  return Math.min(requested, MAX_CART_LINE_QUANTITY);
}

/** True when a value is a valid whole-number cart quantity (1..99). */
export function isValidCartLineQuantity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_CART_LINE_QUANTITY
  );
}

function validateQuantity(
  quantity: unknown,
  maxQuantity?: number,
): string | null {
  if (!isValidCartLineQuantity(quantity)) {
    return CART_LINE_ERRORS.quantityInvalid;
  }
  if (maxQuantity !== undefined && quantity > maxQuantity) {
    return quantityUnavailableError(maxQuantity);
  }
  return null;
}

function dateErrorField(error: string): "startDate" | "endDate" {
  return error === AVAILABILITY_DATE_ERRORS.endRequired ||
    error === AVAILABILITY_DATE_ERRORS.endInvalid ||
    error === AVAILABILITY_DATE_ERRORS.endBeforeStart
    ? "endDate"
    : "startDate";
}

/** Validates one cart line before it is added or priced. */
export function validateCartLine(
  line: CartLine,
  options: CartLineOptions = {},
): CartLineValidation {
  const errors: CartLineErrors = {};

  if (
    typeof line.equipmentId !== "string" ||
    !line.equipmentId.trim() ||
    typeof line.name !== "string" ||
    !line.name.trim()
  ) {
    errors.equipment = CART_LINE_ERRORS.equipmentMissing;
  }

  if (
    typeof line.pricePerDay !== "number" ||
    !Number.isFinite(line.pricePerDay) ||
    line.pricePerDay < 0
  ) {
    errors.price = CART_LINE_ERRORS.priceInvalid;
  }

  const maxQuantity = resolveMaxQuantity(
    options.maxQuantity ?? line.maxQuantity,
  );
  if (maxQuantity === null) {
    errors.quantity = CART_LINE_ERRORS.quantityInvalid;
  } else {
    const quantityError = validateQuantity(line.quantity, maxQuantity);
    if (quantityError) errors.quantity = quantityError;
  }

  const range = parseAvailabilityDates(
    line.startDate,
    line.endDate,
    options.minDate ?? manilaCalendarDate(),
  );
  if (!range.ok) {
    errors[dateErrorField(range.error)] = range.error;
  }

  return Object.keys(errors).length === 0
    ? { ok: true }
    : { ok: false, errors };
}

function firstError(errors: CartLineErrors): string {
  return (
    errors.quantity ??
    errors.startDate ??
    errors.endDate ??
    errors.equipment ??
    errors.price ??
    "That cart item is invalid."
  );
}

/** Inclusive rental day count for a line, or null for an invalid range. */
export function rentalDays(line: Pick<CartLine, "startDate" | "endDate">): number | null {
  return countInclusiveDays(line.startDate, line.endDate);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Price for one line: daily rate × inclusive days × quantity. */
export function lineTotal(line: CartLine): number {
  const days = rentalDays(line);
  if (days === null || !Number.isFinite(line.pricePerDay) || line.pricePerDay < 0) {
    return 0;
  }
  if (!Number.isInteger(line.quantity) || line.quantity < 1) return 0;
  return roundMoney(line.pricePerDay * days * line.quantity);
}

/** Sum of all cart line totals. */
export function cartTotal(lines: ReadonlyArray<CartLine>): number {
  return roundMoney(lines.reduce((sum, line) => sum + lineTotal(line), 0));
}

export type CartSummary = {
  lineCount: number;
  unitCount: number;
  subtotal: number;
};

export function summarizeCart(lines: ReadonlyArray<CartLine>): CartSummary {
  return {
    lineCount: lines.length,
    unitCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: cartTotal(lines),
  };
}

/**
 * Adds a line to the cart. Lines for the same equipment and same dates merge
 * into one quantity, capped by `maxQuantity` when availability is known.
 */
export function addCartLine(
  lines: ReadonlyArray<CartLine>,
  incoming: CartLine,
  options: CartLineOptions = {},
): CartMutationResult {
  const incomingValidation = validateCartLine(incoming, options);
  if (!incomingValidation.ok) {
    return {
      ok: false,
      error: firstError(incomingValidation.errors),
      errors: incomingValidation.errors,
    };
  }

  const maxQuantity =
    resolveMaxQuantity(options.maxQuantity ?? incoming.maxQuantity) ?? 0;
  const stored = { ...incoming, maxQuantity };
  const key = cartLineKey(stored);
  const existing = lines.find((line) => cartLineKey(line) === key);

  if (existing) {
    const merged = { ...stored, quantity: existing.quantity + stored.quantity };
    const mergedValidation = validateCartLine(merged, { ...options, maxQuantity });
    if (!mergedValidation.ok) {
      return {
        ok: false,
        error: firstError(mergedValidation.errors),
        errors: mergedValidation.errors,
      };
    }
    return {
      ok: true,
      lines: lines.map((line) => (cartLineKey(line) === key ? merged : line)),
    };
  }

  return {
    ok: true,
    lines: [...lines.map((line) => ({ ...line })), stored],
  };
}

export function setCartLineQuantity(
  lines: ReadonlyArray<CartLine>,
  key: string,
  quantity: number,
): CartMutationResult {
  const line = lines.find((item) => cartLineKey(item) === key);
  if (!line) {
    return { ok: false, error: CART_LINE_ERRORS.lineMissing };
  }

  const maxQuantity = resolveMaxQuantity(line.maxQuantity) ?? 0;
  const error = validateQuantity(quantity, maxQuantity);
  if (error) return { ok: false, error };

  return {
    ok: true,
    lines: lines.map((item) =>
      cartLineKey(item) === key ? { ...item, quantity } : item,
    ),
  };
}

export function removeCartLine(
  lines: ReadonlyArray<CartLine>,
  key: string,
): CartLine[] {
  return lines.filter((line) => cartLineKey(line) !== key);
}

/**
 * Reads persisted cart JSON, dropping malformed, stale, or duplicate lines.
 * Dates are revalidated against `minDate` so expired selections are dropped.
 */
export function parseStoredCart(
  raw: string | null,
  minDate: string = manilaCalendarDate(),
): CartLine[] {
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seenKeys = new Set<string>();
  const lines: CartLine[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const candidate: CartLine = {
      equipmentId:
        typeof record.equipmentId === "string" ? record.equipmentId.trim() : "",
      name: typeof record.name === "string" ? record.name.trim() : "",
      pricePerDay:
        typeof record.pricePerDay === "number"
          ? record.pricePerDay
          : Number.NaN,
      image:
        typeof record.image === "string" && record.image.trim()
          ? record.image
          : null,
      startDate:
        typeof record.startDate === "string" ? record.startDate : "",
      endDate: typeof record.endDate === "string" ? record.endDate : "",
      quantity:
        typeof record.quantity === "number" ? record.quantity : Number.NaN,
      maxQuantity:
        typeof record.maxQuantity === "number"
          ? record.maxQuantity
          : Number.NaN,
    };

    if (!validateCartLine(candidate, { minDate }).ok) continue;

    const key = cartLineKey(candidate);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    lines.push(candidate);
  }

  return lines;
}

export function serializeCart(lines: ReadonlyArray<CartLine>): string {
  return JSON.stringify(lines);
}
