/**
 * Pure date-range and view helpers for equipment availability on the detail
 * page.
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
  startInPast: "Start date cannot be in the past.",
} as const;

export const AVAILABILITY_CHECK_ERRORS = {
  invalidEquipment: "Equipment not found.",
  signIn: "Sign in to check availability for your dates.",
  unavailable: "Availability is temporarily unavailable. Please try again.",
} as const;

export type AvailabilityCounts = {
  available: number;
  total: number;
};

export type AvailabilityFailureReason = "validation" | "signIn" | "unavailable";

export type AvailabilityFailure = {
  reason: AvailabilityFailureReason;
  error: string;
};

export type AvailabilityCheckResult =
  | ({ ok: true } & AvailabilityCounts)
  | ({ ok: false } & AvailabilityFailure);

export type AvailabilityUiState =
  | { status: "idle" }
  | { status: "incomplete" }
  | { status: "checking" }
  | { status: "ready"; counts: AvailabilityCounts }
  | { status: "failed"; failure: AvailabilityFailure };

export type AvailabilityViewModel = {
  badgeLabel: string;
  badgeTone: "positive" | "neutral";
  statusLabel: string;
  statusValue: string;
  message: string;
  messageIsError: boolean;
  showSignInLink: boolean;
  markDatesInvalid: boolean;
  buttonTitle: string;
};

export type AvailabilityDateRange =
  | {
      ok: true;
      /** Inclusive start of the selected dates, as a Manila midnight timestamp. */
      from: string;
      /** Exclusive end (the Manila midnight after the selected end date). */
      to: string;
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

/** UTC instant of Manila midnight for a civil date's UTC-midnight ms. */
function manilaMidnightUtcMs(civilDateMs: number): number {
  return civilDateMs - MANILA_OFFSET_MS;
}

/** Current calendar date in Asia/Manila as YYYY-MM-DD. */
export function manilaCalendarDate(now: Date = new Date()): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Converts inclusive UI dates into a half-open Asia/Manila timestamp range. */
export function parseAvailabilityDates(
  startDate: string,
  endDate: string,
  minDate: string = manilaCalendarDate(),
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

  const min = parseCivilDate(minDate);
  if (min !== null && start < min) {
    return { ok: false, error: AVAILABILITY_DATE_ERRORS.startInPast };
  }

  return {
    ok: true,
    from: new Date(manilaMidnightUtcMs(start)).toISOString(),
    to: new Date(manilaMidnightUtcMs(end + DAY_MS)).toISOString(),
  };
}

/**
 * Inclusive number of rental days for two valid civil dates, or null when
 * either date is malformed or the range is reversed.
 */
export function countInclusiveDays(
  startDate: string,
  endDate: string,
): number | null {
  const start = parseCivilDate(startDate);
  const end = parseCivilDate(endDate);
  if (start === null || end === null || end < start) return null;
  return (end - start) / DAY_MS + 1;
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

/** Validates an availability-count RPC payload before it reaches the UI. */
export function parseAvailabilityCounts(
  data: unknown,
): AvailabilityCounts | null {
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

/** Availability summary copy shared by the detail badge and status card. */
export function formatAvailabilityCounts(
  available: number,
  total: number,
): string {
  if (total === 0) return "No units registered";
  const unitLabel = total === 1 ? "unit" : "units";
  return `${available} of ${total} ${unitLabel} available`;
}

/**
 * Derives the badge, status card, date-picker message, and cart tooltip from
 * the selected dates and current availability-check state in one place.
 */
export function describeAvailability({
  unitCounts,
  startDate,
  endDate,
  state,
}: {
  unitCounts: AvailabilityCounts;
  startDate: string;
  endDate: string;
  state: AvailabilityUiState;
}): AvailabilityViewModel {
  const selectedDatesLabel = formatSelectedDates(startDate, endDate);
  const hasAvailableUnits = unitCounts.available > 0;
  const currentAvailability = {
    badgeLabel: hasAvailableUnits
      ? `${unitCounts.available} Available`
      : "Out of stock",
    badgeTone: hasAvailableUnits ? ("positive" as const) : ("neutral" as const),
    statusLabel: "Status",
    statusValue: formatAvailabilityCounts(unitCounts.available, unitCounts.total),
  };

  if (state.status === "idle") {
    return {
      ...currentAvailability,
      message: "Choose rental dates to check availability for that window.",
      messageIsError: false,
      showSignInLink: false,
      markDatesInvalid: false,
      buttonTitle: hasAvailableUnits
        ? "Choose rental dates to add to cart"
        : "Out of stock",
    };
  }

  if (state.status === "incomplete") {
    const message = startDate
      ? "Choose an end date to check availability."
      : "Choose a start date to check availability.";

    return {
      ...currentAvailability,
      message,
      messageIsError: false,
      showSignInLink: false,
      markDatesInvalid: false,
      buttonTitle: hasAvailableUnits
        ? "Choose rental dates to add to cart"
        : "Out of stock",
    };
  }

  if (state.status === "checking") {
    return {
      badgeLabel: "Checking dates…",
      badgeTone: "neutral",
      statusLabel: "Availability",
      statusValue: "Checking selected dates…",
      message: selectedDatesLabel
        ? `Checking availability for ${selectedDatesLabel}…`
        : "Checking availability…",
      messageIsError: false,
      showSignInLink: false,
      markDatesInvalid: false,
      buttonTitle: "Checking availability for selected dates",
    };
  }

  if (state.status === "ready") {
    const isAvailable = state.counts.available > 0;
    const summary = formatAvailabilityCounts(
      state.counts.available,
      state.counts.total,
    );

    return {
      badgeLabel: isAvailable
        ? `${state.counts.available} Available`
        : "Unavailable for dates",
      badgeTone: isAvailable ? "positive" : "neutral",
      statusLabel: selectedDatesLabel
        ? `Availability · ${selectedDatesLabel}`
        : "Availability for selected dates",
      statusValue: summary,
      message: selectedDatesLabel
        ? `${summary} for ${selectedDatesLabel}.`
        : `${summary}.`,
      messageIsError: false,
      showSignInLink: false,
      markDatesInvalid: false,
      buttonTitle: isAvailable ? "Add to cart" : "Unavailable for selected dates",
    };
  }

  const { reason, error } = state.failure;

  if (reason === "signIn") {
    return {
      badgeLabel: "Sign in for dates",
      badgeTone: "neutral",
      statusLabel: "Availability",
      statusValue: "Sign in required",
      message: error,
      messageIsError: true,
      showSignInLink: true,
      markDatesInvalid: false,
      buttonTitle: "Sign in to check availability",
    };
  }

  if (reason === "validation") {
    return {
      badgeLabel: "Invalid dates",
      badgeTone: "neutral",
      statusLabel: "Availability",
      statusValue: "Invalid date range",
      message: error,
      messageIsError: true,
      showSignInLink: false,
      markDatesInvalid: true,
      buttonTitle: "Invalid rental dates",
    };
  }

  return {
    badgeLabel: "Availability unavailable",
    badgeTone: "neutral",
    statusLabel: "Availability",
    statusValue: "Unavailable",
    message: error,
    messageIsError: true,
    showSignInLink: false,
    markDatesInvalid: false,
    buttonTitle: "Availability unavailable",
  };
}
