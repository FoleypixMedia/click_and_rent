import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetClaims,
  mockRedirect,
  mockCreateAdminClient,
  mockRpc,
  mockRevalidatePath,
  mockServerFrom,
  mockServerSelect,
  mockServerEq,
  mockServerMaybeSingle,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockRpc: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockServerFrom: vi.fn(),
  mockServerSelect: vi.fn(),
  mockServerEq: vi.fn(),
  mockServerMaybeSingle: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: mockGetClaims },
    from: mockServerFrom,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

import {
  changeEquipmentUnitStatus,
  registerEquipmentUnit,
  updateEquipmentUnitSerial,
  type UnitState,
} from "@/app/admin/equipment/unit-action";

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const EQUIPMENT_ID = "22222222-2222-2222-2222-222222222222";
const UNIT_ID = "33333333-3333-3333-3333-333333333333";

const RPC_UNIT = {
  id: UNIT_ID,
  equipment_id: EQUIPMENT_ID,
  serial_number: "SN-9",
  status: "available",
  created_at: "2026-12-19T00:00:00.000Z",
  updated_at: "2026-12-19T00:00:00.000Z",
};

function claimsFor(role: string) {
  return {
    data: {
      claims: {
        sub: ADMIN_ID,
        email: "admin@example.com",
        app_metadata: { role },
        user_metadata: { full_name: "Ada Admin" },
      },
    },
    error: null,
  };
}

function mockAdminService() {
  mockCreateAdminClient.mockReturnValue({ rpc: mockRpc });
}

function expectFieldError(
  result: UnitState,
  field: string,
  message: string,
  expectedError: string = message,
) {
  expect(result.data).toBeNull();
  expect(result.error).toBe(expectedError);
  expect(
    (result as Extract<UnitState, { data: null }>).fieldErrors,
  ).toEqual({ [field]: message });
}

const VALIDATION_ERROR =
  "Please fix the fields marked below and try again.";

describe("equipment unit server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClaims.mockResolvedValue(claimsFor("admin"));
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    mockRevalidatePath.mockImplementation(() => {});

    mockServerFrom.mockReturnValue({ select: mockServerSelect });
    mockServerSelect.mockReturnValue({ eq: mockServerEq });
    mockServerEq.mockReturnValue({ maybeSingle: mockServerMaybeSingle });
    mockServerMaybeSingle.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });
  });

  describe("registerEquipmentUnit", () => {
    it("denies anonymous callers", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      await expect(registerEquipmentUnit(null, fd)).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(mockRedirect).toHaveBeenCalledWith("/auth/sign-in");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("denies customers", async () => {
      mockGetClaims.mockResolvedValue(claimsFor("customer"));

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      await expect(registerEquipmentUnit(null, fd)).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(mockRedirect).toHaveBeenCalledWith("/");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects an equipment id that is missing", async () => {
      const fd = new FormData();
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expectFieldError(
        result,
        "equipmentId",
        "Equipment is required.",
        VALIDATION_ERROR,
      );
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("rejects a missing serial number", async () => {
      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "   ");

      const result = await registerEquipmentUnit(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "Serial number is required.",
        VALIDATION_ERROR,
      );
      expect(mockCreateAdminClient).not.toHaveBeenCalled();
    });

    it("rejects a serial number over 100 characters", async () => {
      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "S".repeat(101));

      const result = await registerEquipmentUnit(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "Serial number must be 100 characters or fewer.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("registers a unit and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({ data: RPC_UNIT, error: null });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "  SN-9  ");

      const result = await registerEquipmentUnit(null, fd);

      expect(mockRpc).toHaveBeenCalledWith("register_equipment_unit", {
        p_equipment_id: EQUIPMENT_ID,
        p_serial_number: "SN-9",
        p_actor_id: ADMIN_ID,
        p_actor_name: "Ada Admin",
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: UNIT_ID,
          equipmentId: EQUIPMENT_ID,
          serialNumber: "SN-9",
          status: "available",
        },
      });
    });

    it("maps a duplicate serial number to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "23505",
          message:
            'duplicate key value violates unique constraint "equipment_units_serial_number_key"',
        },
      });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "That serial number is already in use.",
      );
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("maps a database serial validation error to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Serial number is required." },
      });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expectFieldError(result, "serialNumber", "Serial number is required.");
    });

    it("reports equipment that no longer exists", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "23503",
          message:
            'insert or update on table "equipment_units" violates foreign key constraint "equipment_units_equipment_id_fkey"',
        },
      });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe("That equipment record no longer exists.");
    });

    it("reports an unexpected RPC failure", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "connection reset" },
      });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe(
        "Unable to register the unit. Please try again.",
      );
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("reports when the service client is unavailable", async () => {
      mockCreateAdminClient.mockImplementation(() => {
        throw new Error("missing service role key");
      });

      const fd = new FormData();
      fd.set("equipmentId", EQUIPMENT_ID);
      fd.set("serialNumber", "SN-9");

      const result = await registerEquipmentUnit(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe(
        "Equipment units are temporarily unavailable. Please try again.",
      );
    });
  });

  describe("changeEquipmentUnitStatus", () => {
    it("denies customers", async () => {
      mockGetClaims.mockResolvedValue(claimsFor("customer"));

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "maintenance");

      await expect(changeEquipmentUnitStatus(null, fd)).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(mockRedirect).toHaveBeenCalledWith("/");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects a missing unit id", async () => {
      const fd = new FormData();
      fd.set("status", "maintenance");

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(result, "unitId", "Unit is required.", VALIDATION_ERROR);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects an unknown status", async () => {
      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "lost");

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(
        result,
        "status",
        "Choose a valid status.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects a note over 500 characters", async () => {
      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "maintenance");
      fd.set("note", "N".repeat(501));

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(
        result,
        "note",
        "Note must be 500 characters or fewer.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("changes the status to rented and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_UNIT, status: "rented" },
        error: null,
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "rented");
      fd.set("note", "  Awaiting pickup  ");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(mockRpc).toHaveBeenCalledWith("change_equipment_unit_status", {
        p_unit_id: UNIT_ID,
        p_status: "rented",
        p_note: "Awaiting pickup",
        p_actor_id: ADMIN_ID,
        p_actor_name: "Ada Admin",
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: UNIT_ID,
          equipmentId: EQUIPMENT_ID,
          serialNumber: "SN-9",
          status: "rented",
        },
      });
    });

    it("prefers a quick-mark status over the dropdown status", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_UNIT, status: "maintenance" },
        error: null,
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "available");
      fd.set("quickStatus", "maintenance");
      fd.set("note", "  Sensor cleaning  ");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(mockRpc).toHaveBeenCalledWith("change_equipment_unit_status", {
        p_unit_id: UNIT_ID,
        p_status: "maintenance",
        p_note: "Sensor cleaning",
        p_actor_id: ADMIN_ID,
        p_actor_name: "Ada Admin",
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: UNIT_ID,
          equipmentId: EQUIPMENT_ID,
          serialNumber: "SN-9",
          status: "maintenance",
        },
      });
    });

    it("falls back to the dropdown status when quickStatus is blank", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_UNIT, status: "damaged" },
        error: null,
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "damaged");
      fd.set("quickStatus", "   ");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(mockRpc).toHaveBeenCalledWith(
        "change_equipment_unit_status",
        expect.objectContaining({ p_status: "damaged" }),
      );
      expect(result.error).toBeNull();
    });

    it("rejects an invalid quick-mark status", async () => {
      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "available");
      fd.set("quickStatus", "lost");

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(
        result,
        "status",
        "Choose a valid status.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("sends null when the note is blank", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_UNIT, status: "damaged" },
        error: null,
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "damaged");
      fd.set("note", "  ");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(mockRpc).toHaveBeenCalledWith(
        "change_equipment_unit_status",
        expect.objectContaining({ p_note: null }),
      );
      expect(result.error).toBeNull();
    });

    it("maps an unchanged status to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Status is unchanged." },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "available");

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(
        result,
        "status",
        "The unit is already in that status.",
      );
    });

    it("maps a missing unit to an error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Unit not found." },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "retired");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe("That unit no longer exists.");
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("maps an invalid status from the RPC to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Invalid unit status." },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "maintenance");

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(result, "status", "Choose a valid status.");
    });

    it("maps an oversized note from the RPC to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "P0001",
          message: "Note must be 500 characters or fewer.",
        },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "maintenance");
      fd.set("note", "N".repeat(500));

      const result = await changeEquipmentUnitStatus(null, fd);

      expectFieldError(
        result,
        "note",
        "Note must be 500 characters or fewer.",
      );
    });

    it("reports an unexpected RPC failure", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "connection reset" },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("status", "retired");

      const result = await changeEquipmentUnitStatus(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe(
        "Unable to update the unit status. Please try again.",
      );
    });
  });

  describe("updateEquipmentUnitSerial", () => {
    it("denies customers", async () => {
      mockGetClaims.mockResolvedValue(claimsFor("customer"));

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "SN-10");

      await expect(updateEquipmentUnitSerial(null, fd)).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(mockRedirect).toHaveBeenCalledWith("/");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects a missing unit id", async () => {
      const fd = new FormData();
      fd.set("serialNumber", "SN-10");

      const result = await updateEquipmentUnitSerial(null, fd);

      expectFieldError(result, "unitId", "Unit is required.", VALIDATION_ERROR);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects a missing serial number", async () => {
      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "   ");

      const result = await updateEquipmentUnitSerial(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "Serial number is required.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects a serial number over 100 characters", async () => {
      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "S".repeat(101));

      const result = await updateEquipmentUnitSerial(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "Serial number must be 100 characters or fewer.",
        VALIDATION_ERROR,
      );
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("updates the serial and revalidates", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: { ...RPC_UNIT, serial_number: "SN-10" },
        error: null,
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "  SN-10  ");

      const result = await updateEquipmentUnitSerial(null, fd);

      expect(mockRpc).toHaveBeenCalledWith("update_equipment_unit_serial", {
        p_unit_id: UNIT_ID,
        p_serial_number: "SN-10",
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/equipment");
      expect(result).toEqual({
        error: null,
        data: {
          id: UNIT_ID,
          equipmentId: EQUIPMENT_ID,
          serialNumber: "SN-10",
          status: "available",
        },
      });
    });

    it("maps a duplicate serial number to a field error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: "23505",
          message:
            'duplicate key value violates unique constraint "equipment_units_serial_number_key"',
        },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "SN-10");

      const result = await updateEquipmentUnitSerial(null, fd);

      expectFieldError(
        result,
        "serialNumber",
        "That serial number is already in use.",
      );
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("maps a missing unit to an error", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Unit not found." },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "SN-10");

      const result = await updateEquipmentUnitSerial(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe("That unit no longer exists.");
    });

    it("reports an unexpected RPC failure", async () => {
      mockAdminService();
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "connection reset" },
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "SN-10");

      const result = await updateEquipmentUnitSerial(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe(
        "Unable to update the serial number. Please try again.",
      );
    });

    it("reports when the service client is unavailable", async () => {
      mockCreateAdminClient.mockImplementation(() => {
        throw new Error("missing service role key");
      });

      const fd = new FormData();
      fd.set("unitId", UNIT_ID);
      fd.set("serialNumber", "SN-10");

      const result = await updateEquipmentUnitSerial(null, fd);

      expect(result.data).toBeNull();
      expect(result.error).toBe(
        "Equipment units are temporarily unavailable. Please try again.",
      );
    });
  });
});
