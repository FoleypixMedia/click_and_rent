/** Navigation model for the admin workspace sidebar. */

export type AdminNavItem = {
  label: string;
  icon: string;
  /** Absent for visual placeholders that are not built yet. */
  href?: string;
  /** Items drawn as outlined cards even when inactive. */
  boxed?: boolean;
};

export const ADMIN_NAV: AdminNavItem[] = [
  { label: "Dashboard", icon: "dashboard", href: "/admin", boxed: true },
  { label: "Calendar", icon: "calendar", boxed: true },
  { label: "Equipment", icon: "equipment", href: "/admin/equipment" },
  { label: "Rental Equipment", icon: "clipboard", href: "/admin/rental-equipment" },
  { label: "Packages", icon: "package", href: "/admin/packages" },
  { label: "Package Booking", icon: "booking" },
  { label: "Users", icon: "users", href: "/admin/users" },
  { label: "Payment Records", icon: "card" },
  { label: "User Activity Logs", icon: "logs", href: "/admin/logs" },
  { label: "System Settings", icon: "settings", href: "/admin/settings" },
];

export function isNavItemActive(pathname: string, href?: string): boolean {
  if (!href) return false;
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Longest matching section, so nested routes still name their parent. */
export function adminSectionLabel(pathname: string): string {
  const match = ADMIN_NAV.filter(
    (item) => item.href && isNavItemActive(pathname, item.href),
  ).sort((a, b) => (b.href?.length ?? 0) - (a.href?.length ?? 0))[0];

  return match?.label ?? "Dashboard";
}

export function initialsOf(name: string): string {
  const value = name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return value || "A";
}
