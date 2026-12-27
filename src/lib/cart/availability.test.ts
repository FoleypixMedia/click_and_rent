import { describe, expect, it } from "vitest";
import {
  CART_AVAILABILITY_ERRORS,
  MAX_CART_AVAILABILITY_LINES,
  buildCartAvailabilityRequest,
  cartLineAvailabilityError,
  describeCartAvailability,
  parseCartAvailabilityInput,
  parseEquipmentSelectionAvailability,
  type CartAvailabilityUiState,
} from "@/lib/cart/availability";
import {
  CART_LINE_ERRORS,
  MAX_CART_LINE_QUANTITY,
  type CartLine,
} from "@/lib/cart/cart";

const MIN_DATE = "2030-01-01";
const EQUIPMENT_A = "1e000000-0000-4000-8000-000000000001";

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

describe("parseEquipmentSelectionAvailability", () => {
  it("accepts aggregate per-line results for the requested indexes", () => {
    expect(
      parseEquipmentSelectionAvailability(
        {
          total: 3,
          feasible: false,
          lines: [
            { index: 0, available: 1 },
            { index: 2, available: 2 },
          ],
        },
        [0, 2],
      ),
    ).toEqual({
      total: 3,
      feasible: false,
      lines: [
        { index: 0, available: 1 },
        { index: 2, available: 2 },
      ],
    });
  });

  it("rejects malformed, inconsistent, or mismatched payloads", () => {
    const valid = {
      total: 3,
      feasible: true,
      lines: [{ index: 0, available: 2 }],
    };

    expect(parseEquipmentSelectionAvailability(null, [0])).toBeNull();
    expect(parseEquipmentSelectionAvailability([], [0])).toBeNull();
    expect(
      parseEquipmentSelectionAvailability({ ...valid, total: -1 }, [0]),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability({ ...valid, total: 1.5 }, [0]),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, feasible: "yes" },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability({ ...valid, lines: null }, [0]),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability({ ...valid, lines: [] }, [0]),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, lines: [{ index: 1, available: 2 }] },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        {
          ...valid,
          lines: [
            { index: 0, available: 1 },
            { index: 0, available: 1 },
          ],
        },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, lines: [{ index: 0, available: 4 }] },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, lines: [{ index: 0, available: -1 }] },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, lines: [{ index: 0, available: 1.5 }] },
        [0],
      ),
    ).toBeNull();
    expect(
      parseEquipmentSelectionAvailability(
        { ...valid, lines: [null] },
        [0],
      ),
    ).toBeNull();
    expect(parseEquipmentSelectionAvailability(valid, [0, 1])).toBeNull();
    expect(parseEquipmentSelectionAvailability(valid, [0, 0])).toBeNull();
  });
});

describe("describeCartAvailability", () => {
  it("describes idle, checking, valid, and invalid states", () => {
    expect(describeCartAvailability({ status: "idle" })).toEqual({
      tone: "neutral",
      title: "Availability",
      message: "Choose equipment in your cart to check availability.",
      showSignInLink: false,
      showRetry: false,
    });

    expect(describeCartAvailability({ status: "checking" })).toEqual({
      tone: "checking",
      title: "Checking availability",
      message: "Validating your dates and quantities against current availability.",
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
      message: "All selected equipment is available for your dates and quantities.",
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
        "1 cart line cannot be booked for the selected dates. Review the equipment and adjust your cart.",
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
        "2 cart lines cannot be booked for the selected dates. Review the equipment and adjust your cart.",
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
