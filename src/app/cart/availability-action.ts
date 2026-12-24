"use server";

/**
 * Server-side validation of the whole booking cart selection.
 *
 * The browser sends only equipment ids, dates, and quantities. This action
 * parses them, confirms the caller is signed in, narrows to visible (not
 * archived) equipment, and asks the aggregate-only `equipment_availability`
 * RPC for every line window plus every shared segment of overlapping lines.
 * Customers never receive reservation rows.
 */
import {
  CART_AVAILABILITY_ERRORS,
  overlapQuantityUnavailableError,
  parseCartAvailabilityInput,
  planCartAvailability,
  type CartAvailabilityLineWindow,
  type CartAvailabilityPlan,
  type CartAvailabilityRequest,
  type CartAvailabilityResult,
  type CartLineAvailabilityResult,
  type ParsedCartAvailabilityLine,
} from "@/lib/cart/availability";
import { CART_LINE_ERRORS, quantityUnavailableError } from "@/lib/cart/cart";
import {
  parseAvailabilityCounts,
  type AvailabilityCounts,
} from "@/lib/equipment/availability";
import { createClient } from "@/lib/supabase/server";

type AvailableLine = Extract<ParsedCartAvailabilityLine, { ok: true }>;

type AvailabilityQueryOutcome =
  | { ok: true; counts: AvailabilityCounts }
  | { ok: false; permission: boolean };

function rpcErrorField(error: unknown, field: "code" | "message"): string {
  if (error && typeof error === "object" && field in error) {
    return String((error as Record<string, unknown>)[field] ?? "");
  }
  return "";
}

function isPermissionError(error: unknown): boolean {
  return (
    rpcErrorField(error, "code") === "42501" ||
    rpcErrorField(error, "message").toLowerCase().includes("permission denied")
  );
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
    return {
      status: "invalid",
      lines: results as CartLineAvailabilityResult[],
    };
  }

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
  }

  let hasSession = false;
  try {
    const { data } = await supabase.auth.getClaims();
    hasSession = Boolean(data?.claims?.sub);
  } catch {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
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
      .in("id", equipmentIds);
    if (error) {
      return {
        status: "unavailable",
        error: CART_AVAILABILITY_ERRORS.unavailable,
      };
    }
    visibleEquipment = data;
  } catch {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
  }

  if (!Array.isArray(visibleEquipment)) {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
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

  const planLines: CartAvailabilityLineWindow[] = [];
  for (const line of pending) {
    if (!visibleIds.has(line.equipmentId)) {
      results[line.index] = {
        ok: false,
        error: CART_LINE_ERRORS.lineMissing,
      };
      continue;
    }
    planLines.push({
      index: line.index,
      equipmentId: line.equipmentId,
      from: line.from,
      to: line.to,
      quantity: line.quantity,
    });
  }

  if (planLines.length === 0) {
    return {
      status: "invalid",
      lines: results as CartLineAvailabilityResult[],
    };
  }

  const plan: CartAvailabilityPlan = planCartAvailability(planLines);

  let outcomes: AvailabilityQueryOutcome[];
  try {
    outcomes = await Promise.all(
      plan.queries.map(async (query): Promise<AvailabilityQueryOutcome> => {
        const { data, error } = await supabase.rpc("equipment_availability", {
          p_equipment_id: query.equipmentId,
          p_reserved_from: query.from,
          p_reserved_to: query.to,
        });
        if (error) {
          return { ok: false, permission: isPermissionError(error) };
        }
        const counts = parseAvailabilityCounts(data);
        return counts
          ? { ok: true, counts }
          : { ok: false, permission: false };
      }),
    );
  } catch {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
  }

  if (outcomes.some((outcome) => !outcome.ok && outcome.permission)) {
    return { status: "signIn", error: CART_AVAILABILITY_ERRORS.signIn };
  }
  if (outcomes.some((outcome) => !outcome.ok)) {
    return {
      status: "unavailable",
      error: CART_AVAILABILITY_ERRORS.unavailable,
    };
  }

  const countsByKey = new Map<string, AvailabilityCounts>();
  plan.queries.forEach((query, index) => {
    const outcome = outcomes[index];
    if (outcome && outcome.ok) {
      countsByKey.set(query.key, outcome.counts);
    }
  });

  const linesByIndex = new Map<number, AvailableLine>();
  for (const line of pending) linesByIndex.set(line.index, line);

  for (const lineQuery of plan.lineQueries) {
    const line = linesByIndex.get(lineQuery.lineIndex);
    const counts = countsByKey.get(lineQuery.queryKey);
    if (!line || !counts) {
      return {
        status: "unavailable",
        error: CART_AVAILABILITY_ERRORS.unavailable,
      };
    }

    results[line.index] =
      line.quantity > counts.available
        ? { ok: false, error: quantityUnavailableError(counts.available) }
        : { ok: true, available: counts.available, total: counts.total };
  }

  for (const segment of plan.segmentChecks) {
    const counts = countsByKey.get(segment.queryKey);
    if (!counts) {
      return {
        status: "unavailable",
        error: CART_AVAILABILITY_ERRORS.unavailable,
      };
    }
    if (segment.demand <= counts.available) continue;

    const message = overlapQuantityUnavailableError(counts.available);
    for (const lineIndex of segment.lineIndexes) {
      const existing = results[lineIndex];
      if (existing && !existing.ok) continue;
      results[lineIndex] = { ok: false, error: message };
    }
  }

  const finalLines = results.map(
    (result): CartLineAvailabilityResult =>
      result ?? { ok: false, error: CART_AVAILABILITY_ERRORS.unavailable },
  );

  return {
    status: finalLines.every((line) => line.ok) ? "valid" : "invalid",
    lines: finalLines,
  };
}
