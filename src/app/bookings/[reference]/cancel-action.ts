"use server";

/**
 * Cancel a customer's own pending or confirmed rental booking.
 *
 * The database derives the actor from the session and enforces ownership,
 * the transition graph, reservation release, and the append-only event log.
 * A lapsed pending booking is swept to expired first and reported as such.
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { normalizeBookingReference } from "@/lib/bookings/booking";
import { parseTransitionRpcOutcome } from "@/lib/bookings/rpc";
import { isRpcPermissionError } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

const CANCEL_BOOKING_ERRORS = {
  signIn: "Sign in again to manage your booking.",
  notFound: "That booking could not be found.",
  noteTooLong: "Note must be 500 characters or fewer.",
  notCancellable: "This booking can no longer be cancelled.",
  unavailable: "Unable to cancel the booking right now. Please try again.",
  invalidRequest: "Could not cancel the booking. Please try again.",
} as const;

export type CancelBookingState =
  | { error: null; data: { reference: string; status: "cancelled" | "expired" } }
  | { error: string; data: null; fieldErrors?: Record<string, string> };

function rpcMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function invalidResult(
  error: string,
  fieldErrors?: Record<string, string>,
): CancelBookingState {
  return { error, data: null, ...(fieldErrors ? { fieldErrors } : {}) };
}

export async function cancelBooking(
  _prevState: CancelBookingState | null,
  formData: FormData,
): Promise<CancelBookingState> {
  const rentalId = String(formData.get("rentalId") ?? "").trim();
  const rawReference = String(formData.get("reference") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  const reference = normalizeBookingReference(rawReference);
  if (!isUuid(rentalId) || !reference) {
    return invalidResult(CANCEL_BOOKING_ERRORS.invalidRequest);
  }
  if (note.length > 500) {
    return invalidResult(CANCEL_BOOKING_ERRORS.noteTooLong, {
      note: CANCEL_BOOKING_ERRORS.noteTooLong,
    });
  }

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
  }

  let hasSession = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error) return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
    hasSession = Boolean(data?.claims?.sub);
  } catch {
    return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
  }
  if (!hasSession) {
    return invalidResult(CANCEL_BOOKING_ERRORS.signIn);
  }

  let data: unknown;
  try {
    const response = await supabase.rpc("transition_rental_booking", {
      p_rental_id: rentalId,
      p_to_status: "cancelled",
      p_note: note || null,
      p_actor_id: null,
      p_actor_role: null,
    });
    if (response.error) {
      if (isRpcPermissionError(response.error)) {
        return invalidResult(CANCEL_BOOKING_ERRORS.signIn);
      }
      const message = rpcMessage(response.error);
      if (message.includes("Booking not found.")) {
        return invalidResult(CANCEL_BOOKING_ERRORS.notFound);
      }
      if (
        message.includes("Invalid booking status transition") ||
        message.includes("Out reservations cannot be cancelled.") ||
        message.includes("Customers can only cancel")
      ) {
        return invalidResult(CANCEL_BOOKING_ERRORS.notCancellable);
      }
      if (message.includes("Note must be 500 characters or fewer.")) {
        return invalidResult(CANCEL_BOOKING_ERRORS.noteTooLong, {
          note: CANCEL_BOOKING_ERRORS.noteTooLong,
        });
      }
      if (
        message.includes("Booking is required.") ||
        message.includes("Invalid booking status.")
      ) {
        return invalidResult(CANCEL_BOOKING_ERRORS.invalidRequest);
      }
      console.error("Booking cancellation failed", response.error);
      return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
    }
    data = response.data;
  } catch (error) {
    console.error("Booking cancellation threw", error);
    return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
  }

  const outcome = parseTransitionRpcOutcome(data);
  if (!outcome) {
    console.error("Booking cancellation returned an invalid payload", data);
    return invalidResult(CANCEL_BOOKING_ERRORS.unavailable);
  }

  revalidatePath("/bookings");
  revalidatePath(`/bookings/${outcome.reference}`);
  revalidatePath("/admin/rental-equipment");
  revalidatePath(`/admin/rental-equipment/${outcome.reference}`);

  if (!outcome.ok) {
    redirect(`/bookings/${outcome.reference}?expired=1`);
  }

  redirect(`/bookings/${outcome.reference}?cancelled=1`);
}
