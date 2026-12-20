/**
 * Equipment unit lifecycle vocabulary and pure aggregation helpers, shared
 * between the admin server actions and the unit/history surfaces.
 */

export const UNIT_STATUSES = [
  "available",
  "rented",
  "maintenance",
  "damaged",
  "retired",
] as const;

export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const UNAVAILABLE_UNIT_STATUSES = [
  "rented",
  "maintenance",
  "damaged",
  "retired",
] as const;

export type UnavailableUnitStatus =
  (typeof UNAVAILABLE_UNIT_STATUSES)[number];

/** Statuses with a one-click "Mark as ..." action on a unit card. */
export const MARKABLE_UNIT_STATUSES = [
  "maintenance",
  "damaged",
  "retired",
] as const;

export type MarkableUnitStatus = (typeof MARKABLE_UNIT_STATUSES)[number];

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  available: "Available",
  rented: "Rented",
  maintenance: "Maintenance",
  damaged: "Damaged",
  retired: "Retired",
};

export function isUnitStatus(value: string): value is UnitStatus {
  return (UNIT_STATUSES as readonly string[]).includes(value);
}

export type UnitSummary = Record<UnitStatus, number> & { total: number };

export type UnavailableUnitCount = {
  status: UnavailableUnitStatus;
  count: number;
};

/** Count units by status; `total` is every registered unit of the model. */
export function summarizeUnits(
  units: ReadonlyArray<{ status: UnitStatus }>,
): UnitSummary {
  const summary: UnitSummary = {
    total: units.length,
    available: 0,
    rented: 0,
    maintenance: 0,
    damaged: 0,
    retired: 0,
  };

  for (const unit of units) {
    summary[unit.status] += 1;
  }

  return summary;
}

/** Non-zero unavailable counts in display order. */
export function unavailableUnitCounts(
  summary: UnitSummary,
): UnavailableUnitCount[] {
  return UNAVAILABLE_UNIT_STATUSES.filter((status) => summary[status] > 0).map(
    (status) => ({ status, count: summary[status] }),
  );
}

/** Human-readable lifecycle transition for an event row. */
export function describeUnitChange(
  from: UnitStatus | null,
  to: UnitStatus,
): string {
  if (!from) return "Registered";
  return `${UNIT_STATUS_LABELS[from]} → ${UNIT_STATUS_LABELS[to]}`;
}

/** Tailwind classes for a unit status pill (existing theme tokens only). */
export function unitStatusBadgeClass(status: UnitStatus): string {
  switch (status) {
    case "available":
      return "border-accent/40 bg-accent/10 text-accent";
    case "rented":
      return "border-primary/40 bg-primary/10 text-primary";
    case "maintenance":
      return "border-border bg-muted text-foreground";
    case "damaged":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "retired":
      return "border-border bg-background text-muted-foreground";
  }
}
