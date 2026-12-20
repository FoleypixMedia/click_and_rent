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
  parseAvailabilityDates,
  type AvailabilityCheckResult,
} from "@/lib/equipment/availability";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function isPermissionError(error: unknown): boolean {
  return (
    rpcErrorCode(error) === "42501" ||
    rpcErrorMessage(error).toLowerCase().includes("permission denied")
  );
}

function parseCounts(
  data: unknown,
): { available: number; total: number } | null {
  if (!data || typeof data !== "object") return null;

  const payload = data as { available?: unknown; total?: unknown };
  const { available, total } = payload;

  if (
    typeof available !== "number" ||
    typeof total !== "number" ||
    !Number.isInteger(available) ||
    !Number.isInteger(total) ||
    available < 0 ||
    total < 0 ||
    available > total
  ) {
    return null;
  }

  return { available, total };
}

export async function fetchEquipmentAvailability(input: {
  equipmentId: string;
  startDate: string;
  endDate: string;
}): Promise<AvailabilityCheckResult> {
  const equipmentId =
    typeof input?.equipmentId === "string" ? input.equipmentId.trim() : "";
  if (!UUID_PATTERN.test(equipmentId)) {
    return { ok: false, error: AVAILABILITY_CHECK_ERRORS.invalidEquipment };
  }

  const startDate = typeof input?.startDate === "string" ? input.startDate : "";
  const endDate = typeof input?.endDate === "string" ? input.endDate : "";
  const range = parseAvailabilityDates(startDate, endDate);
  if (!range.ok) {
    return { ok: false, error: range.error };
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false, error: AVAILABILITY_CHECK_ERRORS.unavailable };
  }

  const { data, error } = await supabase.rpc("equipment_availability", {
    p_equipment_id: equipmentId,
    p_reserved_from: range.from,
    p_reserved_to: range.to,
  });

  if (error) {
    return {
      ok: false,
      error: isPermissionError(error)
        ? AVAILABILITY_CHECK_ERRORS.signIn
        : AVAILABILITY_CHECK_ERRORS.unavailable,
    };
  }

  const counts = parseCounts(data);
  if (!counts) {
    return { ok: false, error: AVAILABILITY_CHECK_ERRORS.unavailable };
  }

  return {
    ok: true,
    ...counts,
    from: range.from,
    to: range.to,
    days: range.days,
  };
}
