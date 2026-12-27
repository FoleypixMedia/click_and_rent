"use server";

/**
 * Submit the browser cart as a pending rental booking.
 *
 * The action is the only customer-facing write path for booking creation. It
 * validates the payload, requires a signed-in session, and delegates the
 * atomic booking + held-reservation write to `submit_rental_booking`. The
 * per-attempt idempotency key makes retries return the existing booking.
 */
import { parseSubmissionBookingReference } from "@/lib/bookings/rpc";
import {
  CART_SUBMISSION_ERRORS,
  parseCartSubmissionInput,
  type CartSubmissionRequest,
  type CartSubmissionResult,
} from "@/lib/cart/submission";
import { isRpcPermissionError } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

function rpcMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function unavailableResult(): CartSubmissionResult {
  return {
    status: "unavailable",
    error: CART_SUBMISSION_ERRORS.unavailable,
  };
}

function mapSubmissionError(error: unknown): CartSubmissionResult {
  if (isRpcPermissionError(error)) {
    return { status: "signIn", error: CART_SUBMISSION_ERRORS.signIn };
  }

  const message = rpcMessage(error);
  if (message.includes("Sign in to submit a booking.")) {
    return { status: "signIn", error: CART_SUBMISSION_ERRORS.signIn };
  }
  if (message.includes("Equipment not found or archived.")) {
    return {
      status: "invalid",
      error: CART_SUBMISSION_ERRORS.equipmentUnavailable,
    };
  }
  if (
    message.includes(
      "One or more selected units are no longer available for those dates.",
    )
  ) {
    return {
      status: "invalid",
      error: CART_SUBMISSION_ERRORS.unitsUnavailable,
    };
  }
  if (message.includes("Rental dates cannot be in the past.")) {
    return { status: "invalid", error: CART_SUBMISSION_ERRORS.datesInPast };
  }
  if (
    message.includes("Selection lines must be a JSON array.") ||
    message.includes("Selection must include between 1 and 50 lines.") ||
    message.includes("Each line needs an equipment id") ||
    message.includes("Submission key is required.")
  ) {
    return {
      status: "invalid",
      error: CART_SUBMISSION_ERRORS.invalidRequest,
    };
  }

  console.error("Booking submission failed", error);
  return unavailableResult();
}

export async function submitCartBooking(
  input: CartSubmissionRequest,
): Promise<CartSubmissionResult> {
  const parsed = parseCartSubmissionInput(input);
  if (!parsed.ok) {
    return { status: "invalid", error: parsed.error };
  }

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return unavailableResult();
  }

  let hasSession = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error) return unavailableResult();
    hasSession = Boolean(data?.claims?.sub);
  } catch {
    return unavailableResult();
  }
  if (!hasSession) {
    return { status: "signIn", error: CART_SUBMISSION_ERRORS.signIn };
  }

  let data: unknown;
  try {
    const response = await supabase.rpc("submit_rental_booking", {
      p_lines: parsed.lines,
      p_idempotency_key: parsed.idempotencyKey,
    });
    if (response.error) return mapSubmissionError(response.error);
    data = response.data;
  } catch (error) {
    console.error("Booking submission threw", error);
    return unavailableResult();
  }

  const reference = parseSubmissionBookingReference(data);
  if (!reference) {
    console.error("Booking submission returned an invalid payload", data);
    return unavailableResult();
  }

  return { status: "success", reference };
}
