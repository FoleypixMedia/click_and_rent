import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreateClient, mockRpc } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

import { fetchEquipmentAvailability } from "@/app/equipment/[id]/availability-action";
import { AVAILABILITY_CHECK_ERRORS } from "@/lib/equipment/availability";

const EQUIPMENT_ID = "1e000000-0000-4000-8000-000000000001";

const VALID_REQUEST = {
  equipmentId: EQUIPMENT_ID,
  startDate: "2030-01-10",
  endDate: "2030-01-12",
};

describe("fetchEquipmentAvailability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateClient.mockResolvedValue({ rpc: mockRpc });
  });

  it("queries the RPC with the Manila half-open range and returns counts", async () => {
    mockRpc.mockResolvedValue({
      data: { available: 2, total: 4 },
      error: null,
    });

    const result = await fetchEquipmentAvailability(VALID_REQUEST);

    expect(result).toEqual({ ok: true, available: 2, total: 4 });
    expect(mockRpc).toHaveBeenCalledWith("equipment_availability", {
      p_equipment_id: EQUIPMENT_ID,
      p_reserved_from: "2030-01-09T16:00:00.000Z",
      p_reserved_to: "2030-01-12T16:00:00.000Z",
    });
  });

  it("accepts zero available units as a valid result", async () => {
    mockRpc.mockResolvedValue({
      data: { available: 0, total: 4 },
      error: null,
    });

    const result = await fetchEquipmentAvailability(VALID_REQUEST);

    expect(result).toMatchObject({ ok: true, available: 0, total: 4 });
  });

  it("rejects an invalid equipment id without calling the RPC", async () => {
    const result = await fetchEquipmentAvailability({
      ...VALID_REQUEST,
      equipmentId: "not-a-uuid",
    });

    expect(result).toEqual({
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.invalidEquipment,
    });
    expect(mockCreateClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects missing, malformed, or reversed dates without calling the RPC", async () => {
    const reversed = await fetchEquipmentAvailability({
      ...VALID_REQUEST,
      startDate: "2030-01-12",
      endDate: "2030-01-10",
    });
    expect(reversed).toEqual({
      ok: false,
      reason: "validation",
      error: "End date must be on or after the start date.",
    });

    const missing = await fetchEquipmentAvailability({
      ...VALID_REQUEST,
      endDate: "",
    });
    expect(missing).toEqual({
      ok: false,
      reason: "validation",
      error: "Choose an end date.",
    });

    const impossible = await fetchEquipmentAvailability({
      ...VALID_REQUEST,
      startDate: "2030-02-30",
    });
    expect(impossible).toEqual({
      ok: false,
      reason: "validation",
      error: "Choose a valid start date.",
    });

    const past = await fetchEquipmentAvailability({
      ...VALID_REQUEST,
      startDate: "2020-01-10",
      endDate: "2020-01-12",
    });
    expect(past).toEqual({
      ok: false,
      reason: "validation",
      error: "Start date cannot be in the past.",
    });

    expect(mockCreateClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("asks anonymous callers to sign in when the RPC denies access", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: "42501",
        message: "permission denied for function equipment_availability",
      },
    });

    const result = await fetchEquipmentAvailability(VALID_REQUEST);

    expect(result).toEqual({
      ok: false,
      reason: "signIn",
      error: AVAILABILITY_CHECK_ERRORS.signIn,
    });
  });

  it("returns a generic error for RPC failures and malformed payloads", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });
    expect(await fetchEquipmentAvailability(VALID_REQUEST)).toEqual({
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    });

    mockRpc.mockResolvedValueOnce({
      data: { available: "2", total: 4 },
      error: null,
    });
    expect(await fetchEquipmentAvailability(VALID_REQUEST)).toEqual({
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    });

    mockRpc.mockResolvedValueOnce({
      data: { available: 5, total: 4 },
      error: null,
    });
    expect(await fetchEquipmentAvailability(VALID_REQUEST)).toEqual({
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    });
  });

  it("returns a generic error when the Supabase client cannot be created", async () => {
    mockCreateClient.mockRejectedValueOnce(new Error("missing env"));

    const result = await fetchEquipmentAvailability(VALID_REQUEST);

    expect(result).toEqual({
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    });
  });
});
