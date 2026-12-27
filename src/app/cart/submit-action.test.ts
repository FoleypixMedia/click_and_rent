import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreateClient, mockGetClaims, mockRpc } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockGetClaims: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

import { submitCartBooking } from "@/app/cart/submit-action";
import { CART_SUBMISSION_ERRORS } from "@/lib/cart/submission";

const USER_ID = "22222222-2222-4222-8222-222222222222";
const KEY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EQUIPMENT_A = "1e000000-0000-4000-8000-000000000001";

function request() {
  return {
    idempotencyKey: KEY,
    lines: [
      {
        equipmentId: EQUIPMENT_A,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        quantity: 2,
      },
    ],
  };
}

describe("submitCartBooking server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreateClient.mockResolvedValue({
      auth: { getClaims: mockGetClaims },
      rpc: mockRpc,
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: USER_ID } },
      error: null,
    });
    mockRpc.mockResolvedValue({
      data: { id: "rental-1", reference: "CR-AB12-CD34", rental_items: [] },
      error: null,
    });
  });

  it("submits the cart atomically and returns the booking reference", async () => {
    const result = await submitCartBooking(request());

    expect(result).toEqual({ status: "success", reference: "CR-AB12-CD34" });
    expect(mockRpc).toHaveBeenCalledWith("submit_rental_booking", {
      p_lines: [
        {
          equipment_id: EQUIPMENT_A,
          start_date: "2030-01-10",
          end_date: "2030-01-12",
          quantity: 2,
        },
      ],
      p_idempotency_key: KEY,
    });
  });

  it("asks anonymous callers to sign in without calling the RPC", async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: null },
      error: null,
    });

    const result = await submitCartBooking(request());

    expect(result).toEqual({
      status: "signIn",
      error: CART_SUBMISSION_ERRORS.signIn,
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects invalid payloads before touching Supabase", async () => {
    const invalidKey = await submitCartBooking({
      ...request(),
      idempotencyKey: "bad",
    });
    expect(invalidKey).toEqual({
      status: "invalid",
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    });

    const invalidLine = await submitCartBooking({
      ...request(),
      lines: [{ ...request().lines[0]!, quantity: 0 }],
    });
    expect(invalidLine.status).toBe("invalid");
    expect(mockCreateClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("maps RPC errors to actionable cart feedback", async () => {
    const cases: Array<[Record<string, unknown>, string, string]> = [
      [
        { code: "42501", message: "permission denied for function submit_rental_booking" },
        "signIn",
        CART_SUBMISSION_ERRORS.signIn,
      ],
      [
        { code: "P0001", message: "Sign in to submit a booking." },
        "signIn",
        CART_SUBMISSION_ERRORS.signIn,
      ],
      [
        { code: "P0001", message: "Equipment not found or archived." },
        "invalid",
        CART_SUBMISSION_ERRORS.equipmentUnavailable,
      ],
      [
        {
          code: "P0001",
          message: "One or more selected units are no longer available for those dates.",
        },
        "invalid",
        CART_SUBMISSION_ERRORS.unitsUnavailable,
      ],
      [
        { code: "P0001", message: "Rental dates cannot be in the past." },
        "invalid",
        CART_SUBMISSION_ERRORS.datesInPast,
      ],
      [
        { code: "P0001", message: "Selection must include between 1 and 50 lines." },
        "invalid",
        CART_SUBMISSION_ERRORS.invalidRequest,
      ],
      [
        { code: "XX000", message: "boom" },
        "unavailable",
        CART_SUBMISSION_ERRORS.unavailable,
      ],
    ];

    for (const [error, status, message] of cases) {
      mockRpc.mockResolvedValueOnce({ data: null, error });
      expect(await submitCartBooking(request())).toEqual({ status, error: message });
    }
  });

  it("returns unavailable for malformed payloads and infrastructure failures", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { reference: "bad" },
      error: null,
    });
    expect(await submitCartBooking(request())).toEqual({
      status: "unavailable",
      error: CART_SUBMISSION_ERRORS.unavailable,
    });

    mockCreateClient.mockRejectedValueOnce(new Error("missing env"));
    expect(await submitCartBooking(request())).toEqual({
      status: "unavailable",
      error: CART_SUBMISSION_ERRORS.unavailable,
    });

    mockGetClaims.mockResolvedValueOnce({
      data: null,
      error: { message: "session unavailable" },
    });
    expect(await submitCartBooking(request())).toEqual({
      status: "unavailable",
      error: CART_SUBMISSION_ERRORS.unavailable,
    });

    mockRpc.mockRejectedValueOnce(new Error("network"));
    expect(await submitCartBooking(request())).toEqual({
      status: "unavailable",
      error: CART_SUBMISSION_ERRORS.unavailable,
    });
  });
});
