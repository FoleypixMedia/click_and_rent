/**
 * Cart availability check: shared types, server input parsing, overlap-aware
 * query planning, and UI copy.
 *
 * A cart selection is only a set of equipment/dates/quantity lines until the
 * booking flow persists it. This module keeps the pure logic behind the
 * server action (which calls `equipment_availability` and never trusts browser
 * state) separate from the UI that renders its results.
 */
import {
  AVAILABILITY_CHECK_ERRORS,
  manilaCalendarDate,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";
import {
  CART_LINE_ERRORS,
  MAX_CART_LINE_QUANTITY,
  type CartLine,
} from "@/lib/cart/cart";

export const MAX_CART_AVAILABILITY_LINES = 50;

export const CART_AVAILABILITY_ERRORS = {
  signIn: "Sign in to check availability for your cart.",
  unavailable: AVAILABILITY_CHECK_ERRORS.unavailable,
  invalidRequest: "Could not check availability. Please try again.",
  tooManyLines: "Your cart has too many items to check availability at once.",
} as const;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      startDate: string;
      endDate: string;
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

export type CartAvailabilityLineWindow = {
  index: number;
  equipmentId: string;
  from: string;
  to: string;
  quantity: number;
};

export type CartAvailabilityQuery = {
  key: string;
  equipmentId: string;
  from: string;
  to: string;
};

export type CartAvailabilityPlan = {
  queries: CartAvailabilityQuery[];
  lineQueries: Array<{ lineIndex: number; queryKey: string }>;
  segmentChecks: Array<{
    queryKey: string;
    lineIndexes: number[];
    demand: number;
  }>;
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

    if (!UUID_PATTERN.test(equipmentId)) {
      parsedLines.push({
        ok: false,
        index,
        error: CART_LINE_ERRORS.lineMissing,
      });
      continue;
    }

    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_CART_LINE_QUANTITY
    ) {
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
      startDate,
      endDate,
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

function windowKey(equipmentId: string, from: string, to: string): string {
  return `${equipmentId}|${from}|${to}`;
}

/**
 * Plans the aggregate availability RPC queries for a selection.
 *
 * Besides one query per line window, overlapping lines for the same equipment
 * get a query for each elementary date segment they share. That segment's
 * combined demand is checked against current inventory, so two overlapping
 * lines cannot each pass while together exceeding stock.
 */
export function planCartAvailability(
  lines: ReadonlyArray<CartAvailabilityLineWindow>,
): CartAvailabilityPlan {
  const queries: CartAvailabilityQuery[] = [];
  const queryKeys = new Set<string>();

  function ensureQuery(equipmentId: string, from: string, to: string): string {
    const key = windowKey(equipmentId, from, to);
    if (!queryKeys.has(key)) {
      queryKeys.add(key);
      queries.push({ key, equipmentId, from, to });
    }
    return key;
  }

  const lineQueries: CartAvailabilityPlan["lineQueries"] = [];
  const segmentChecks: CartAvailabilityPlan["segmentChecks"] = [];
  const groups = new Map<string, CartAvailabilityLineWindow[]>();

  for (const line of lines) {
    const group = groups.get(line.equipmentId);
    if (group) {
      group.push(line);
    } else {
      groups.set(line.equipmentId, [line]);
    }
  }

  for (const [equipmentId, group] of groups) {
    for (const line of group) {
      const queryKey = ensureQuery(equipmentId, line.from, line.to);
      lineQueries.push({ lineIndex: line.index, queryKey });
    }

    const spans = group.map((line) => ({
      line,
      fromMs: Date.parse(line.from),
      toMs: Date.parse(line.to),
    }));
    const boundaries = Array.from(
      new Set(spans.flatMap((span) => [span.fromMs, span.toMs])),
    ).sort((a, b) => a - b);

    for (let index = 0; index < boundaries.length - 1; index += 1) {
      const start = boundaries[index];
      const end = boundaries[index + 1];
      if (start === undefined || end === undefined || end <= start) continue;

      const covering = spans.filter(
        (span) => span.fromMs <= start && end <= span.toMs,
      );
      // A single covering line is already checked over its whole window,
      // which is at least as constrained as any sub-segment of it.
      if (covering.length <= 1) continue;

      const from = new Date(start).toISOString();
      const to = new Date(end).toISOString();
      const queryKey = ensureQuery(equipmentId, from, to);
      segmentChecks.push({
        queryKey,
        lineIndexes: covering.map((span) => span.line.index),
        demand: covering.reduce((sum, span) => sum + span.line.quantity, 0),
      });
    }
  }

  return { queries, lineQueries, segmentChecks };
}

export function overlapQuantityUnavailableError(available: number): string {
  if (available <= 0) {
    return "This equipment is unavailable for the selected dates.";
  }
  return available === 1
    ? "Only 1 unit is available across the overlapping dates in your cart."
    : `Only ${available} units are available across the overlapping dates in your cart.`;
}

export function describeCartAvailability(
  state: CartAvailabilityUiState,
): CartAvailabilitySummary {
  switch (state.status) {
    case "idle":
      return {
        tone: "neutral",
        title: "Availability",
        message: "Choose items in your cart to check availability.",
        showSignInLink: false,
        showRetry: false,
      };
    case "checking":
      return {
        tone: "checking",
        title: "Checking availability",
        message: "Validating your dates and quantities with current inventory.",
        showSignInLink: false,
        showRetry: false,
      };
    case "valid":
      return {
        tone: "positive",
        title: "Selection can be booked",
        message:
          "All items are available for your selected dates and quantities.",
        showSignInLink: false,
        showRetry: false,
      };
    case "invalid": {
      const failed = state.lines.filter((line) => !line.ok).length;
      return {
        tone: "negative",
        title: "Selection cannot be booked",
        message: `${failed} ${failed === 1 ? "item" : "items"} cannot be booked for the selected dates. Review the item details and adjust your cart.`,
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
