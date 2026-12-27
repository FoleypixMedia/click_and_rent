import { describe, expect, it } from "vitest";
import {
  bookingTotal,
  bookingUnitCount,
  bookingWindow,
  itemDays,
  itemLineTotal,
  normalizeBookingReference,
  parseBooking,
  splitBookingHistory,
  type Booking,
  type RentalItem,
} from "@/lib/bookings/booking";

function item(overrides: Partial<RentalItem> = {}): RentalItem {
  return {
    id: "item-1",
    equipmentId: "equipment-1",
    equipmentName: "Camera",
    pricePerDay: 2500,
    quantity: 1,
    startDate: "2030-01-10",
    endDate: "2030-01-12",
    ...overrides,
  };
}

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "rental-1",
    reference: "CR-AB12-CD34",
    status: "confirmed",
    paymentStatus: "paid",
    holdExpiresAt: null,
    createdAt: "2026-12-20T10:00:00.000Z",
    items: [item()],
    events: [],
    ...overrides,
  };
}

function rawRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "rental-1",
    reference: "CR-AB12-CD34",
    status: "confirmed",
    payment_status: "paid",
    hold_expires_at: null,
    created_at: "2026-12-20T10:00:00.000Z",
    rental_items: [
      {
        id: "item-1",
        equipment_id: "equipment-1",
        equipment_name: "Camera",
        price_per_day: 2500,
        quantity: 2,
        start_date: "2030-01-10",
        end_date: "2030-01-12",
      },
    ],
    rental_status_events: [
      {
        id: "event-1",
        from_status: null,
        to_status: "confirmed",
        actor_id: "customer-1",
        actor_role: "customer",
        note: null,
        created_at: "2026-12-20T10:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("normalizeBookingReference", () => {
  it("trims and upper-cases a valid reference", () => {
    expect(normalizeBookingReference("  cr-ab12-cd34  ")).toBe("CR-AB12-CD34");
  });

  it("rejects malformed references", () => {
    expect(normalizeBookingReference("")).toBeNull();
    expect(normalizeBookingReference("CR-AB12")).toBeNull();
    expect(normalizeBookingReference("XX-AB12-CD34")).toBeNull();
    expect(normalizeBookingReference("CR-AB12-CD3!")).toBeNull();
  });
});

describe("parseBooking", () => {
  it("parses a valid row and normalizes a numeric-string price", () => {
    const parsed = parseBooking(rawRow({ rental_items: [
      {
        id: "item-1",
        equipment_id: null,
        equipment_name: "  Camera  ",
        price_per_day: "2500.50",
        quantity: 2,
        start_date: "2030-01-10",
        end_date: "2030-01-12",
      },
    ] }));

    expect(parsed).toEqual({
      id: "rental-1",
      reference: "CR-AB12-CD34",
      status: "confirmed",
      paymentStatus: "paid",
      holdExpiresAt: null,
      createdAt: "2026-12-20T10:00:00.000Z",
      items: [
        {
          id: "item-1",
          equipmentId: null,
          equipmentName: "Camera",
          pricePerDay: 2500.5,
          quantity: 2,
          startDate: "2030-01-10",
          endDate: "2030-01-12",
        },
      ],
      events: [
        {
          id: "event-1",
          fromStatus: null,
          toStatus: "confirmed",
          actorId: "customer-1",
          actorRole: "customer",
          note: null,
          createdAt: "2026-12-20T10:00:00.000Z",
        },
      ],
    });
  });

  it("parses a pending booking with hold expiry and sorts events chronologically", () => {
    const parsed = parseBooking(
      rawRow({
        status: "pending",
        payment_status: "unpaid",
        hold_expires_at: "2026-12-21T10:00:00.000Z",
        rental_status_events: [
          {
            id: "event-2",
            from_status: "pending",
            to_status: "pending",
            actor_id: null,
            actor_role: "system",
            note: "later",
            created_at: "2026-12-20T11:00:00.000Z",
          },
          {
            id: "event-1",
            from_status: null,
            to_status: "pending",
            actor_id: "customer-1",
            actor_role: "customer",
            note: null,
            created_at: "2026-12-20T10:00:00.000Z",
          },
        ],
      }),
    );

    expect(parsed?.holdExpiresAt).toBe("2026-12-21T10:00:00.000Z");
    expect(parsed?.events.map((event) => event.id)).toEqual([
      "event-1",
      "event-2",
    ]);
  });

  it("returns null for invalid fields", () => {
    expect(parseBooking(null)).toBeNull();
    expect(parseBooking(rawRow({ status: "held" }))).toBeNull();
    expect(parseBooking(rawRow({ payment_status: "overdue" }))).toBeNull();
    expect(parseBooking(rawRow({ reference: "cr-ab12-cd34" }))).toBeNull();
    expect(parseBooking(rawRow({ created_at: "not-a-date" }))).toBeNull();
    expect(parseBooking(rawRow({ rental_items: null }))).toBeNull();
    expect(parseBooking(rawRow({ rental_status_events: null }))).toBeNull();
    expect(parseBooking(rawRow({ hold_expires_at: "not-a-date" }))).toBeNull();
    expect(
      parseBooking(rawRow({ status: "pending", hold_expires_at: null })),
    ).toBeNull();
  });

  it("returns null for invalid status events", () => {
    const baseEvent = (
      rawRow().rental_status_events as Array<Record<string, unknown>>
    )[0]!;

    expect(
      parseBooking(
        rawRow({ rental_status_events: [{ ...baseEvent, to_status: "held" }] }),
      ),
    ).toBeNull();
    expect(
      parseBooking(
        rawRow({ rental_status_events: [{ ...baseEvent, actor_role: "bot" }] }),
      ),
    ).toBeNull();
    expect(
      parseBooking(
        rawRow({ rental_status_events: [{ ...baseEvent, note: 42 }] }),
      ),
    ).toBeNull();
    expect(
      parseBooking(
        rawRow({
          rental_status_events: [{ ...baseEvent, created_at: "not-a-date" }],
        }),
      ),
    ).toBeNull();
  });

  it("returns null for invalid item snapshots", () => {
    const baseItem = (rawRow().rental_items as Array<Record<string, unknown>>)[0];

    expect(
      parseBooking(rawRow({ rental_items: [{ ...baseItem, equipment_name: "  " }] })),
    ).toBeNull();
    expect(
      parseBooking(rawRow({ rental_items: [{ ...baseItem, price_per_day: -1 }] })),
    ).toBeNull();
    expect(
      parseBooking(rawRow({ rental_items: [{ ...baseItem, quantity: 0 }] })),
    ).toBeNull();
    expect(
      parseBooking(rawRow({ rental_items: [{ ...baseItem, quantity: 100 }] })),
    ).toBeNull();
    expect(
      parseBooking(rawRow({ rental_items: [{ ...baseItem, quantity: 1.5 }] })),
    ).toBeNull();
    expect(
      parseBooking(
        rawRow({
          rental_items: [{ ...baseItem, end_date: "2030-01-09" }],
        }),
      ),
    ).toBeNull();
    expect(
      parseBooking(
        rawRow({
          rental_items: [{ ...baseItem, start_date: "2030-02-30" }],
        }),
      ),
    ).toBeNull();
  });
});

describe("booking maths", () => {
  it("counts inclusive days", () => {
    expect(itemDays(item())).toBe(3);
    expect(itemDays(item({ startDate: "2030-01-10", endDate: "2030-01-10" }))).toBe(1);
    expect(itemDays(item({ startDate: "2030-01-12", endDate: "2030-01-10" }))).toBeNull();
  });

  it("derives a line total from the snapshot", () => {
    expect(
      itemLineTotal(item({ pricePerDay: 2500, quantity: 2 })),
    ).toBe(15000);
    expect(
      itemLineTotal(
        item({ pricePerDay: 199.99, quantity: 1, startDate: "2030-01-01", endDate: "2030-01-01" }),
      ),
    ).toBe(199.99);
    expect(
      itemLineTotal(item({ pricePerDay: 10.005, quantity: 1, startDate: "2030-01-01", endDate: "2030-01-01" })),
    ).toBe(10.01);
    expect(
      itemLineTotal(item({ startDate: "2030-01-12", endDate: "2030-01-10" })),
    ).toBe(0);
  });

  it("sums item totals for the booking total", () => {
    const items = [
      item({ pricePerDay: 2500, quantity: 2, startDate: "2030-01-10", endDate: "2030-01-12" }),
      item({ id: "item-2", pricePerDay: 500, quantity: 1, startDate: "2030-01-11", endDate: "2030-01-11" }),
    ];
    expect(bookingTotal(items)).toBe(15500);
    expect(bookingTotal([])).toBe(0);
  });

  it("counts total units across items", () => {
    expect(
      bookingUnitCount([{ quantity: 2 }, { quantity: 3 }]),
    ).toBe(5);
    expect(bookingUnitCount([])).toBe(0);
  });

  it("computes the overall booking window across per-item dates", () => {
    const items = [
      item({ startDate: "2030-01-12", endDate: "2030-01-14" }),
      item({ id: "item-2", startDate: "2030-01-10", endDate: "2030-01-11" }),
    ];
    expect(bookingWindow(items)).toEqual({
      startDate: "2030-01-10",
      endDate: "2030-01-14",
    });
    expect(bookingWindow([])).toBeNull();
    expect(
      bookingWindow([{ startDate: "2030-01-12", endDate: "2030-01-10" }]),
    ).toBeNull();
  });
});

describe("splitBookingHistory", () => {
  const currentSoon = booking({
    id: "a",
    reference: "CR-AAAA-AAAA",
    status: "confirmed",
    items: [item({ startDate: "2030-01-10", endDate: "2030-01-12" })],
  });
  const currentLater = booking({
    id: "b",
    reference: "CR-BBBB-BBBB",
    status: "pending",
    items: [item({ startDate: "2030-02-01", endDate: "2030-02-02" })],
  });
  const ongoing = booking({
    id: "c",
    reference: "CR-CCCC-CCCC",
    status: "ongoing",
    items: [item({ startDate: "2029-12-30", endDate: "2029-12-31" })],
  });
  const pastOld = booking({
    id: "d",
    reference: "CR-DDDD-DDDD",
    status: "completed",
    items: [item({ startDate: "2029-01-01", endDate: "2029-01-03" })],
  });
  const pastRecent = booking({
    id: "e",
    reference: "CR-EEEE-EEEE",
    status: "cancelled",
    items: [item({ startDate: "2029-11-01", endDate: "2029-11-05" })],
  });
  const expired = booking({
    id: "f",
    reference: "CR-FFFF-FFFF",
    status: "expired",
    items: [item({ startDate: "2029-06-01", endDate: "2029-06-02" })],
  });

  it("separates Current and Past and orders each by Rental window", () => {
    const history = splitBookingHistory([
      currentLater,
      pastOld,
      currentSoon,
      expired,
      ongoing,
      pastRecent,
    ]);

    expect(history.current.map((b) => b.id)).toEqual(["c", "a", "b"]);
    expect(history.past.map((b) => b.id)).toEqual(["e", "f", "d"]);
  });

  it("falls back to newest created booking on date ties", () => {
    const older = booking({
      id: "older",
      reference: "CR-OLD1-OLD2",
      status: "confirmed",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [item({ startDate: "2030-03-01", endDate: "2030-03-02" })],
    });
    const newer = booking({
      id: "newer",
      reference: "CR-NEW1-NEW2",
      status: "confirmed",
      createdAt: "2026-12-02T00:00:00.000Z",
      items: [item({ startDate: "2030-03-01", endDate: "2030-03-02" })],
    });

    expect(splitBookingHistory([older, newer]).current.map((b) => b.id)).toEqual([
      "newer",
      "older",
    ]);
  });
});
