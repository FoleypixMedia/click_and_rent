/**
 * Pure date-range helpers for equipment availability on the detail page.
 *
 * UI dates are inclusive calendar days in Asia/Manila (UTC+8, no DST). The
 * database RPC expects a half-open `[from, to)` range of absolute timestamps,
 * so an end date includes the whole end day and converts to the next Manila
 * midnight.
 */

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const AVAILABILITY_DATE_ERRORS = {
  startRequired: "Choose a start date.",
  endRequired: "Choose an end date.",
  startInvalid: "Choose a valid start date.",
  endInvalid: "Choose a valid end date.",
  endBeforeStart: "End date must be on or after the start date.",
} as const;

export type AvailabilityCheckResult =
  | {
      ok: true;
      available: number;
      total: number;
      from: string;
      to: string;
      days: number;
    }
  | {
      ok: false;
      error: string;
    };

export const AVAILABILITY_CHECK_ERRORS = {
  invalidEquipment: "Equipment not found.",
  signIn: "Sign in to check availability for your dates.",
  unavailable: "Availability is temporarily unavailable. Please try again.",
} as const;

export type AvailabilityDateRange =
  | {
      ok: true;
      /** Inclusive start of the selected dates, as a Manila midnight timestamp. */
      from: string;
      /** Exclusive end (the Manila midnight after the selected end date). */
      to: string;
      /** Number of inclusive rental days selected. */
      days: number;
    }
  | {
      ok: false;
      error: string;
    };

/** Parses YYYY-MM-DD as a real calendar date, returning its UTC midnight ms. */
function parseCivilDate(value: string): number | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.getTime();
}

/** Converts inclusive UI dates into a half-open Asia/Manila timestamp range. */
export function parseAvailabilityDates(
  startDate: string,
  endDate: string,
): AvailabilityDateRange {
  if (!startDate) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.startRequired };
  }

  const start = parseCivilDate(startDate);
  if (start === null) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.startInvalid };
  }

  if (!endDate) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.endRequired };
  }

  const end = parseCivilDate(endDate);
  if (end === null) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.endInvalid };
  }

  if (end < start) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.endBeforeStart };
  }

  return {
    ok: true,
    from: new Date(start - MANILA_OFFSET_MS).toISOString(),
    to: new Date(end + DAY_MS - MANILA_OFFSET_MS).toISOString(),
    days: Math.round((end - start) / DAY_MS) + 1,
  };
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Human-readable inclusive date label, or null for invalid/reversed dates. */
export function formatSelectedDates(
  startDate: string,
  endDate: string,
): string | null {
  const start = parseCivilDate(startDate);
  const end = parseCivilDate(endDate);
  if (start === null || end === null || end < start) return null;

  const s = new Date(start);
  const e = new Date(end);
  const startMonth = MONTH_NAMES[s.getUTCMonth()];
  const endMonth = MONTH_NAMES[e.getUTCMonth()];
  const startDay = s.getUTCDate();
  const endDay = e.getUTCDate();
  const startYear = s.getUTCFullYear();
  const endYear = e.getUTCFullYear();

  if (start === end) {
    return `${startMonth} ${startDay}, ${startYear}`;
  }

  if (startYear === endYear) {
    if (startMonth === endMonth) {
      return `${startMonth} ${startDay}–${endDay}, ${startYear}`;
    }
    return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${startYear}`;
  }

  return `${startMonth} ${startDay}, ${startYear} – ${endMonth} ${endDay}, ${endYear}`;
}

/** Availability summary copy shared by the detail badge and status card. */
export function formatAvailabilityCounts(
  available: number,
  total: number,
): string {
  if (total === 0) return "No units registered";
  const itemLabel = total === 1 ? "item" : "items";
  return `${available} of ${total} ${itemLabel} available`;
}
