/** Shared formatting for the equipment surfaces (admin + catalogue). */

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Date + time in Philippine time. Locale and timezone are pinned so server
 * and client renders match during hydration.
 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  })
    .format(date)
    // Some ICU versions use a narrow no-break space before AM/PM; normalize
    // it so server and client renders are byte-identical.
    .replace(/[\u00a0\u202f]/g, " ");
}
