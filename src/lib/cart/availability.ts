/**
 * Cart availability check: shared types, server input parsing, RPC response
 * validation, and UI copy.
 *
 * A cart selection is only a set of equipment/dates/quantity lines until the
 * booking flow persists it. The server action validates the full selection
 * with `equipment_selection_availability` and never trusts browser state; this
 * module keeps the pure contracts separate from that I/O.
 */
import {
  AVAILABILITY_CHECK_ERRORS,
  manilaCalendarDate,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";
import {
  CART_LINE_ERRORS,
  isValidCartLineQuantity,
  type CartLine,
} from "@/lib/cart/cart";
import { isUuid } from "@/lib/validation";

export const MAX_CART_AVAILABILITY_LINES = 50;

export const CART_AVAILABILITY_ERRORS = {
  signIn: "Sign in to check availability for your cart.",
  unavailable: AVAILABILITY_CHECK_ERRORS.unavailable,
  invalidRequest: "Could not check availability. Please try again.",
  tooManyLines: "Your cart has too many lines to check availability at once.",
  jointSelectionUnavailable:
    "This equipment cannot be booked for all selected dates and quantities together. Adjust your dates or quantities.",
} as const;

export type CartAvailabilityLineInput = {
  equipmentId: string;
  startDate: string;
  endDate: string;
  quantity: number;
};

export type CartAvailabilityRequest = {
  lines: CartAvailabilityLineInput[];
};

export type CartLineAvailabilityResult =
  | { ok: true; available: number; total: number }
  | { ok: false; error: string };

export type CartAvailabilityResult =
  | { status: "valid"; lines: CartLineAvailabilityResult[] }
  | { status: "invalid"; lines: CartLineAvailabilityResult[] }
  | { status: "signIn"; error: string }
  | { status: "unavailable"; error: string };

export type ParsedCartAvailabilityLine =
  | {
      ok: true;
      index: number;
      equipmentId: string;
      /** Inclusive start of the selected dates, as a Manila midnight timestamp. */
      from: string;
      /** Exclusive end (the Manila midnight after the selected end date). */
      to: string;
      quantity: number;
    }
  | { ok: false; index: number; error: string };

export type ParsedCartAvailabilityInput =
  | { ok: true; lines: ParsedCartAvailabilityLine[] }
  | { ok: false; error: string };

export type EquipmentSelectionAvailability = {
  total: number;
  feasible: boolean;
  lines: Array<{ index: number; available: number }>;
};

export type CartAvailabilityUiState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "valid"; lines: CartLineAvailabilityResult[] }
  | { status: "invalid"; lines: CartLineAvailabilityResult[] }
  | { status: "signIn"; error: string }
  | { status: "unavailable"; error: string };

export type CartAvailabilityTone =
  | "neutral"
  | "checking"
  | "positive"
  | "negative";

export type CartAvailabilitySummary = {
  tone: CartAvailabilityTone;
  title: string;
  message: string;
  showSignInLink: boolean;
  showRetry: boolean;
};

/**
 * Validates untrusted cart-check input and converts valid lines into the
 * Asia/Manila half-open ranges the availability RPC expects. Lines that fail
 * validation stay in place (indexed) so the UI can show per-line feedback.
 */
export function parseCartAvailabilityInput(
  input: unknown,
  minDate: string = manilaCalendarDate(),
): ParsedCartAvailabilityInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: CART_AVAILABILITY_ERRORS.invalidRequest };
  }

  const lines = (input as { lines?: unknown }).lines;
  if (!Array.isArray(lines)) {
    return { ok: false, error: CART_AVAILABILITY_ERRORS.invalidRequest };
  }
  if (lines.length > MAX_CART_AVAILABILITY_LINES) {
    return { ok: false, error: CART_AVAILABILITY_ERRORS.tooManyLines };
  }

  const parsedLines: ParsedCartAvailabilityLine[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: CART_AVAILABILITY_ERRORS.invalidRequest };
    }

    const record = raw as Record<string, unknown>;
    const equipmentId =
      typeof record.equipmentId === "string" ? record.equipmentId.trim() : "";
    const quantity = record.quantity;
    const startDate = typeof record.startDate === "string" ? record.startDate : "";
    const endDate = typeof record.endDate === "string" ? record.endDate : "";

    if (!isUuid(equipmentId)) {
      parsedLines.push({
        ok: false,
        index,
        error: CART_LINE_ERRORS.lineMissing,
      });
      continue;
    }

    if (!isValidCartLineQuantity(quantity)) {
      parsedLines.push({
        ok: false,
        index,
        error: CART_LINE_ERRORS.quantityInvalid,
      });
      continue;
    }

    const range = parseAvailabilityDates(startDate, endDate, minDate);
    if (!range.ok) {
      parsedLines.push({ ok: false, index, error: range.error });
      continue;
    }

    parsedLines.push({
      ok: true,
      index,
      equipmentId,
      from: range.from,
      to: range.to,
      quantity,
    });
  }

  return { ok: true, lines: parsedLines };
}

/**
 * Shapes cart lines into the minimal client-to-server payload; display-only
 * fields such as names and prices are never sent to the availability action.
 */
export function buildCartAvailabilityRequest(
  lines: ReadonlyArray<CartLine>,
): CartAvailabilityRequest {
  return {
    lines: lines.map(({ equipmentId, startDate, endDate, quantity }) => ({
      equipmentId,
      startDate,
      endDate,
      quantity,
    })),
  };
}

/**
 * Validates the aggregate payload returned by
 * `equipment_selection_availability` before trusting it in per-line output.
 */
export function parseEquipmentSelectionAvailability(
  data: unknown,
  expectedLineIndexes: ReadonlyArray<number>,
): EquipmentSelectionAvailability | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;

  const record = data as {
    total?: unknown;
    feasible?: unknown;
    lines?: unknown;
  };
  if (
    typeof record.total !== "number" ||
    !Number.isInteger(record.total) ||
    record.total < 0 ||
    typeof record.feasible !== "boolean" ||
    !Array.isArray(record.lines)
  ) {
    return null;
  }

  const expected = new Set(expectedLineIndexes);
  if (
    expected.size !== expectedLineIndexes.length ||
    record.lines.length !== expected.size
  ) {
    return null;
  }

  const lines: EquipmentSelectionAvailability["lines"] = [];
  const seen = new Set<number>();

  for (const entry of record.lines) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return null;
    }

    const line = entry as { index?: unknown; available?: unknown };
    if (
      typeof line.index !== "number" ||
      !Number.isInteger(line.index) ||
      !expected.has(line.index) ||
      seen.has(line.index) ||
      typeof line.available !== "number" ||
      !Number.isInteger(line.available) ||
      line.available < 0 ||
      line.available > record.total
    ) {
      return null;
    }

    seen.add(line.index);
    lines.push({ index: line.index, available: line.available });
  }

  return seen.size === expected.size
    ? { total: record.total, feasible: record.feasible, lines }
    : null;
}

export function describeCartAvailability(
  state: CartAvailabilityUiState,
): CartAvailabilitySummary {
  switch (state.status) {
    case "idle":
      return {
        tone: "neutral",
        title: "Availability",
        message: "Choose equipment in your cart to check availability.",
        showSignInLink: false,
        showRetry: false,
      };
    case "checking":
      return {
        tone: "checking",
        title: "Checking availability",
        message: "Validating your dates and quantities against current availability.",
        showSignInLink: false,
        showRetry: false,
      };
    case "valid":
      return {
        tone: "positive",
        title: "Selection can be booked",
        message:
          "All selected equipment is available for your dates and quantities.",
        showSignInLink: false,
        showRetry: false,
      };
    case "invalid": {
      const failed = state.lines.filter((line) => !line.ok).length;
      return {
        tone: "negative",
        title: "Selection cannot be booked",
        message: `${failed} cart ${failed === 1 ? "line" : "lines"} cannot be booked for the selected dates. Review the equipment and adjust your cart.`,
        showSignInLink: false,
        showRetry: false,
      };
    }
    case "signIn":
      return {
        tone: "neutral",
        title: "Sign in to check availability",
        message: state.error,
        showSignInLink: true,
        showRetry: false,
      };
    case "unavailable":
      return {
        tone: "negative",
        title: "Availability check failed",
        message: state.error,
        showSignInLink: false,
        showRetry: true,
      };
  }
}

export function cartLineAvailabilityError(
  state: CartAvailabilityUiState,
  lineIndex: number,
): string | null {
  if (state.status !== "invalid") return null;
  const line = state.lines[lineIndex];
  return line && !line.ok ? line.error : null;
}
