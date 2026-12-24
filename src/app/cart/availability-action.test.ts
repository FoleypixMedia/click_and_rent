import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateClient,
  mockGetClaims,
  mockFrom,
  mockSelect,
  mockIn,
  mockRpc,
} = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockGetClaims: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockIn: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

import { checkCartAvailability } from "@/app/cart/availability-action";
import {
  CART_AVAILABILITY_ERRORS,
  MAX_CART_AVAILABILITY_LINES,
} from "@/lib/cart/availability";
import { CART_LINE_ERRORS } from "@/lib/cart/cart";

const USER_ID = "22222222-2222-4222-8222-222222222222";
const EQUIPMENT_A = "1e000000-0000-4000-8000-000000000001";
const EQUIPMENT_B = "1e000000-0000-4000-8000-000000000002";

function requestLine(overrides: Record<string, unknown> = {}) {
  return {
    equipmentId: EQUIPMENT_A,
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    quantity: 1,
    ...overrides,
  };
}

function rpcOk(available: number, total = 4) {
  return { data: { available, total }, error: null };
}

describe("checkCartAvailability", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCreateClient.mockResolvedValue({
      auth: { getClaims: mockGetClaims },
      from: mockFrom,
      rpc: mockRpc,
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: USER_ID } },
      error: null,
    });
    mockFrom.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ in: mockIn });
    mockIn.mockResolvedValue({
      data: [{ id: EQUIPMENT_A }, { id: EQUIPMENT_B }],
      error: null,
    });
    mockRpc.mockResolvedValue(rpcOk(2));
  });

  it("validates a signed-in line against current server availability", async () => {
    const result = await checkCartAvailability({
      lines: [requestLine({ quantity: 2 })],
    });

    expect(result).toEqual({
      status: "valid",
      lines: [{ ok: true, available: 2, total: 4 }],
    });
    expect(mockFrom).toHaveBeenCalledWith("equipment");
    expect(mockSelect).toHaveBeenCalledWith("id");
    expect(mockIn).toHaveBeenCalledWith("id", [EQUIPMENT_A]);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("equipment_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_reserved_from: "2030-01-09T16:00:00.000Z",
      p_reserved_to: "2030-01-12T16:00:00.000Z",
    });
  });

  it("rejects a line when its quantity exceeds available inventory", async () => {
    mockRpc.mockResolvedValueOnce(rpcOk(1, 3));

    const result = await checkCartAvailability({
      lines: [requestLine({ quantity: 2 })],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        {
          ok: false,
          error: "Only 1 unit is available for the selected dates.",
        },
      ],
    });
  });

  it("rejects zero available inventory with the unavailable message", async () => {
    mockRpc.mockResolvedValueOnce(rpcOk(0, 3));

    const result = await checkCartAvailability({
      lines: [requestLine()],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        {
          ok: false,
          error: "This equipment is unavailable for the selected dates.",
        },
      ],
    });
  });

  it("asks anonymous callers to sign in before checking inventory", async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: null },
      error: null,
    });

    const result = await checkCartAvailability({
      lines: [requestLine()],
    });

    expect(result).toEqual({
      status: "signIn",
      error: CART_AVAILABILITY_ERRORS.signIn,
    });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects invalid line payloads without touching Supabase", async () => {
    const result = await checkCartAvailability({
      lines: [
        requestLine({
          equipmentId: "not-a-uuid",
        }),
        requestLine({
          quantity: 0,
        }),
        requestLine({
          startDate: "2030-01-12",
          endDate: "2030-01-10",
        }),
        requestLine({
          startDate: "2020-01-10",
          endDate: "2020-01-12",
        }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        { ok: false, error: CART_LINE_ERRORS.lineMissing },
        { ok: false, error: CART_LINE_ERRORS.quantityInvalid },
        {
          ok: false,
          error: "End date must be on or after the start date.",
        },
        { ok: false, error: "Start date cannot be in the past." },
      ],
    });
    expect(mockCreateClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("still checks valid lines when another line fails validation", async () => {
    mockRpc.mockResolvedValueOnce(rpcOk(1, 4));

    const result = await checkCartAvailability({
      lines: [
        requestLine({ equipmentId: "not-a-uuid" }),
        requestLine({ quantity: 2 }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        { ok: false, error: CART_LINE_ERRORS.lineMissing },
        {
          ok: false,
          error: "Only 1 unit is available for the selected dates.",
        },
      ],
    });
  });

  it("rejects malformed requests and oversized carts", async () => {
    expect(
      await checkCartAvailability(null as unknown as { lines: [] }),
    ).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.invalidRequest,
    });

    const tooMany = Array.from(
      { length: MAX_CART_AVAILABILITY_LINES + 1 },
      () => requestLine(),
    );
    expect(await checkCartAvailability({ lines: tooMany })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.tooManyLines,
    });
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("treats an empty selection as valid without calling Supabase", async () => {
    expect(await checkCartAvailability({ lines: [] })).toEqual({
      status: "valid",
      lines: [],
    });
    expect(mockCreateClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects equipment that is missing or archived", async () => {
    mockIn.mockResolvedValue({ data: [{ id: EQUIPMENT_B }], error: null });

    const result = await checkCartAvailability({
      lines: [requestLine()],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [{ ok: false, error: CART_LINE_ERRORS.lineMissing }],
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("checks overlapping lines for the same equipment against overlap inventory", async () => {
    mockIn.mockResolvedValueOnce({ data: [{ id: EQUIPMENT_A }], error: null });
    mockRpc.mockImplementation(
      async (
        _name: string,
        args: { p_reserved_from: string; p_reserved_to: string },
      ) => {
        if (
          args.p_reserved_from === "2030-01-10T16:00:00.000Z" &&
          args.p_reserved_to === "2030-01-12T16:00:00.000Z"
        ) {
          return rpcOk(3, 5);
        }
        return rpcOk(4, 5);
      },
    );

    const result = await checkCartAvailability({
      lines: [
        requestLine({
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          quantity: 2,
        }),
        requestLine({
          startDate: "2030-01-11",
          endDate: "2030-01-13",
          quantity: 2,
        }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        {
          ok: false,
          error:
            "Only 3 units are available across the overlapping dates in your cart.",
        },
        {
          ok: false,
          error:
            "Only 3 units are available across the overlapping dates in your cart.",
        },
      ],
    });
    expect(mockRpc).toHaveBeenCalledWith("equipment_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_reserved_from: "2030-01-10T16:00:00.000Z",
      p_reserved_to: "2030-01-12T16:00:00.000Z",
    });
  });

  it("accepts overlapping lines when combined demand fits inventory", async () => {
    mockIn.mockResolvedValueOnce({ data: [{ id: EQUIPMENT_A }], error: null });
    mockRpc.mockResolvedValue(rpcOk(4, 5));

    const result = await checkCartAvailability({
      lines: [
        requestLine({
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          quantity: 2,
        }),
        requestLine({
          startDate: "2030-01-11",
          endDate: "2030-01-13",
          quantity: 2,
        }),
      ],
    });

    expect(result).toEqual({
      status: "valid",
      lines: [
        { ok: true, available: 4, total: 5 },
        { ok: true, available: 4, total: 5 },
      ],
    });
  });

  it("checks adjacent lines for the same equipment independently", async () => {
    mockIn.mockResolvedValueOnce({ data: [{ id: EQUIPMENT_A }], error: null });
    mockRpc.mockResolvedValue(rpcOk(1, 1));

    const result = await checkCartAvailability({
      lines: [
        requestLine({
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          quantity: 1,
        }),
        requestLine({
          startDate: "2030-01-13",
          endDate: "2030-01-14",
          quantity: 1,
        }),
      ],
    });

    expect(result).toEqual({
      status: "valid",
      lines: [
        { ok: true, available: 1, total: 1 },
        { ok: true, available: 1, total: 1 },
      ],
    });
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("reports partial line failures without hiding other results", async () => {
    mockIn.mockResolvedValueOnce({
      data: [{ id: EQUIPMENT_A }, { id: EQUIPMENT_B }],
      error: null,
    });
    mockRpc.mockImplementation(
      async (_name: string, args: { p_equipment_id: string }) =>
        args.p_equipment_id === EQUIPMENT_A ? rpcOk(1, 4) : rpcOk(3, 4),
    );

    const result = await checkCartAvailability({
      lines: [
        requestLine({ equipmentId: EQUIPMENT_A, quantity: 2 }),
        requestLine({ equipmentId: EQUIPMENT_B, quantity: 2 }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        { ok: false, error: "Only 1 unit is available for the selected dates." },
        { ok: true, available: 3, total: 4 },
      ],
    });
  });

  it("maps permission failures during inventory checks to sign-in", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: "42501",
        message: "permission denied for function equipment_availability",
      },
    });

    const result = await checkCartAvailability({
      lines: [requestLine()],
    });

    expect(result).toEqual({
      status: "signIn",
      error: CART_AVAILABILITY_ERRORS.signIn,
    });
  });

  it("returns a generic error for RPC failures and malformed payloads", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });
    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });

    mockRpc.mockResolvedValueOnce({
      data: { available: 5, total: 4 },
      error: null,
    });
    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });
  });

  it("returns a generic error for equipment lookup failures", async () => {
    mockIn.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });

    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns a generic error when the Supabase client cannot be created", async () => {
    mockCreateClient.mockRejectedValueOnce(new Error("missing env"));

    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });
  });
});
