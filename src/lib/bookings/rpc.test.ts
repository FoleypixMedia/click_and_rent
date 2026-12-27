import { describe, expect, it } from "vitest";
import {
  parseSubmissionBookingReference,
  parseTransitionRpcOutcome,
} from "@/lib/bookings/rpc";

const RENTAL_ID = "33333333-3333-4333-8333-333333333333";
const REFERENCE = "CR-AB12-CD34";

function bookingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: RENTAL_ID,
    reference: REFERENCE,
    status: "confirmed",
    payment_status: "unpaid",
    hold_expires_at: null,
    submission_key: "ignored",
    created_at: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

describe("parseSubmissionBookingReference", () => {
  it("returns the reference from a valid submission payload", () => {
    expect(
      parseSubmissionBookingReference({
        id: RENTAL_ID,
        reference: REFERENCE,
        rental_items: [],
      }),
    ).toBe(REFERENCE);
  });

  it("rejects malformed payloads", () => {
    expect(parseSubmissionBookingReference(null)).toBeNull();
    expect(parseSubmissionBookingReference([])).toBeNull();
    expect(parseSubmissionBookingReference({ reference: "bad" })).toBeNull();
    expect(
      parseSubmissionBookingReference({ reference: "cr-ab12-cd34" }),
    ).toBeNull();
  });
});

describe("parseTransitionRpcOutcome", () => {
  it("parses a successful transition", () => {
    expect(
      parseTransitionRpcOutcome({ ok: true, booking: bookingRow() }),
    ).toEqual({
      ok: true,
      bookingId: RENTAL_ID,
      reference: REFERENCE,
      status: "confirmed",
    });
  });

  it("parses an expired-before-transition outcome", () => {
    expect(
      parseTransitionRpcOutcome({
        ok: false,
        code: "expired",
        error: "This booking has expired.",
        booking: bookingRow({ status: "expired" }),
      }),
    ).toEqual({
      ok: false,
      code: "expired",
      bookingId: RENTAL_ID,
      reference: REFERENCE,
      status: "expired",
    });
  });

  it("rejects malformed or inconsistent payloads", () => {
    expect(parseTransitionRpcOutcome(null)).toBeNull();
    expect(parseTransitionRpcOutcome({ ok: true })).toBeNull();
    expect(
      parseTransitionRpcOutcome({ ok: true, booking: bookingRow({ id: "" }) }),
    ).toBeNull();
    expect(
      parseTransitionRpcOutcome({
        ok: true,
        booking: bookingRow({ reference: "bad" }),
      }),
    ).toBeNull();
    expect(
      parseTransitionRpcOutcome({
        ok: true,
        booking: bookingRow({ status: "held" }),
      }),
    ).toBeNull();
    expect(
      parseTransitionRpcOutcome({
        ok: false,
        code: "expired",
        booking: bookingRow({ status: "confirmed" }),
      }),
    ).toBeNull();
    expect(
      parseTransitionRpcOutcome({
        ok: false,
        code: "other",
        booking: bookingRow({ status: "expired" }),
      }),
    ).toBeNull();
  });
});
