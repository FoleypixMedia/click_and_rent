import { describe, expect, it } from "vitest";
import {
  CART_SUBMISSION_ERRORS,
  MAX_CART_SUBMISSION_LINES,
  buildCartSubmissionRequest,
  parseCartSubmissionInput,
} from "@/lib/cart/submission";
import { CART_LINE_ERRORS, type CartLine } from "@/lib/cart/cart";

const KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EQUIPMENT_A = "1e000000-0000-4000-8000-000000000001";
const EQUIPMENT_B = "1e000000-0000-4000-8000-000000000002";

function line(overrides: Record<string, unknown> = {}) {
  return {
    equipmentId: EQUIPMENT_A,
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 2,
    ...overrides,
  };
}

function cartLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    equipmentId: EQUIPMENT_A,
    name: "Camera",
    pricePerDay: 2500,
    image: null,
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 2,
    maxQuantity: 4,
    ...overrides,
  };
}

describe("parseCartSubmissionInput", () => {
  it("accepts valid lines and maps them to the RPC shape", () => {
    expect(
      parseCartSubmissionInput(
        {
          idempotencyKey: KEY,
          lines: [line(), line({ equipmentId: EQUIPMENT_B, quantity: 1 })],
        },
        "2026-12-27",
      ),
    ).toEqual({
      ok: true,
      idempotencyKey: KEY,
      lines: [
        {
          equipment_id: EQUIPMENT_A,
          start_date: "2030-01-10",
          end_date: "2030-01-12",
          quantity: 2,
        },
        {
          equipment_id: EQUIPMENT_B,
          start_date: "2030-01-10",
          end_date: "2030-01-12",
          quantity: 1,
        },
      ],
    });
  });

  it("rejects malformed requests", () => {
    expect(parseCartSubmissionInput(null, "2026-12-27")).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    });
    expect(
      parseCartSubmissionInput({ idempotencyKey: "bad", lines: [] }, "2026-12-27"),
    ).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    });
    expect(
      parseCartSubmissionInput({ idempotencyKey: KEY, lines: null }, "2026-12-27"),
    ).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    });
    expect(
      parseCartSubmissionInput({ idempotencyKey: KEY, lines: ["nope"] }, "2026-12-27"),
    ).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    });
  });

  it("rejects empty and oversized carts", () => {
    expect(
      parseCartSubmissionInput({ idempotencyKey: KEY, lines: [] }, "2026-12-27"),
    ).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.emptyCart,
    });

    const tooMany = Array.from(
      { length: MAX_CART_SUBMISSION_LINES + 1 },
      () => line(),
    );
    expect(
      parseCartSubmissionInput(
        { idempotencyKey: KEY, lines: tooMany },
        "2026-12-27",
      ),
    ).toEqual({
      ok: false,
      error: CART_SUBMISSION_ERRORS.tooManyLines,
    });
  });

  it("validates each line", () => {
    expect(
      parseCartSubmissionInput(
        { idempotencyKey: KEY, lines: [line({ equipmentId: "bad" })] },
        "2026-12-27",
      ),
    ).toEqual({ ok: false, error: CART_LINE_ERRORS.lineMissing });
    expect(
      parseCartSubmissionInput(
        { idempotencyKey: KEY, lines: [line({ quantity: 100 })] },
        "2026-12-27",
      ),
    ).toEqual({ ok: false, error: CART_LINE_ERRORS.quantityInvalid });
    expect(
      parseCartSubmissionInput(
        {
          idempotencyKey: KEY,
          lines: [line({ startDate: "2030-01-12", endDate: "2030-01-10" })],
        },
        "2026-12-27",
      ),
    ).toEqual({
      ok: false,
      error: "End date must be on or after the start date.",
    });
    expect(
      parseCartSubmissionInput(
        {
          idempotencyKey: KEY,
          lines: [line({ startDate: "2020-01-10", endDate: "2020-01-12" })],
        },
        "2026-12-27",
      ),
    ).toEqual({
      ok: false,
      error: "Start date cannot be in the past.",
    });
  });
});

describe("buildCartSubmissionRequest", () => {
  it("sends only ids, dates, quantity, and the key — never names or prices", () => {
    expect(buildCartSubmissionRequest([cartLine()], KEY)).toEqual({
      idempotencyKey: KEY,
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
