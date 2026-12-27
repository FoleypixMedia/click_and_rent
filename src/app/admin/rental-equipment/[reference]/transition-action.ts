"use server";

/**
 * Admin booking status tracking: move a rental booking along the allowed
 * lifecycle graph, optionally recording a note for the timeline.
 *
 * The action runs behind `requireAdmin`, calls the service-role RPC with the
 * admin actor id/role so the event log attributes the change correctly, and
 * leaves payment status untouched.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { normalizeBookingReference } from "@/lib/bookings/booking";
import { parseTransitionRpcOutcome } from "@/lib/bookings/rpc";
import { isBookingStatus, type BookingStatus } from "@/lib/bookings/status";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/validation";

export type TransitionBookingState =
  | {
      error: null;
      data: { reference: string; status: BookingStatus };
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

const TRANSITION_BOOKING_ERRORS = {
  invalidRequest: "Could not update the booking. Please try again.",
  statusInvalid: "Choose a valid booking status.",
  noteTooLong: "Note must be 500 characters or fewer.",
  notFound: "That booking no longer exists.",
  notAllowed: "That status change is not allowed for this booking.",
  expired:
    "This booking has expired because its hold lapsed before the change was applied.",
  unavailable: "Unable to update the booking right now. Please try again.",
} as const;

function rpcMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function invalidResult(
  error: string,
  fieldErrors?: Record<string, string>,
): TransitionBookingState {
  return { error, data: null, ...(fieldErrors ? { fieldErrors } : {}) };
}

export async function transitionRentalBooking(
  _prevState: TransitionBookingState | null,
  formData: FormData,
): Promise<TransitionBookingState> {
  const admin = await requireAdmin();

  const rentalId = String(formData.get("rentalId") ?? "").trim();
  const reference = normalizeBookingReference(
    String(formData.get("reference") ?? ""),
  );
  const toStatusRaw = String(formData.get("toStatus") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  const fieldErrors: Record<string, string> = {};
  if (!isUuid(rentalId) || !reference) {
    return invalidResult(TRANSITION_BOOKING_ERRORS.invalidRequest);
  }
  if (!isBookingStatus(toStatusRaw)) {
    fieldErrors.toStatus = TRANSITION_BOOKING_ERRORS.statusInvalid;
  }
  if (note.length > 500) {
    fieldErrors.note = TRANSITION_BOOKING_ERRORS.noteTooLong;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult(
      "Please fix the fields marked below and try again.",
      fieldErrors,
    );
  }
  const toStatus = toStatusRaw as BookingStatus;

  let service;
  try {
    service = createAdminClient();
  } catch {
    return invalidResult(TRANSITION_BOOKING_ERRORS.unavailable);
  }

  let data: unknown;
  try {
    const response = await service.rpc("transition_rental_booking", {
      p_rental_id: rentalId,
      p_to_status: toStatus,
      p_note: note || null,
      p_actor_id: admin.id,
      p_actor_role: "admin",
    });
    if (response.error) {
      const message = rpcMessage(response.error);
      if (message.includes("Booking not found.")) {
        return invalidResult(TRANSITION_BOOKING_ERRORS.notFound);
      }
      if (message.includes("Invalid booking status transition")) {
        return invalidResult(TRANSITION_BOOKING_ERRORS.notAllowed, {
          toStatus: TRANSITION_BOOKING_ERRORS.notAllowed,
        });
      }
      if (message.includes("Note must be 500 characters or fewer.")) {
        return invalidResult(TRANSITION_BOOKING_ERRORS.noteTooLong, {
          note: TRANSITION_BOOKING_ERRORS.noteTooLong,
        });
      }
      if (message.includes("This booking has expired.")) {
        revalidatePath("/admin/rental-equipment");
        revalidatePath(`/admin/rental-equipment/${reference}`);
        return invalidResult(TRANSITION_BOOKING_ERRORS.expired, {
          toStatus: TRANSITION_BOOKING_ERRORS.expired,
        });
      }
      if (
        message.includes("This booking has no active holds to confirm.") ||
        message.includes("This booking already has confirmed reservations.") ||
        message.includes("Out reservations cannot be cancelled.") ||
        message.includes("Booking reservations are not ready for pickup.") ||
        message.includes("This booking has no confirmed reservations.") ||
        message.includes("This booking has no checked-out reservations.")
      ) {
        return invalidResult(message);
      }
      if (
        message.includes("Booking is required.") ||
        message.includes("Invalid booking status.") ||
        message.includes("Invalid actor role.") ||
        message.includes("Actor profile is invalid.")
      ) {
        console.error("Admin booking transition rejected", response.error);
        return invalidResult(TRANSITION_BOOKING_ERRORS.invalidRequest);
      }
      console.error("Admin booking transition failed", response.error);
      return invalidResult(TRANSITION_BOOKING_ERRORS.unavailable);
    }
    data = response.data;
  } catch (error) {
    console.error("Admin booking transition threw", error);
    return invalidResult(TRANSITION_BOOKING_ERRORS.unavailable);
  }

  const outcome = parseTransitionRpcOutcome(data);
  if (!outcome) {
    console.error("Admin booking transition returned an invalid payload", data);
    return invalidResult(TRANSITION_BOOKING_ERRORS.unavailable);
  }

  revalidatePath("/admin/rental-equipment");
  revalidatePath(`/admin/rental-equipment/${outcome.reference}`);
  revalidatePath("/bookings");
  revalidatePath(`/bookings/${outcome.reference}`);

  if (!outcome.ok) {
    return invalidResult(TRANSITION_BOOKING_ERRORS.expired, {
      toStatus: TRANSITION_BOOKING_ERRORS.expired,
    });
  }

  return {
    error: null,
    data: { reference: outcome.reference, status: outcome.status },
  };
}
