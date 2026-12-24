import { describe, expect, it } from "vitest";
import {
  CART_LINE_ERRORS,
  MAX_CART_LINE_QUANTITY,
  addCartLine,
  cartLineKey,
  cartTotal,
  lineTotal,
  parseStoredCart,
  quantityUnavailableError,
  removeCartLine,
  rentalDays,
  serializeCart,
  setCartLineQuantity,
  summarizeCart,
  validateCartLine,
  type CartLine,
} from "@/lib/cart/cart";

const MIN_DATE = "2030-01-01";

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    equipmentId: "eq-1",
    name: "Sony FX3",
    pricePerDay: 2500,
    image: "https://example.com/fx3.jpg",
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 1,
    maxQuantity: MAX_CART_LINE_QUANTITY,
    ...overrides,
  };
}

describe("rentalDays", () => {
  it("counts inclusive calendar days and rejects invalid ranges", () => {
    expect(rentalDays(line({ startDate: "2030-01-10", endDate: "2030-01-10" }))).toBe(1);
    expect(rentalDays(line({ startDate: "2030-01-10", endDate: "2030-01-12" }))).toBe(3);
    expect(rentalDays(line({ startDate: "2030-01-30", endDate: "2030-02-02" }))).toBe(4);
    expect(rentalDays(line({ startDate: "2030-01-12", endDate: "2030-01-10" }))).toBeNull();
    expect(rentalDays(line({ startDate: "2030-02-30", endDate: "2030-03-02" }))).toBeNull();
  });
});

describe("lineTotal and cartTotal", () => {
  it("multiplies daily rate by inclusive days and quantity", () => {
    // 2500/day × 3 days × 2 units
    expect(lineTotal(line({ quantity: 2 }))).toBe(15000);
    expect(lineTotal(line({ startDate: "2030-01-10", endDate: "2030-01-10", quantity: 1 }))).toBe(2500);
  });

  it("handles decimal daily rates accurately", () => {
    expect(lineTotal(line({ pricePerDay: 99.5, quantity: 3 }))).toBe(895.5);
  });

  it("returns zero for invalid prices, quantities, or dates", () => {
    expect(lineTotal(line({ pricePerDay: -1 }))).toBe(0);
    expect(lineTotal(line({ quantity: 0 }))).toBe(0);
    expect(lineTotal(line({ quantity: 1.5 }))).toBe(0);
    expect(lineTotal(line({ endDate: "2030-01-09" }))).toBe(0);
  });

  it("sums multiple lines into a cart total and summary", () => {
    const lines = [
      line({ quantity: 2 }), // 2500 × 3 × 2 = 15000
      line({
        equipmentId: "eq-2",
        name: "Tripod",
        pricePerDay: 300,
        startDate: "2030-01-11",
        endDate: "2030-01-13", // 3 days × 300 = 900
      }),
    ];

    expect(cartTotal(lines)).toBe(15900);
    expect(summarizeCart(lines)).toEqual({
      lineCount: 2,
      unitCount: 3,
      subtotal: 15900,
    });
    expect(summarizeCart([])).toEqual({ lineCount: 0, unitCount: 0, subtotal: 0 });
  });
});

describe("validateCartLine", () => {
  it("accepts a valid line", () => {
    expect(validateCartLine(line(), { minDate: MIN_DATE })).toEqual({ ok: true });
  });

  it("rejects quantities that are not whole numbers of at least 1", () => {
    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      expect(validateCartLine(line({ quantity }), { minDate: MIN_DATE })).toEqual({
        ok: false,
        errors: { quantity: CART_LINE_ERRORS.quantityInvalid },
      });
    }
    expect(
      validateCartLine(line({ quantity: 100 }), { minDate: MIN_DATE }),
    ).toEqual({
      ok: false,
      errors: { quantity: CART_LINE_ERRORS.quantityInvalid },
    });
  });

  it("caps quantity at the known availability for the dates", () => {
    expect(
      validateCartLine(line({ quantity: 3 }), {
        minDate: MIN_DATE,
        maxQuantity: 2,
      }),
    ).toEqual({
      ok: false,
      errors: {
        quantity: "Only 2 units are available for the selected dates.",
      },
    });
    expect(
      validateCartLine(line({ quantity: 1 }), {
        minDate: MIN_DATE,
        maxQuantity: 0,
      }),
    ).toEqual({
      ok: false,
      errors: {
        quantity: "This equipment is unavailable for the selected dates.",
      },
    });
  });

  it("rejects a missing or malformed availability cap", () => {
    expect(
      validateCartLine(line({ maxQuantity: -1 }), { minDate: MIN_DATE }),
    ).toEqual({
      ok: false,
      errors: { quantity: CART_LINE_ERRORS.quantityInvalid },
    });
  });

  it("rejects missing or out-of-order dates and past start dates", () => {
    const errorsFor = (startDate: string, endDate: string) => {
      const result = validateCartLine(line({ startDate, endDate }), {
        minDate: MIN_DATE,
      });
      return result.ok ? null : result.errors;
    };

    expect(errorsFor("", "2030-01-10")).toEqual({
      startDate: "Choose a start date.",
    });
    expect(errorsFor("2030-01-10", "")).toEqual({
      endDate: "Choose an end date.",
    });
    expect(errorsFor("2030-02-30", "2030-03-01")).toEqual({
      startDate: "Choose a valid start date.",
    });
    expect(errorsFor("2030-01-12", "2030-01-10")).toEqual({
      endDate: "End date must be on or after the start date.",
    });
    expect(errorsFor("2029-12-31", "2030-01-02")).toEqual({
      startDate: "Start date cannot be in the past.",
    });
  });

  it("rejects missing equipment details or invalid price", () => {
    expect(
      validateCartLine(line({ name: " " }), { minDate: MIN_DATE }),
    ).toEqual({ ok: false, errors: { equipment: CART_LINE_ERRORS.equipmentMissing } });
    expect(
      validateCartLine(line({ pricePerDay: -1 }), { minDate: MIN_DATE }),
    ).toEqual({ ok: false, errors: { price: CART_LINE_ERRORS.priceInvalid } });
  });
});

describe("addCartLine", () => {
  it("appends a new line and does not mutate the input array", () => {
    const initial = [line({ equipmentId: "eq-1" })];
    const result = addCartLine(
      initial,
      line({
        equipmentId: "eq-2",
        name: "Tripod",
        startDate: "2030-01-11",
        endDate: "2030-01-13",
      }),
      { minDate: MIN_DATE },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines).toHaveLength(2);
    expect(initial).toHaveLength(1);
    expect(result.lines[1]?.equipmentId).toBe("eq-2");
  });

  it("merges the same equipment and dates, respecting availability", () => {
    const initial = [line({ quantity: 1 })];
    const merged = addCartLine(initial, line({ quantity: 1 }), {
      minDate: MIN_DATE,
      maxQuantity: 2,
    });

    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.lines).toHaveLength(1);
    expect(merged.lines[0]?.quantity).toBe(2);

    const overCap = addCartLine(merged.lines, line({ quantity: 1 }), {
      minDate: MIN_DATE,
      maxQuantity: 2,
    });
    expect(overCap).toEqual({
      ok: false,
      error: "Only 2 units are available for the selected dates.",
      errors: {
        quantity: "Only 2 units are available for the selected dates.",
      },
    });
  });

  it("records the availability cap on the stored line", () => {
    const result = addCartLine([], line(), {
      minDate: MIN_DATE,
      maxQuantity: 2,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0]?.maxQuantity).toBe(2);
  });

  it("keeps the same equipment as separate lines for different dates", () => {
    const result = addCartLine(
      [line()],
      line({ startDate: "2030-01-20", endDate: "2030-01-21" }),
      { minDate: MIN_DATE, maxQuantity: 2 },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines).toHaveLength(2);
    expect(
      new Set(result.lines.map((item) => cartLineKey(item))).size,
    ).toBe(2);
  });

  it("rejects an invalid incoming line", () => {
    const result = addCartLine([], line({ quantity: 0 }), {
      minDate: MIN_DATE,
    });
    expect(result).toEqual({
      ok: false,
      error: "Quantity must be a whole number between 1 and 99.",
      errors: {
        quantity: "Quantity must be a whole number between 1 and 99.",
      },
    });
  });
});

describe("setCartLineQuantity and removeCartLine", () => {
  it("updates one line by key and validates the quantity", () => {
    const first = line();
    const second = line({
      equipmentId: "eq-2",
      startDate: "2030-01-20",
      endDate: "2030-01-21",
    });

    const updated = setCartLineQuantity([first, second], cartLineKey(first), 4);
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.lines[0]?.quantity).toBe(4);
    expect(updated.lines[1]?.quantity).toBe(1);

    expect(setCartLineQuantity(updated.lines, cartLineKey(first), 0)).toEqual({
      ok: false,
      error: CART_LINE_ERRORS.quantityInvalid,
    });
    expect(setCartLineQuantity(updated.lines, "missing", 2)).toEqual({
      ok: false,
      error: CART_LINE_ERRORS.lineMissing,
    });
  });

  it("refuses to raise a line above its recorded availability cap", () => {
    const capped = [line({ maxQuantity: 2, quantity: 1 })];
    expect(setCartLineQuantity(capped, cartLineKey(capped[0]), 3)).toEqual({
      ok: false,
      error: quantityUnavailableError(2),
    });
    expect(setCartLineQuantity(capped, cartLineKey(capped[0]), 2).ok).toBe(
      true,
    );
  });

  it("removes a line by key", () => {
    const first = line();
    const second = line({ equipmentId: "eq-2" });
    expect(removeCartLine([first, second], cartLineKey(first))).toEqual([second]);
  });
});

describe("parseStoredCart and serializeCart", () => {
  it("round-trips valid lines", () => {
    const lines = [line({ quantity: 2 }), line({ equipmentId: "eq-2", image: null })];
    const raw = serializeCart(lines);
    expect(parseStoredCart(raw)).toEqual(lines);
  });

  it("returns an empty cart for missing or malformed storage", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("")).toEqual([]);
    expect(parseStoredCart("not json")).toEqual([]);
    expect(parseStoredCart('{"equipmentId":"eq-1"}')).toEqual([]);
  });

  it("drops malformed lines and deduplicates the same equipment and dates", () => {
    const valid = line({ quantity: 2 });
    const raw = JSON.stringify([
      valid,
      { ...valid, quantity: 5 }, // duplicate key — first wins
      { ...valid, equipmentId: "", name: "" },
      { ...valid, pricePerDay: -1 },
      { ...valid, quantity: 0 },
      { ...valid, quantity: 1.5 },
      { ...valid, maxQuantity: 0 },
      { ...valid, startDate: "2030-02-30" },
      { ...valid, startDate: "2030-01-12", endDate: "2030-01-10" },
      { ...valid, startDate: "2029-12-31", endDate: "2030-01-02" },
      null,
      "nope",
    ]);

    expect(parseStoredCart(raw, MIN_DATE)).toEqual([valid]);
  });
});
