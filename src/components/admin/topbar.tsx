"use client";

/** Sticky admin top bar: breadcrumb, search placeholder, theme, identity. */
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Icon } from "@/components/admin/icon";
import { adminSectionLabel, initialsOf } from "@/components/admin/nav";

export function AdminTopbar({
  admin,
}: {
  admin: { fullName: string; email: string | null };
}) {
  const pathname = usePathname();
  const section = adminSectionLabel(pathname);

  return (
    <header className="sticky top-0 z-40 flex h-[72px] items-center gap-6 border-b border-border bg-background/85 px-6 backdrop-blur">
      <p className="hidden shrink-0 items-center gap-2 text-sm md:flex">
        <span className="text-muted-foreground">Operations</span>
        <span aria-hidden="true" className="text-muted-foreground">
          ›
        </span>
        <span className="font-semibold">{section}</span>
      </p>

      <div className="mx-auto flex h-11 w-full max-w-[600px] items-center gap-3 rounded-lg border border-border bg-card px-4 text-muted-foreground">
        <Icon name="search" />
        <span className="flex-1 text-sm">Search or press Ctrl + K</span>
        <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">
          Ctrl K
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="relative hidden text-muted-foreground sm:inline">
          <Icon name="bell" className="size-5" />
          <span className="absolute -top-1.5 -right-2 grid size-4 place-items-center rounded-full bg-destructive text-[9px] font-bold text-white">
            3
          </span>
        </span>
        <ThemeToggle />
        <span className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5">
          <span className="grid size-7 place-items-center rounded-full bg-foreground text-[11px] font-bold text-background">
            {initialsOf(admin.fullName)}
          </span>
          <span className="hidden text-sm font-semibold sm:inline">
            {admin.fullName}
          </span>
        </span>
      </div>
    </header>
  );
}
