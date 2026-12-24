import { describe, expect, it } from "vitest";
import {
  CART_AVAILABILITY_ERRORS,
  MAX_CART_AVAILABILITY_LINES,
  buildCartAvailabilityRequest,
  cartLineAvailabilityError,
  describeCartAvailability,
  overlapQuantityUnavailableError,
  parseCartAvailabilityInput,
  planCartAvailability,
  type CartAvailabilityUiState,
} from "@/lib/cart/availability";
import {
  CART_LINE_ERRORS,
  MAX_CART_LINE_QUANTITY,
  type CartLine,
} from "@/lib/cart/cart";

const MIN_DATE = "2030-01-01";
const EQUIPMENT_A = "1e000000-0000-4000-8000-000000000001";
const EQUIPMENT_B = "1e000000-0000-4000-8000-000000000002";

function cartLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    equipmentId: EQUIPMENT_A,
    name: "Sony FX3",
    pricePerDay: 2500,
    image: "https://example.com/fx3.jpg",
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 1,
    maxQuantity: 3,
    ...overrides,
  };
}

function rawLine(overrides: Record<string, unknown> = {}) {
  return {
    equipmentId: EQUIPMENT_A,
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 1,
    ...overrides,
  };
}

describe("parseCartAvailabilityInput", () => {
  it("normalizes valid lines into Manila half-open windows", () => {
    const parsed = parseCartAvailabilityInput(
      { lines: [rawLine()] },
      MIN_DATE,
    );

    expect(parsed).toEqual({
      ok: true,
      lines: [
        {
          ok: true,
          index: 0,
          equipmentId: EQUIPMENT_A,
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          from: "2030-01-09T16:00:00.000Z",
          to: "2030-01-12T16:00:00.000Z",
          quantity: 1,
        },
      ],
    });
  });

  it("rejects malformed top-level payloads", () => {
    expect(parseCartAvailabilityInput(null, MIN_DATE)).toEqual({
      ok: false,
      error: CART_AVAILABILITY_ERRORS.invalidRequest,
    });
    expect(parseCartAvailabilityInput({}, MIN_DATE)).toEqual({
      ok: false,
      error: CART_AVAILABILITY_ERRORS.invalidRequest,
    });
    expect(parseCartAvailabilityInput({ lines: "nope" }, MIN_DATE)).toEqual({
      ok: false,
      error: CART_AVAILABILITY_ERRORS.invalidRequest,
    });
    expect(parseCartAvailabilityInput({ lines: [null] }, MIN_DATE)).toEqual({
      ok: false,
      error: CART_AVAILABILITY_ERRORS.invalidRequest,
    });
  });

  it("limits how many lines one check may send", () => {
    const lines = Array.from(
      { length: MAX_CART_AVAILABILITY_LINES + 1 },
      () => rawLine(),
    );

    expect(parseCartAvailabilityInput({ lines }, MIN_DATE)).toEqual({
      ok: false,
      error: CART_AVAILABILITY_ERRORS.tooManyLines,
    });
  });

  it("reports per-line equipment, quantity, and date errors", () => {
    const parsed = parseCartAvailabilityInput(
      {
        lines: [
          rawLine({ equipmentId: "not-a-uuid" }),
          rawLine({ quantity: 0 }),
          rawLine({ quantity: MAX_CART_LINE_QUANTITY + 1 }),
          rawLine({ quantity: 1.5 }),
          rawLine({ startDate: "2030-01-12", endDate: "2030-01-10" }),
          rawLine({ startDate: "2029-12-31", endDate: "2030-01-02" }),
          rawLine({ startDate: "2030-02-30", endDate: "2030-03-02" }),
          rawLine({ startDate: "", endDate: "2030-01-12" }),
          rawLine({ startDate: 42 }),
        ],
      },
      MIN_DATE,
    );

    expect(parsed).toEqual({
      ok: true,
      lines: [
        { ok: false, index: 0, error: CART_LINE_ERRORS.lineMissing },
        { ok: false, index: 1, error: CART_LINE_ERRORS.quantityInvalid },
        { ok: false, index: 2, error: CART_LINE_ERRORS.quantityInvalid },
        { ok: false, index: 3, error: CART_LINE_ERRORS.quantityInvalid },
        {
          ok: false,
          index: 4,
          error: "End date must be on or after the start date.",
        },
        {
          ok: false,
          index: 5,
          error: "Start date cannot be in the past.",
        },
        {
          ok: false,
          index: 6,
          error: "Choose a valid start date.",
        },
        {
          ok: false,
          index: 7,
          error: "Choose a start date.",
        },
        {
          ok: false,
          index: 8,
          error: "Choose a start date.",
        },
      ],
    });
  });

  it("accepts an empty selection", () => {
    expect(parseCartAvailabilityInput({ lines: [] }, MIN_DATE)).toEqual({
      ok: true,
      lines: [],
    });
  });
});

describe("buildCartAvailabilityRequest", () => {
  it("sends only the fields server validation needs", () => {
    expect(buildCartAvailabilityRequest([cartLine({ quantity: 2 })])).toEqual({
      lines: [
        {
          equipmentId: EQUIPMENT_A,
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          quantity: 2,
        },
      ],
    });
  });
});

describe("planCartAvailability", () => {
  const windowA = {
    index: 0,
    equipmentId: EQUIPMENT_A,
    from: "2030-01-09T16:00:00.000Z",
    to: "2030-01-12T16:00:00.000Z",
    quantity: 1,
  };
  const windowA2 = {
    index: 1,
    equipmentId: EQUIPMENT_A,
    from: "2030-01-10T16:00:00.000Z",
    to: "2030-01-13T16:00:00.000Z",
    quantity: 2,
  };
  const windowB = {
    index: 2,
    equipmentId: EQUIPMENT_B,
    from: "2030-01-09T16:00:00.000Z",
    to: "2030-01-12T16:00:00.000Z",
    quantity: 1,
  };

  it("checks each line window and adds overlapping-date checks for the same equipment", () => {
    const plan = planCartAvailability([windowA, windowA2, windowB]);

    expect(plan.queries).toEqual([
      {
        key: `${EQUIPMENT_A}|${windowA.from}|${windowA.to}`,
        equipmentId: EQUIPMENT_A,
        from: windowA.from,
        to: windowA.to,
      },
      {
        key: `${EQUIPMENT_A}|${windowA2.from}|${windowA2.to}`,
        equipmentId: EQUIPMENT_A,
        from: windowA2.from,
        to: windowA2.to,
      },
      {
        key: `${EQUIPMENT_A}|${windowA2.from}|${windowA.to}`,
        equipmentId: EQUIPMENT_A,
        from: windowA2.from,
        to: windowA.to,
      },
      {
        key: `${EQUIPMENT_B}|${windowB.from}|${windowB.to}`,
        equipmentId: EQUIPMENT_B,
        from: windowB.from,
        to: windowB.to,
      },
    ]);

    expect(plan.lineQueries).toEqual([
      {
        lineIndex: 0,
        queryKey: `${EQUIPMENT_A}|${windowA.from}|${windowA.to}`,
      },
      {
        lineIndex: 1,
        queryKey: `${EQUIPMENT_A}|${windowA2.from}|${windowA2.to}`,
      },
      {
        lineIndex: 2,
        queryKey: `${EQUIPMENT_B}|${windowB.from}|${windowB.to}`,
      },
    ]);

    expect(plan.segmentChecks).toEqual([
      {
        queryKey: `${EQUIPMENT_A}|${windowA2.from}|${windowA.to}`,
        lineIndexes: [0, 1],
        demand: 3,
      },
    ]);
  });

  it("deduplicates identical windows and sums their overlap demand", () => {
    const duplicate = { ...windowA, index: 1, quantity: 2 };
    const plan = planCartAvailability([windowA, duplicate]);

    expect(plan.queries).toHaveLength(1);
    expect(plan.lineQueries).toEqual([
      {
        lineIndex: 0,
        queryKey: `${EQUIPMENT_A}|${windowA.from}|${windowA.to}`,
      },
      {
        lineIndex: 1,
        queryKey: `${EQUIPMENT_A}|${windowA.from}|${windowA.to}`,
      },
    ]);
    expect(plan.segmentChecks).toEqual([
      {
        queryKey: `${EQUIPMENT_A}|${windowA.from}|${windowA.to}`,
        lineIndexes: [0, 1],
        demand: 3,
      },
    ]);
  });

  it("does not add overlap checks for adjacent or separate date ranges", () => {
    const adjacent = {
      index: 1,
      equipmentId: EQUIPMENT_A,
      from: windowA.to,
      to: "2030-01-15T16:00:00.000Z",
      quantity: 1,
    };
    const plan = planCartAvailability([windowA, adjacent]);

    expect(plan.queries).toHaveLength(2);
    expect(plan.segmentChecks).toEqual([]);
  });

  it("handles chained overlaps without merging unrelated gaps", () => {
    const middle = {
      index: 1,
      equipmentId: EQUIPMENT_A,
      from: "2030-01-10T16:00:00.000Z",
      to: "2030-01-14T16:00:00.000Z",
      quantity: 1,
    };
    const end = {
      index: 2,
      equipmentId: EQUIPMENT_A,
      from: "2030-01-13T16:00:00.000Z",
      to: "2030-01-16T16:00:00.000Z",
      quantity: 1,
    };
    const plan = planCartAvailability([windowA, middle, end]);

    expect(plan.queries).toHaveLength(5);
    expect(plan.segmentChecks).toEqual([
      {
        queryKey: `${EQUIPMENT_A}|${middle.from}|${windowA.to}`,
        lineIndexes: [0, 1],
        demand: 2,
      },
      {
        queryKey: `${EQUIPMENT_A}|${end.from}|${middle.to}`,
        lineIndexes: [1, 2],
        demand: 2,
      },
    ]);
  });

  it("returns an empty plan for no lines", () => {
    expect(planCartAvailability([])).toEqual({
      queries: [],
      lineQueries: [],
      segmentChecks: [],
    });
  });
});

describe("overlapQuantityUnavailableError", () => {
  it("describes overlapping-date shortages", () => {
    expect(overlapQuantityUnavailableError(0)).toBe(
      "This equipment is unavailable for the selected dates.",
    );
    expect(overlapQuantityUnavailableError(1)).toBe(
      "Only 1 unit is available across the overlapping dates in your cart.",
    );
    expect(overlapQuantityUnavailableError(3)).toBe(
      "Only 3 units are available across the overlapping dates in your cart.",
    );
  });
});

describe("describeCartAvailability", () => {
  it("describes checking, valid, and invalid states", () => {
    expect(describeCartAvailability({ status: "checking" })).toEqual({
      tone: "checking",
      title: "Checking availability",
      message: "Validating your dates and quantities with current inventory.",
      showSignInLink: false,
      showRetry: false,
    });

    expect(
      describeCartAvailability({
        status: "valid",
        lines: [{ ok: true, available: 2, total: 4 }],
      }),
    ).toEqual({
      tone: "positive",
      title: "Selection can be booked",
      message: "All items are available for your selected dates and quantities.",
      showSignInLink: false,
      showRetry: false,
    });

    expect(
      describeCartAvailability({
        status: "invalid",
        lines: [
          { ok: false, error: "Only 1 unit is available for the selected dates." },
          { ok: true, available: 2, total: 4 },
        ],
      }),
    ).toEqual({
      tone: "negative",
      title: "Selection cannot be booked",
      message:
        "1 item cannot be booked for the selected dates. Review the item details and adjust your cart.",
      showSignInLink: false,
      showRetry: false,
    });

    expect(
      describeCartAvailability({
        status: "invalid",
        lines: [
          { ok: false, error: "A" },
          { ok: false, error: "B" },
        ],
      }),
    ).toMatchObject({
      tone: "negative",
      title: "Selection cannot be booked",
      message:
        "2 items cannot be booked for the selected dates. Review the item details and adjust your cart.",
    });
  });

  it("describes sign-in and service failure states", () => {
    expect(
      describeCartAvailability({
        status: "signIn",
        error: CART_AVAILABILITY_ERRORS.signIn,
      }),
    ).toEqual({
      tone: "neutral",
      title: "Sign in to check availability",
      message: CART_AVAILABILITY_ERRORS.signIn,
      showSignInLink: true,
      showRetry: false,
    });

    expect(
      describeCartAvailability({
        status: "unavailable",
        error: CART_AVAILABILITY_ERRORS.unavailable,
      }),
    ).toEqual({
      tone: "negative",
      title: "Availability check failed",
      message: CART_AVAILABILITY_ERRORS.unavailable,
      showSignInLink: false,
      showRetry: true,
    });
  });

  it("exposes per-line errors only for invalid results", () => {
    const invalid: CartAvailabilityUiState = {
      status: "invalid",
      lines: [
        { ok: false, error: "Only 1 unit is available for the selected dates." },
        { ok: true, available: 2, total: 4 },
      ],
    };
    expect(cartLineAvailabilityError(invalid, 0)).toBe(
      "Only 1 unit is available for the selected dates.",
    );
    expect(cartLineAvailabilityError(invalid, 1)).toBeNull();
    expect(cartLineAvailabilityError(invalid, 2)).toBeNull();

    const checking: CartAvailabilityUiState = { status: "checking" };
    expect(cartLineAvailabilityError(checking, 0)).toBeNull();
    expect(cartLineAvailabilityError({ status: "idle" }, 0)).toBeNull();
  });
});
