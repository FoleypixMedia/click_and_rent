import { describe, expect, it } from "vitest";
import {
  ADMIN_NAV,
  adminSectionLabel,
  initialsOf,
  isNavItemActive,
} from "@/components/admin/nav";

describe("admin navigation", () => {
  it("gates exactly the admin-only sections behind links", () => {
    const linked = ADMIN_NAV.filter((item) => item.href).map(
      (item) => item.label,
    );

    expect(linked).toEqual([
      "Dashboard",
      "Equipment",
      "Rental Equipment",
      "Packages",
      "Users",
      "User Activity Logs",
      "System Settings",
    ]);
  });

  it("keeps the dashboard active only on its own route", () => {
    expect(isNavItemActive("/admin", "/admin")).toBe(true);
    expect(isNavItemActive("/admin/users", "/admin")).toBe(false);
  });

  it("keeps a section active on nested routes", () => {
    expect(isNavItemActive("/admin/users", "/admin/users")).toBe(true);
    expect(isNavItemActive("/admin/users/123", "/admin/users")).toBe(true);
    expect(isNavItemActive("/admin/users-archive", "/admin/users")).toBe(false);
  });

  it("never marks a placeholder as active", () => {
    expect(isNavItemActive("/admin", undefined)).toBe(false);
  });

  it("names the deepest matching section", () => {
    expect(adminSectionLabel("/admin")).toBe("Dashboard");
    expect(adminSectionLabel("/admin/users")).toBe("Users");
    expect(adminSectionLabel("/admin/logs")).toBe("User Activity Logs");
  });

  it("builds initials from the first two name parts", () => {
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("FoleyPix")).toBe("F");
    expect(initialsOf("   ")).toBe("A");
  });
});
