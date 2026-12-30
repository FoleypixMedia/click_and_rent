/** Formatting helpers for media service packages. */

/**
 * Package prices are stored with at most two decimal places, so show cents
 * when present instead of rounding them away.
 */
export function formatPackagePrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
