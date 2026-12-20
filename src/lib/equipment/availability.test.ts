import { describe, expect, it } from "vitest";
import {
  AVAILABILITY_DATE_ERRORS,
  describeAvailability,
  formatAvailabilityCounts,
  formatSelectedDates,
  manilaCalendarDate,
  parseAvailabilityCounts,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";

describe("parseAvailabilityDates", () => {
  it("maps inclusive selected dates to a half-open Asia/Manila range", () => {
    expect(parseAvailabilityDates("2030-01-10", "2030-01-10")).toEqual({
      ok: true,
      from: "2030-01-09T16:00:00.000Z",
      to: "2030-01-10T16:00:00.000Z",
    });

    expect(parseAvailabilityDates("2030-01-10", "2030-01-12")).toEqual({
      ok: true,
      from: "2030-01-09T16:00:00.000Z",
      to: "2030-01-12T16:00:00.000Z",
    });

    expect(parseAvailabilityDates("2030-01-31", "2030-02-02")).toEqual({
      ok: true,
      from: "2030-01-30T16:00:00.000Z",
      to: "2030-02-02T16:00:00.000Z",
    });
  });

  it("rejects missing, malformed, impossible, or reversed dates", () => {
    expect(parseAvailabilityDates("", "2030-01-10")).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.startRequired,
    });
    expect(parseAvailabilityDates("2030-01-10", "")).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.endRequired,
    });
    expect(parseAvailabilityDates("2030-02-30", "2030-03-01")).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.startInvalid,
    });
    expect(parseAvailabilityDates("2030-01-10", "not-a-date")).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.endInvalid,
    });
    expect(parseAvailabilityDates("2030-01-12", "2030-01-10")).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.endBeforeStart,
    });
    expect(
      parseAvailabilityDates("2030-01-09", "2030-01-12", "2030-01-10"),
    ).toEqual({
      ok: false,
      error: AVAILABILITY_DATE_ERRORS.startInPast,
    });
  });
});

describe("manilaCalendarDate", () => {
  it("uses the Asia/Manila calendar day, not the UTC day", () => {
    expect(manilaCalendarDate(new Date("2030-01-09T15:59:59.999Z"))).toBe(
      "2030-01-09",
    );
    expect(manilaCalendarDate(new Date("2030-01-09T16:00:00.000Z"))).toBe(
      "2030-01-10",
    );
  });
});

describe("formatSelectedDates", () => {
  it("formats same-day, same-month, cross-month, and cross-year ranges", () => {
    expect(formatSelectedDates("2030-01-10", "2030-01-10")).toBe(
      "Jan 10, 2030",
    );
    expect(formatSelectedDates("2030-01-10", "2030-01-12")).toBe(
      "Jan 10–12, 2030",
    );
    expect(formatSelectedDates("2030-01-30", "2030-02-02")).toBe(
      "Jan 30 – Feb 2, 2030",
    );
    expect(formatSelectedDates("2030-12-30", "2031-01-02")).toBe(
      "Dec 30, 2030 – Jan 2, 2031",
    );
  });

  it("returns null when either date or the ordering is invalid", () => {
    expect(formatSelectedDates("", "2030-01-10")).toBeNull();
    expect(formatSelectedDates("2030-01-12", "2030-01-10")).toBeNull();
    expect(formatSelectedDates("2030-02-30", "2030-03-01")).toBeNull();
  });
});

describe("parseAvailabilityCounts", () => {
  it("accepts valid non-negative integer counts", () => {
    expect(parseAvailabilityCounts({ available: 0, total: 0 })).toEqual({
      available: 0,
      total: 0,
    });
    expect(parseAvailabilityCounts({ available: 2, total: 4 })).toEqual({
      available: 2,
      total: 4,
    });
  });

  it("rejects malformed or impossible payloads", () => {
    expect(parseAvailabilityCounts(null)).toBeNull();
    expect(parseAvailabilityCounts({ available: "2", total: 4 })).toBeNull();
    expect(parseAvailabilityCounts({ available: 1.5, total: 4 })).toBeNull();
    expect(parseAvailabilityCounts({ available: -1, total: 4 })).toBeNull();
    expect(parseAvailabilityCounts({ available: 5, total: 4 })).toBeNull();
    expect(parseAvailabilityCounts({ available: 1 })).toBeNull();
  });
});

describe("formatAvailabilityCounts", () => {
  it("formats availability counts using equipment-unit vocabulary", () => {
    expect(formatAvailabilityCounts(0, 0)).toBe("No units registered");
    expect(formatAvailabilityCounts(1, 1)).toBe("1 of 1 unit available");
    expect(formatAvailabilityCounts(2, 5)).toBe("2 of 5 units available");
    expect(formatAvailabilityCounts(0, 4)).toBe("0 of 4 units available");
  });
});

describe("describeAvailability", () => {
  const unitCounts = { available: 3, total: 4 };

  it("shows current stock before dates are selected", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "",
        endDate: "",
        state: { status: "idle" },
      }),
    ).toMatchObject({
      badgeLabel: "3 Available",
      badgeTone: "positive",
      statusLabel: "Status",
      statusValue: "3 of 4 units available",
      messageIsError: false,
      markDatesInvalid: false,
    });
  });

  it("prompts for the missing date without invalidating inputs", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "",
        state: { status: "incomplete" },
      }),
    ).toMatchObject({
      message: "Choose an end date to check availability.",
      messageIsError: false,
      markDatesInvalid: false,
    });

    expect(
      describeAvailability({
        unitCounts,
        startDate: "",
        endDate: "2030-01-12",
        state: { status: "incomplete" },
      }),
    ).toMatchObject({
      message: "Choose a start date to check availability.",
    });
  });

  it("shows a neutral checking state instead of stale stock counts", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        state: { status: "checking" },
      }),
    ).toMatchObject({
      badgeLabel: "Checking dates…",
      badgeTone: "neutral",
      statusValue: "Checking selected dates…",
      message: "Checking availability for Jan 10–12, 2030…",
    });
  });

  it("shows date-specific counts when the check succeeds", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        state: { status: "ready", counts: { available: 1, total: 4 } },
      }),
    ).toMatchObject({
      badgeLabel: "1 Available",
      badgeTone: "positive",
      statusLabel: "Availability · Jan 10–12, 2030",
      statusValue: "1 of 4 units available",
      message: "1 of 4 units available for Jan 10–12, 2030.",
      messageIsError: false,
    });
  });

  it("marks zero date-specific availability without calling it out of stock", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        state: { status: "ready", counts: { available: 0, total: 4 } },
      }),
    ).toMatchObject({
      badgeLabel: "Unavailable for dates",
      badgeTone: "neutral",
      statusValue: "0 of 4 units available",
      buttonTitle: "Unavailable for selected dates",
    });
  });

  it("does not present stock counts as date-specific when validation fails", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-12",
        endDate: "2030-01-10",
        state: {
          status: "failed",
          failure: {
            reason: "validation",
            error: "End date must be on or after the start date.",
          },
        },
      }),
    ).toMatchObject({
      badgeLabel: "Invalid dates",
      badgeTone: "neutral",
      statusValue: "Invalid date range",
      message: "End date must be on or after the start date.",
      messageIsError: true,
      markDatesInvalid: true,
      showSignInLink: false,
    });
  });

  it("shows a sign-in link for anonymous callers", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        state: {
          status: "failed",
          failure: {
            reason: "signIn",
            error: "Sign in to check availability for your dates.",
          },
        },
      }),
    ).toMatchObject({
      badgeLabel: "Sign in for dates",
      badgeTone: "neutral",
      statusValue: "Sign in required",
      messageIsError: true,
      markDatesInvalid: false,
      showSignInLink: true,
    });
  });

  it("uses a neutral unavailable state for service errors", () => {
    expect(
      describeAvailability({
        unitCounts,
        startDate: "2030-01-10",
        endDate: "2030-01-12",
        state: {
          status: "failed",
          failure: {
            reason: "unavailable",
            error: "Availability is temporarily unavailable. Please try again.",
          },
        },
      }),
    ).toMatchObject({
      badgeLabel: "Availability unavailable",
      badgeTone: "neutral",
      statusValue: "Unavailable",
      messageIsError: true,
      markDatesInvalid: false,
      showSignInLink: false,
    });
  });
});
