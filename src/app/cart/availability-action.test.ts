import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateClient,
  mockGetClaims,
  mockFrom,
  mockSelect,
  mockIn,
  mockEq,
  mockRpc,
} = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockGetClaims: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockIn: vi.fn(),
  mockEq: vi.fn(),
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

type RpcArgs = {
  p_equipment_id: string;
  p_lines: Array<{ line_index: number }>;
};

function rpcSelection(
  lines: Array<{ index: number; available: number }>,
  options: { total?: number; feasible?: boolean } = {},
) {
  return {
    data: {
      total: options.total ?? 4,
      feasible: options.feasible ?? true,
      lines,
    },
    error: null,
  };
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
    mockIn.mockReturnValue({ eq: mockEq });
    mockEq.mockResolvedValue({
      data: [{ id: EQUIPMENT_A }, { id: EQUIPMENT_B }],
      error: null,
    });
    mockRpc.mockImplementation(
      async (_name: string, args: RpcArgs) =>
        rpcSelection(
          args.p_lines.map((line) => ({
            index: line.line_index,
            available: 2,
          })),
        ),
    );
  });

  it("validates a signed-in line against exact server availability", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection([{ index: 0, available: 2 }], { total: 4 }),
    );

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
    expect(mockEq).toHaveBeenCalledWith("archived", false);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("equipment_selection_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_lines: [
        {
          line_index: 0,
          reserved_from: "2030-01-09T16:00:00.000Z",
          reserved_to: "2030-01-12T16:00:00.000Z",
          quantity: 2,
        },
      ],
    });
  });

  it("rejects a line when its quantity exceeds available units", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection([{ index: 0, available: 1 }], {
        total: 3,
        feasible: false,
      }),
    );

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

  it("rejects zero available units with the unavailable message", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection([{ index: 0, available: 0 }], {
        total: 3,
        feasible: false,
      }),
    );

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

  it("asks anonymous callers to sign in before checking availability", async () => {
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
    mockRpc.mockResolvedValueOnce(
      rpcSelection([{ index: 1, available: 1 }], { feasible: false }),
    );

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
    expect(mockRpc).toHaveBeenCalledWith("equipment_selection_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_lines: [
        {
          line_index: 1,
          reserved_from: "2030-01-09T16:00:00.000Z",
          reserved_to: "2030-01-12T16:00:00.000Z",
          quantity: 2,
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
    mockEq.mockResolvedValue({ data: [{ id: EQUIPMENT_B }], error: null });

    const result = await checkCartAvailability({
      lines: [requestLine()],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [{ ok: false, error: CART_LINE_ERRORS.lineMissing }],
    });
    expect(mockEq).toHaveBeenCalledWith("archived", false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("flags overlapping lines that only share the same physical unit", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection(
        [
          { index: 0, available: 1 },
          { index: 1, available: 1 },
        ],
        { total: 2, feasible: false },
      ),
    );

    const result = await checkCartAvailability({
      lines: [
        requestLine({
          startDate: "2030-01-10",
          endDate: "2030-01-12",
          quantity: 1,
        }),
        requestLine({
          startDate: "2030-01-11",
          endDate: "2030-01-13",
          quantity: 1,
        }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        {
          ok: false,
          error: CART_AVAILABILITY_ERRORS.jointSelectionUnavailable,
        },
        {
          ok: false,
          error: CART_AVAILABILITY_ERRORS.jointSelectionUnavailable,
        },
      ],
    });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("equipment_selection_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_lines: [
        {
          line_index: 0,
          reserved_from: "2030-01-09T16:00:00.000Z",
          reserved_to: "2030-01-12T16:00:00.000Z",
          quantity: 1,
        },
        {
          line_index: 1,
          reserved_from: "2030-01-10T16:00:00.000Z",
          reserved_to: "2030-01-13T16:00:00.000Z",
          quantity: 1,
        },
      ],
    });
  });

  it("accepts overlapping lines when a distinct-unit assignment exists", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection(
        [
          { index: 0, available: 2 },
          { index: 1, available: 2 },
        ],
        { total: 3, feasible: true },
      ),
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
          quantity: 1,
        }),
      ],
    });

    expect(result).toEqual({
      status: "valid",
      lines: [
        { ok: true, available: 2, total: 3 },
        { ok: true, available: 2, total: 3 },
      ],
    });
  });

  it("keeps passable lines reported when another line is short in the same group", async () => {
    mockRpc.mockResolvedValueOnce(
      rpcSelection(
        [
          { index: 0, available: 1 },
          { index: 1, available: 1 },
        ],
        { total: 4, feasible: false },
      ),
    );

    const result = await checkCartAvailability({
      lines: [
        requestLine({ quantity: 3 }),
        requestLine({
          startDate: "2030-01-11",
          endDate: "2030-01-13",
          quantity: 1,
        }),
      ],
    });

    expect(result).toEqual({
      status: "invalid",
      lines: [
        {
          ok: false,
          error: "Only 1 unit is available for the selected dates.",
        },
        { ok: true, available: 1, total: 4 },
      ],
    });
  });

  it("groups lines by equipment and calls the RPC once per equipment", async () => {
    mockRpc.mockImplementation(async (_name: string, args: RpcArgs) => {
      if (args.p_equipment_id === EQUIPMENT_A) {
        return rpcSelection([{ index: 0, available: 2 }], { total: 4 });
      }
      return rpcSelection([{ index: 1, available: 3 }], { total: 3 });
    });

    const result = await checkCartAvailability({
      lines: [
        requestLine({ equipmentId: EQUIPMENT_A, quantity: 2 }),
        requestLine({
          equipmentId: EQUIPMENT_B,
          startDate: "2030-01-11",
          endDate: "2030-01-13",
          quantity: 2,
        }),
      ],
    });

    expect(result).toEqual({
      status: "valid",
      lines: [
        { ok: true, available: 2, total: 4 },
        { ok: true, available: 3, total: 3 },
      ],
    });
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenCalledWith("equipment_selection_availability", {
      p_equipment_id: EQUIPMENT_A,
      p_lines: [
        {
          line_index: 0,
          reserved_from: "2030-01-09T16:00:00.000Z",
          reserved_to: "2030-01-12T16:00:00.000Z",
          quantity: 2,
        },
      ],
    });
    expect(mockRpc).toHaveBeenCalledWith("equipment_selection_availability", {
      p_equipment_id: EQUIPMENT_B,
      p_lines: [
        {
          line_index: 1,
          reserved_from: "2030-01-10T16:00:00.000Z",
          reserved_to: "2030-01-13T16:00:00.000Z",
          quantity: 2,
        },
      ],
    });
  });

  it("reports partial equipment failures without hiding other results", async () => {
    mockRpc.mockImplementation(async (_name: string, args: RpcArgs) =>
      args.p_equipment_id === EQUIPMENT_A
        ? rpcSelection([{ index: 0, available: 1 }], {
            total: 4,
            feasible: false,
          })
        : rpcSelection([{ index: 1, available: 3 }], { total: 4 }),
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
        {
          ok: false,
          error: "Only 1 unit is available for the selected dates.",
        },
        { ok: true, available: 3, total: 4 },
      ],
    });
  });

  it("maps permission failures during selection checks to sign-in", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "42501",
        message:
          "permission denied for function equipment_selection_availability",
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

    const malformed = [
      { data: { total: 2, feasible: true, lines: [{ index: 0, available: 3 }] }, error: null },
      { data: { total: 3, feasible: true, lines: [] }, error: null },
      { data: { total: 3, feasible: "yes", lines: [{ index: 0, available: 1 }] }, error: null },
      { data: null, error: null },
    ];
    for (const response of malformed) {
      mockRpc.mockResolvedValueOnce(response);
      expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
        status: "unavailable",
        error: CART_AVAILABILITY_ERRORS.unavailable,
      });
    }
  });

  it("returns a generic error for equipment lookup failures", async () => {
    mockEq.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });

    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns a generic error when Supabase cannot be reached", async () => {
    mockCreateClient.mockRejectedValueOnce(new Error("missing env"));
    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });

    mockGetClaims.mockRejectedValueOnce(new Error("network"));
    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });

    mockRpc.mockRejectedValueOnce(new Error("network"));
    expect(await checkCartAvailability({ lines: [requestLine()] })).toEqual({
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    });
  });
});
