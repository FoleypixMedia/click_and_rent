"use server";

/**
 * Admin equipment unit tracking: register a physical unit by serial number,
 * correct its serial, and change its lifecycle status.
 *
 * All actions run behind `requireAdmin` and call the database RPCs through
 * the service-role client. The RPCs write the unit row and the lifecycle
 * event atomically (a trigger appends the event) and keep
 * `equipment.stock` equal to the number of available units.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUnitStatus, type UnitStatus } from "@/lib/equipment/units";

export type UnitState =
  | {
      error: null;
      data: {
        id: string;
        equipmentId: string;
        serialNumber: string;
        status: UnitStatus;
      };
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

const SERIAL_REQUIRED = "Serial number is required.";
const SERIAL_TOO_LONG = "Serial number must be 100 characters or fewer.";
const SERIAL_IN_USE = "That serial number is already in use.";
const NOTE_TOO_LONG = "Note must be 500 characters or fewer.";
const STATUS_INVALID = "Choose a valid status.";

type RpcUnit = {
  id: string;
  equipment_id: string;
  serial_number: string;
  status: UnitStatus;
};

function rpcErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    return String((error as { code?: unknown }).code ?? "");
  }
  return "";
}

function rpcErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function isDuplicateSerialError(code: string, message: string): boolean {
  return (
    code === "23505" ||
    message.includes("equipment_units_serial_number_key") ||
    (message.includes("duplicate key") && message.includes("serial_number"))
  );
}

type UnitSuccess = Extract<UnitState, { error: null }>;

function toUnitData(row: RpcUnit): UnitSuccess {
  return {
    error: null,
    data: {
      id: row.id,
      equipmentId: row.equipment_id,
      serialNumber: row.serial_number,
      status: row.status,
    },
  };
}

export async function registerEquipmentUnit(
  _prevState: UnitState | null,
  formData: FormData,
): Promise<UnitState> {
  const admin = await requireAdmin();

  const equipmentId = ((formData.get("equipmentId") as string) ?? "").trim();
  const serialNumber = ((formData.get("serialNumber") as string) ?? "").trim();

  const errors: Record<string, string> = {};
  if (!equipmentId) {
    errors.equipmentId = "Equipment is required.";
  }
  if (!serialNumber) {
    errors.serialNumber = SERIAL_REQUIRED;
  } else if (serialNumber.length > 100) {
    errors.serialNumber = SERIAL_TOO_LONG;
  }

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment units are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service.rpc("register_equipment_unit", {
    p_equipment_id: equipmentId,
    p_serial_number: serialNumber,
    p_actor_id: admin.id,
    p_actor_name: admin.fullName,
  });

  if (error || !data) {
    const code = rpcErrorCode(error);
    const message = rpcErrorMessage(error);

    if (isDuplicateSerialError(code, message)) {
      return {
        error: SERIAL_IN_USE,
        data: null,
        fieldErrors: { serialNumber: SERIAL_IN_USE },
      };
    }

    if (message.includes("Serial number is required.")) {
      return {
        error: SERIAL_REQUIRED,
        data: null,
        fieldErrors: { serialNumber: SERIAL_REQUIRED },
      };
    }

    if (message.includes("Serial number must be 100 characters or fewer.")) {
      return {
        error: SERIAL_TOO_LONG,
        data: null,
        fieldErrors: { serialNumber: SERIAL_TOO_LONG },
      };
    }

    if (code === "23503") {
      return {
        error: "That equipment record no longer exists.",
        data: null,
      };
    }

    return {
      error: "Unable to register the unit. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return toUnitData(data as RpcUnit);
}

export async function updateEquipmentUnitSerial(
  _prevState: UnitState | null,
  formData: FormData,
): Promise<UnitState> {
  await requireAdmin();

  const unitId = ((formData.get("unitId") as string) ?? "").trim();
  const serialNumber = ((formData.get("serialNumber") as string) ?? "").trim();

  const errors: Record<string, string> = {};
  if (!unitId) {
    errors.unitId = "Unit is required.";
  }
  if (!serialNumber) {
    errors.serialNumber = SERIAL_REQUIRED;
  } else if (serialNumber.length > 100) {
    errors.serialNumber = SERIAL_TOO_LONG;
  }

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment units are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service.rpc("update_equipment_unit_serial", {
    p_unit_id: unitId,
    p_serial_number: serialNumber,
  });

  if (error || !data) {
    const code = rpcErrorCode(error);
    const message = rpcErrorMessage(error);

    if (isDuplicateSerialError(code, message)) {
      return {
        error: SERIAL_IN_USE,
        data: null,
        fieldErrors: { serialNumber: SERIAL_IN_USE },
      };
    }

    if (message.includes("Serial number is required.")) {
      return {
        error: SERIAL_REQUIRED,
        data: null,
        fieldErrors: { serialNumber: SERIAL_REQUIRED },
      };
    }

    if (message.includes("Serial number must be 100 characters or fewer.")) {
      return {
        error: SERIAL_TOO_LONG,
        data: null,
        fieldErrors: { serialNumber: SERIAL_TOO_LONG },
      };
    }

    if (message.includes("Unit not found.")) {
      return {
        error: "That unit no longer exists.",
        data: null,
      };
    }

    return {
      error: "Unable to update the serial number. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return toUnitData(data as RpcUnit);
}

export async function changeEquipmentUnitStatus(
  _prevState: UnitState | null,
  formData: FormData,
): Promise<UnitState> {
  const admin = await requireAdmin();

  const unitId = ((formData.get("unitId") as string) ?? "").trim();
  // Quick-mark buttons submit `quickStatus` alongside the dropdown's `status`;
  // the explicit button wins when it is present.
  const quickStatus = ((formData.get("quickStatus") as string) ?? "").trim();
  const dropdownStatus = ((formData.get("status") as string) ?? "").trim();
  const status = quickStatus || dropdownStatus;
  const note = ((formData.get("note") as string) ?? "").trim();

  const errors: Record<string, string> = {};
  if (!unitId) {
    errors.unitId = "Unit is required.";
  }
  if (!isUnitStatus(status)) {
    errors.status = STATUS_INVALID;
  }
  if (note.length > 500) {
    errors.note = NOTE_TOO_LONG;
  }

  if (Object.keys(errors).length > 0) {
    return {
      error: "Please fix the fields marked below and try again.",
      data: null,
      fieldErrors: errors,
    };
  }

  let service;
  try {
    service = createAdminClient();
  } catch {
    return {
      error: "Equipment units are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service.rpc("change_equipment_unit_status", {
    p_unit_id: unitId,
    p_status: status,
    p_note: note || null,
    p_actor_id: admin.id,
    p_actor_name: admin.fullName,
  });

  if (error || !data) {
    const message = rpcErrorMessage(error);

    if (message.includes("Status is unchanged.")) {
      return {
        error: "The unit is already in that status.",
        data: null,
        fieldErrors: { status: "The unit is already in that status." },
      };
    }

    if (message.includes("Unit not found.")) {
      return {
        error: "That unit no longer exists.",
        data: null,
      };
    }

    if (message.includes("Invalid unit status.")) {
      return {
        error: STATUS_INVALID,
        data: null,
        fieldErrors: { status: STATUS_INVALID },
      };
    }

    if (message.includes("Note must be 500 characters or fewer.")) {
      return {
        error: NOTE_TOO_LONG,
        data: null,
        fieldErrors: { note: NOTE_TOO_LONG },
      };
    }

    return {
      error: "Unable to update the unit status. Please try again.",
      data: null,
    };
  }

  revalidatePath("/admin/equipment");

  return toUnitData(data as RpcUnit);
}
