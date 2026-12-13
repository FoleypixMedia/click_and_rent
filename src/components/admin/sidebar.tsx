"use client";

/**
 * Admin workspace navigation.
 *
 * The sidebar and the compact mobile strip share this model so a section stays
 * highlighted the same way at every width. Placeholders without an `href` are
 * intentionally inert until their feature lands.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand";
import { Icon } from "@/components/admin/icon";
import {
  ADMIN_NAV,
  initialsOf,
  isNavItemActive,
  type AdminNavItem,
} from "@/components/admin/nav";
import { signOut } from "@/app/auth/sign-out/action";

type AdminIdentity = {
  fullName: string;
  email: string | null;
};

function NavRow({
  item,
  active,
  compact = false,
}: {
  item: AdminNavItem;
  active: boolean;
  compact?: boolean;
}) {
  const base = compact
    ? "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs"
    : "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm";

  const className = `${base} transition-colors ${
    item.boxed || active
      ? "border border-border bg-card font-medium text-foreground shadow-sm"
      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
  } ${active ? "border-foreground/25" : ""}`;

  const contents = (
    <>
      <Icon name={item.icon} className={compact ? "size-3.5" : "size-4"} />
      <span className="flex-1 whitespace-nowrap">{item.label}</span>
      {active && !compact ? (
        <Icon name="chevron" className="size-3.5 text-muted-foreground" />
      ) : null}
    </>
  );

  if (!item.href) {
    return (
      <span aria-disabled="true" className={className}>
        {contents}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={className}
    >
      {contents}
    </Link>
  );
}

export function AdminSidebar({ admin }: { admin: AdminIdentity }) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-[300px] shrink-0 flex-col border-r border-border bg-card/60 lg:flex">
      <div className="flex h-[72px] items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <BrandMark className="size-8" />
          <div>
            <p className="font-display text-[15px] leading-none font-semibold tracking-[0.14em] uppercase">
              FoleyPix
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Admin workspace
            </p>
          </div>
        </div>
        <span className="text-muted-foreground">
          <Icon name="collapse" className="size-5" />
        </span>
      </div>

      <nav aria-label="Admin" className="flex-1 overflow-y-auto px-4 py-6">
        <p className="px-2 pb-3 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Operations
        </p>
        <ul className="space-y-1">
          {ADMIN_NAV.map((item) => (
            <li key={item.label}>
              <NavRow
                item={item}
                active={isNavItemActive(pathname, item.href)}
              />
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-3 border-t border-border px-5 py-4">
        <span className="grid size-9 place-items-center rounded-full bg-muted text-xs font-bold text-foreground">
          {initialsOf(admin.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{admin.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {admin.email ?? "Signed in"}
          </p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            aria-label="Sign out"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <Icon name="logout" className="size-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}

/** Horizontal section switcher shown below `lg`, where the sidebar is hidden. */
export function AdminMobileNav() {
  const pathname = usePathname();

  return (
    <div className="border-b border-border bg-card/60 lg:hidden">
      <nav
        aria-label="Admin sections"
        className="flex gap-2 overflow-x-auto px-4 py-3"
      >
        {ADMIN_NAV.filter((item) => item.href).map((item) => (
          <NavRow
            key={item.label}
            item={item}
            active={isNavItemActive(pathname, item.href)}
            compact
          />
        ))}
      </nav>
    </div>
  );
}
