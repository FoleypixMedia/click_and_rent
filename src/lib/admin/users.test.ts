import { describe, expect, it } from "vitest";
import { buildUserRows } from "@/lib/admin/users";

describe("buildUserRows", () => {
  it("merges the auth email into each profile", () => {
    const rows = buildUserRows(
      [
        {
          id: "user-1",
          full_name: "Jane Customer",
          phone: "0917",
          role: "customer",
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
      [{ id: "user-1", email: "jane@example.com" }],
    );

    expect(rows).toEqual([
      {
        id: "user-1",
        fullName: "Jane Customer",
        email: "jane@example.com",
        role: "customer",
        joinedAt: "2026-12-01T00:00:00Z",
      },
    ]);
  });

  it("falls back to the email local part when the name is blank", () => {
    const [row] = buildUserRows(
      [
        {
          id: "user-1",
          full_name: "   ",
          phone: null,
          role: "customer",
          created_at: null,
        },
      ],
      [{ id: "user-1", email: "blank@example.com" }],
    );

    expect(row.fullName).toBe("blank");
  });

  it("defaults an unknown role to customer", () => {
    const [row] = buildUserRows(
      [
        {
          id: "user-1",
          full_name: "Sam",
          phone: null,
          role: "owner",
          created_at: null,
        },
      ],
      [],
    );

    expect(row.role).toBe("customer");
    expect(row.email).toBeNull();
  });

  it("keeps profiles that have no matching auth user", () => {
    const rows = buildUserRows(
      [
        {
          id: "user-1",
          full_name: "Sam",
          phone: null,
          role: "admin",
          created_at: null,
        },
      ],
      [],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].fullName).toBe("Sam");
  });
});
