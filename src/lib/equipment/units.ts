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
