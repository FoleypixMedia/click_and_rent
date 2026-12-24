"use server";

/**
 * Server-side validation of the whole booking cart selection.
 *
 * The browser sends only equipment ids, dates, and quantities. This action
 * parses them, confirms the caller is signed in, narrows to visible
 * (non-archived) equipment, groups lines by equipment, and delegates the exact
 * unit-assignment check to the customer-safe
 * `equipment_selection_availability` RPC. Customers never receive reservation
 * rows.
 */
import {
  CART_AVAILABILITY_ERRORS,
  parseCartAvailabilityInput,
  parseEquipmentSelectionAvailability,
  type CartAvailabilityRequest,
  type CartAvailabilityResult,
  type CartLineAvailabilityResult,
  type ParsedCartAvailabilityLine,
} from "@/lib/cart/availability";
import { CART_LINE_ERRORS, quantityUnavailableError } from "@/lib/cart/cart";
import { isRpcPermissionError } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

type AvailableLine = Extract<ParsedCartAvailabilityLine, { ok: true }>;

type GroupOutcome =
  | {
      ok: true;
      lines: AvailableLine[];
      result: NonNullable<
        ReturnType<typeof parseEquipmentSelectionAvailability>
      >;
    }
  | { ok: false; permission: boolean };

function unavailableResult(): CartAvailabilityResult {
  return {
    status: "unavailable",
    error: CART_AVAILABILITY_ERRORS.unavailable,
  };
}

function finishResults(
  results: ReadonlyArray<CartLineAvailabilityResult | null>,
): CartAvailabilityResult {
  const lines = results.map(
    (result): CartLineAvailabilityResult =>
      result ?? { ok: false, error: CART_AVAILABILITY_ERRORS.unavailable },
  );
  return {
    status: lines.every((line) => line.ok) ? "valid" : "invalid",
    lines,
  };
}

export async function checkCartAvailability(
  input: CartAvailabilityRequest,
): Promise<CartAvailabilityResult> {
  const parsed = parseCartAvailabilityInput(input);
  if (!parsed.ok) {
    return { status: "unavailable", error: parsed.error };
  }

  if (parsed.lines.length === 0) {
    return { status: "valid", lines: [] };
  }

  const results: Array<CartLineAvailabilityResult | null> = parsed.lines.map(
    (line) => (line.ok ? null : { ok: false, error: line.error }),
  );

  const pending = parsed.lines.filter((line): line is AvailableLine => line.ok);
  if (pending.length === 0) {
    return finishResults(results);
  }

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return unavailableResult();
  }

  let hasSession = false;
  try {
    const { data } = await supabase.auth.getClaims();
    hasSession = Boolean(data?.claims?.sub);
  } catch {
    return unavailableResult();
  }
  if (!hasSession) {
    return { status: "signIn", error: CART_AVAILABILITY_ERRORS.signIn };
  }

  const equipmentIds = Array.from(
    new Set(pending.map((line) => line.equipmentId)),
  );

  let visibleEquipment: unknown;
  try {
    const { data, error } = await supabase
      .from("equipment")
      .select("id")
      .in("id", equipmentIds)
      .eq("archived", false);
    if (error) return unavailableResult();
    visibleEquipment = data;
  } catch {
    return unavailableResult();
  }

  if (!Array.isArray(visibleEquipment)) {
    return unavailableResult();
  }

  const visibleIds = new Set<string>();
  for (const row of visibleEquipment) {
    if (
      row &&
      typeof row === "object" &&
      typeof (row as { id?: unknown }).id === "string"
    ) {
      visibleIds.add((row as { id: string }).id);
    }
  }

  const groups = new Map<string, AvailableLine[]>();
  for (const line of pending) {
    if (!visibleIds.has(line.equipmentId)) {
      results[line.index] = {
        ok: false,
        error: CART_LINE_ERRORS.lineMissing,
      };
      continue;
    }
    const group = groups.get(line.equipmentId);
    if (group) {
      group.push(line);
    } else {
      groups.set(line.equipmentId, [line]);
    }
  }

  if (groups.size === 0) {
    return finishResults(results);
  }

  let outcomes: GroupOutcome[];
  try {
    outcomes = await Promise.all(
      Array.from(groups.entries()).map(
        async ([equipmentId, groupLines]): Promise<GroupOutcome> => {
          const { data, error } = await supabase.rpc(
            "equipment_selection_availability",
            {
              p_equipment_id: equipmentId,
              p_lines: groupLines.map((line) => ({
                line_index: line.index,
                reserved_from: line.from,
                reserved_to: line.to,
                quantity: line.quantity,
              })),
            },
          );
          if (error) {
            return { ok: false, permission: isRpcPermissionError(error) };
          }
          const parsedResult = parseEquipmentSelectionAvailability(
            data,
            groupLines.map((line) => line.index),
          );
          return parsedResult
            ? { ok: true, lines: groupLines, result: parsedResult }
            : { ok: false, permission: false };
        },
      ),
    );
  } catch {
    return unavailableResult();
  }

  if (outcomes.some((outcome) => !outcome.ok && outcome.permission)) {
    return { status: "signIn", error: CART_AVAILABILITY_ERRORS.signIn };
  }
  if (outcomes.some((outcome) => !outcome.ok)) {
    return unavailableResult();
  }

  for (const outcome of outcomes) {
    if (!outcome.ok) continue;

    const availableByIndex = new Map(
      outcome.result.lines.map((line) => [line.index, line.available]),
    );
    const hasShortLine = outcome.lines.some(
      (line) => (availableByIndex.get(line.index) ?? -1) < line.quantity,
    );

    for (const line of outcome.lines) {
      const available = availableByIndex.get(line.index);
      if (available === undefined) return unavailableResult();

      if (available < line.quantity) {
        results[line.index] = {
          ok: false,
          error: quantityUnavailableError(available),
        };
      } else if (outcome.result.feasible) {
        results[line.index] = {
          ok: true,
          available,
          total: outcome.result.total,
        };
      } else if (!hasShortLine) {
        results[line.index] = {
          ok: false,
          error: CART_AVAILABILITY_ERRORS.jointSelectionUnavailable,
        };
      } else {
        results[line.index] = {
          ok: true,
          available,
          total: outcome.result.total,
        };
      }
    }
  }

  return finishResults(results);
}
