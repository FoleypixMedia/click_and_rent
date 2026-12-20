import { describe, expect, it } from "vitest";
import {
  AVAILABILITY_DATE_ERRORS,
  formatAvailabilityCounts,
  formatSelectedDates,
  parseAvailabilityDates,
} from "@/lib/equipment/availability";

describe("parseAvailabilityDates", () => {
  it("maps inclusive selected dates to a half-open Asia/Manila range", () => {
    expect(parseAvailabilityDates("2030-01-10", "2030-01-10")).toEqual({
      ok: true,
      from: "2030-01-09T16:00:00.000Z",
      to: "2030-01-10T16:00:00.000Z",
      days: 1,
    });

    expect(parseAvailabilityDates("2030-01-10", "2030-01-12")).toEqual({
      ok: true,
      from: "2030-01-09T16:00:00.000Z",
      to: "2030-01-12T16:00:00.000Z",
      days: 3,
    });

    expect(parseAvailabilityDates("2030-01-31", "2030-02-02")).toEqual({
      ok: true,
      from: "2030-01-30T16:00:00.000Z",
      to: "2030-02-02T16:00:00.000Z",
      days: 3,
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

describe("formatAvailabilityCounts", () => {
  it("formats availability counts for the badge and status card", () => {
    expect(formatAvailabilityCounts(0, 0)).toBe("No units registered");
    expect(formatAvailabilityCounts(1, 1)).toBe("1 of 1 item available");
    expect(formatAvailabilityCounts(2, 5)).toBe("2 of 5 items available");
    expect(formatAvailabilityCounts(0, 4)).toBe("0 of 4 items available");
  });
});
