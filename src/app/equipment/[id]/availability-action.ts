"use server";

/**
 * Customer-safe date-specific availability for the equipment detail page.
 *
 * The browser sends the selected calendar dates; this action validates them,
 * converts them to a half-open Asia/Manila timestamp range, and calls the
 * aggregate-only `equipment_availability` RPC through the request's Supabase
 * client. Customers never receive reservation rows.
 */
import {
  AVAILABILITY_CHECK_ERRORS,
  parseAvailabilityCounts,
  parseAvailabilityDates,
  type AvailabilityCheckResult,
} from "@/lib/equipment/availability";
import { isRpcPermissionError } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export async function fetchEquipmentAvailability(input: {
  equipmentId: string;
  startDate: string;
  endDate: string;
}): Promise<AvailabilityCheckResult> {
  const equipmentId =
    typeof input?.equipmentId === "string" ? input.equipmentId.trim() : "";
  if (!isUuid(equipmentId)) {
    return {
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.invalidEquipment,
    };
  }

  const startDate = typeof input?.startDate === "string" ? input.startDate : "";
  const endDate = typeof input?.endDate === "string" ? input.endDate : "";
  const range = parseAvailabilityDates(startDate, endDate);
  if (!range.ok) {
    return { ok: false, reason: "validation", error: range.error };
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return {
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    };
  }

  const { data, error } = await supabase.rpc("equipment_availability", {
    p_equipment_id: equipmentId,
    p_reserved_from: range.from,
    p_reserved_to: range.to,
  });

  if (error) {
    return isRpcPermissionError(error)
      ? {
          ok: false,
          reason: "signIn",
          error: AVAILABILITY_CHECK_ERRORS.signIn,
        }
      : {
          ok: false,
          reason: "unavailable",
          error: AVAILABILITY_CHECK_ERRORS.unavailable,
        };
  }

  const counts = parseAvailabilityCounts(data);
  if (!counts) {
    return {
      ok: false,
      reason: "unavailable",
      error: AVAILABILITY_CHECK_ERRORS.unavailable,
    };
  }

  return { ok: true, ...counts };
}
