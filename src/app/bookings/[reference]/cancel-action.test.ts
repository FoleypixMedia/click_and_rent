import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateClient,
  mockGetClaims,
  mockRpc,
  mockRedirect,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockGetClaims: vi.fn(),
  mockRpc: vi.fn(),
  mockRedirect: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

import { cancelBooking } from "@/app/bookings/[reference]/cancel-action";

const USER_ID = "22222222-2222-4222-8222-222222222222";
const RENTAL_ID = "33333333-3333-4333-8333-333333333333";
const REFERENCE = "CR-AB12-CD34";

function toFormData(
  fields: { rentalId?: string; reference?: string; note?: string } = {},
) {
  const fd = new FormData();
  fd.set("rentalId", fields.rentalId ?? RENTAL_ID);
  fd.set("reference", fields.reference ?? REFERENCE);
  fd.set("note", fields.note ?? "");
  return fd;
}

function bookingRow(status: string) {
  return {
    id: RENTAL_ID,
    reference: REFERENCE,
    status,
    payment_status: "unpaid",
    hold_expires_at: status === "pending" ? "2026-12-21T10:00:00.000Z" : null,
    created_at: "2026-12-20T10:00:00.000Z",
  };
}

describe("cancelBooking server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockCreateClient.mockResolvedValue({
      auth: { getClaims: mockGetClaims },
      rpc: mockRpc,
    });
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: USER_ID } },
      error: null,
    });
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("rejects invalid ids/references and oversized notes before Supabase", async () => {
    expect(await cancelBooking(null, toFormData({ rentalId: "bad" }))).toEqual({
      error: "Could not cancel the booking. Please try again.",
      data: null,
    });
    expect(
      await cancelBooking(null, toFormData({ reference: "bad" })),
    ).toMatchObject({ error: "Could not cancel the booking. Please try again." });

    const tooLong = await cancelBooking(
      null,
      toFormData({ note: "N".repeat(501) }),
    );
    expect(tooLong).toMatchObject({
      error: "Note must be 500 characters or fewer.",
      fieldErrors: { note: "Note must be 500 characters or fewer." },
    });
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("requires a signed-in session", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    expect(await cancelBooking(null, toFormData())).toEqual({
      error: "Sign in again to manage your booking.",
      data: null,
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("cancels through transition_rental_booking and redirects to the booking", async () => {
    mockRpc.mockResolvedValue({
      data: { ok: true, booking: bookingRow("cancelled") },
      error: null,
    });

    await expect(
      cancelBooking(null, toFormData({ note: "  Plans changed  " })),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRpc).toHaveBeenCalledWith("transition_rental_booking", {
      p_rental_id: RENTAL_ID,
      p_to_status: "cancelled",
      p_note: "Plans changed",
      p_actor_id: null,
      p_actor_role: null,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/bookings");
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      `/bookings/${REFERENCE}`,
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      "/admin/rental-equipment",
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      `/admin/rental-equipment/${REFERENCE}`,
    );
    expect(mockRedirect).toHaveBeenCalledWith(
      `/bookings/${REFERENCE}?cancelled=1`,
    );
  });

  it("sends an empty note as null", async () => {
    mockRpc.mockResolvedValue({
      data: { ok: true, booking: bookingRow("cancelled") },
      error: null,
    });

    await expect(
      cancelBooking(null, toFormData({ note: "   " })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRpc).toHaveBeenCalledWith(
      "transition_rental_booking",
      expect.objectContaining({ p_note: null }),
    );
  });

  it("reports a lapsed pending booking as expired and redirects", async () => {
    mockRpc.mockResolvedValue({
      data: {
        ok: false,
        code: "expired",
        error: "This booking has expired.",
        booking: bookingRow("expired"),
      },
      error: null,
    });

    await expect(cancelBooking(null, toFormData())).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(mockRedirect).toHaveBeenCalledWith(
      `/bookings/${REFERENCE}?expired=1`,
    );
  });

  it("maps RPC failures to customer-facing errors", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [
        { code: "P0001", message: "Booking not found." },
        "That booking could not be found.",
      ],
      [
        {
          code: "P0001",
          message: "Invalid booking status transition: ongoing to cancelled.",
        },
        "This booking can no longer be cancelled.",
      ],
      [
        { code: "P0001", message: "Out reservations cannot be cancelled." },
        "This booking can no longer be cancelled.",
      ],
      [
        { code: "42501", message: "permission denied for function transition_rental_booking" },
        "Sign in again to manage your booking.",
      ],
      [
        { code: "P0001", message: "Note must be 500 characters or fewer." },
        "Note must be 500 characters or fewer.",
      ],
      [{ code: "XX000", message: "boom" }, "Unable to cancel the booking right now. Please try again."],
    ];

    for (const [error, message] of cases) {
      mockRpc.mockResolvedValueOnce({ data: null, error });
      const result = await cancelBooking(null, toFormData());
      expect(result.error).toBe(message);
      expect(result.data).toBeNull();
    }
  });

  it("returns unavailable for malformed payloads and infrastructure errors", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { ok: true, booking: { id: RENTAL_ID, reference: "bad", status: "cancelled" } },
      error: null,
    });
    expect(await cancelBooking(null, toFormData())).toEqual({
      error: "Unable to cancel the booking right now. Please try again.",
      data: null,
    });

    mockGetClaims.mockResolvedValueOnce({
      data: null,
      error: { message: "no session" },
    });
    expect(await cancelBooking(null, toFormData())).toEqual({
      error: "Unable to cancel the booking right now. Please try again.",
      data: null,
    });

    mockRpc.mockRejectedValueOnce(new Error("network"));
    expect(await cancelBooking(null, toFormData())).toEqual({
      error: "Unable to cancel the booking right now. Please try again.",
      data: null,
    });

    mockCreateClient.mockRejectedValueOnce(new Error("missing env"));
    expect(await cancelBooking(null, toFormData())).toEqual({
      error: "Unable to cancel the booking right now. Please try again.",
      data: null,
    });
  });
});
