import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetClaims,
  mockRedirect,
  mockCreateAdminClient,
  mockRpc,
  mockRevalidatePath,
  mockGuardFrom,
  mockGuardSelect,
  mockGuardEq,
  mockGuardMaybeSingle,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRedirect: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockRpc: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockGuardFrom: vi.fn(),
  mockGuardSelect: vi.fn(),
  mockGuardEq: vi.fn(),
  mockGuardMaybeSingle: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: mockGetClaims },
    from: mockGuardFrom,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

import { transitionRentalBooking } from "@/app/admin/rental-equipment/[reference]/transition-action";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const RENTAL_ID = "33333333-3333-4333-8333-333333333333";
const REFERENCE = "CR-AB12-CD34";

function claimsFor(role: "admin" | "customer") {
  return {
    data: {
      claims: {
        sub: role === "admin" ? ADMIN_ID : RENTAL_ID,
        email: "admin@example.com",
        app_metadata: { role },
        user_metadata: { full_name: "Ada Admin" },
      },
    },
    error: null,
  };
}

function toFormData(
  fields: {
    rentalId?: string;
    reference?: string;
    toStatus?: string;
    note?: string;
  } = {},
) {
  const fd = new FormData();
  fd.set("rentalId", fields.rentalId ?? RENTAL_ID);
  fd.set("reference", fields.reference ?? REFERENCE);
  fd.set("toStatus", fields.toStatus ?? "confirmed");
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

describe("transitionRentalBooking admin action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockGetClaims.mockResolvedValue(claimsFor("admin"));
    mockRedirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
    mockGuardFrom.mockReturnValue({ select: mockGuardSelect });
    mockGuardSelect.mockReturnValue({ eq: mockGuardEq });
    mockGuardEq.mockReturnValue({ maybeSingle: mockGuardMaybeSingle });
    mockGuardMaybeSingle.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });
    mockCreateAdminClient.mockReturnValue({ rpc: mockRpc });
    mockRpc.mockResolvedValue({
      data: { ok: true, booking: bookingRow("confirmed") },
      error: null,
    });
  });

  it("denies anonymous and non-admin callers before touching the RPC", async () => {
    mockGetClaims.mockResolvedValueOnce({
      data: { claims: null },
      error: null,
    });
    await expect(
      transitionRentalBooking(null, toFormData()),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenLastCalledWith("/auth/sign-in");

    mockGetClaims.mockResolvedValueOnce(claimsFor("customer"));
    await expect(
      transitionRentalBooking(null, toFormData()),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenLastCalledWith("/");
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects invalid fields before touching the database", async () => {
    expect(
      await transitionRentalBooking(null, toFormData({ rentalId: "bad" })),
    ).toMatchObject({ error: "Could not update the booking. Please try again." });
    expect(
      await transitionRentalBooking(null, toFormData({ reference: "bad" })),
    ).toMatchObject({ error: "Could not update the booking. Please try again." });

    const invalidStatus = await transitionRentalBooking(
      null,
      toFormData({ toStatus: "held" }),
    );
    expect(invalidStatus).toMatchObject({
      error: "Please fix the fields marked below and try again.",
      fieldErrors: { toStatus: "Choose a valid booking status." },
    });

    const longNote = await transitionRentalBooking(
      null,
      toFormData({ note: "N".repeat(501) }),
    );
    expect(longNote).toMatchObject({
      fieldErrors: { note: "Note must be 500 characters or fewer." },
    });
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("calls the transition RPC with the admin actor and note, then revalidates", async () => {
    const result = await transitionRentalBooking(
      null,
      toFormData({ toStatus: "confirmed", note: "  Verified ID  " }),
    );

    expect(mockRpc).toHaveBeenCalledWith("transition_rental_booking", {
      p_rental_id: RENTAL_ID,
      p_to_status: "confirmed",
      p_note: "Verified ID",
      p_actor_id: ADMIN_ID,
      p_actor_role: "admin",
    });
    expect(result).toEqual({
      error: null,
      data: { reference: REFERENCE, status: "confirmed" },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/rental-equipment");
    expect(mockRevalidatePath).toHaveBeenCalledWith(
      `/admin/rental-equipment/${REFERENCE}`,
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/bookings");
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/bookings/${REFERENCE}`);
  });

  it("reports a lapsed pending booking as expired and asks for a refresh", async () => {
    mockRpc.mockResolvedValue({
      data: {
        ok: false,
        code: "expired",
        error: "This booking has expired.",
        booking: bookingRow("expired"),
      },
      error: null,
    });

    const result = await transitionRentalBooking(null, toFormData());

    expect(result).toMatchObject({
      data: null,
      error:
        "This booking has expired because its hold lapsed before the change was applied.",
      fieldErrors: {
        toStatus:
          "This booking has expired because its hold lapsed before the change was applied.",
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/rental-equipment");
  });

  it("maps RPC failures to admin-facing errors", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ code: "P0001", message: "Booking not found." }, "That booking no longer exists."],
      [
        {
          code: "P0001",
          message: "Invalid booking status transition: completed to confirmed.",
        },
        "That status change is not allowed for this booking.",
      ],
      [
        { code: "P0001", message: "Note must be 500 characters or fewer." },
        "Note must be 500 characters or fewer.",
      ],
      [
        { code: "P0001", message: "This booking has no active holds to confirm." },
        "This booking has no active holds to confirm.",
      ],
      [
        { code: "P0001", message: "Actor profile is invalid." },
        "Could not update the booking. Please try again.",
      ],
      [{ code: "XX000", message: "boom" }, "Unable to update the booking right now. Please try again."],
    ];

    for (const [error, message] of cases) {
      mockRpc.mockResolvedValueOnce({ data: null, error });
      const result = await transitionRentalBooking(null, toFormData());
      expect(result.data).toBeNull();
      expect(result.error).toBe(message);
    }
  });

  it("returns unavailable for malformed payloads and infrastructure failures", async () => {
    mockRpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
    expect(await transitionRentalBooking(null, toFormData())).toMatchObject({
      data: null,
      error: "Unable to update the booking right now. Please try again.",
    });

    mockCreateAdminClient.mockImplementationOnce(() => {
      throw new Error("missing service key");
    });
    expect(await transitionRentalBooking(null, toFormData())).toMatchObject({
      data: null,
      error: "Unable to update the booking right now. Please try again.",
    });

    mockRpc.mockRejectedValueOnce(new Error("network"));
    expect(await transitionRentalBooking(null, toFormData())).toMatchObject({
      data: null,
      error: "Unable to update the booking right now. Please try again.",
    });
  });
});
