import type { ReactNode } from "react";
import { AdminMobileNav, AdminSidebar } from "@/components/admin/sidebar";
import { AdminTopbar } from "@/components/admin/topbar";

/** Chrome shared by every admin route; the gate lives in the layout. */
export function AdminShell({
  admin,
  children,
}: {
  admin: { id: string; fullName: string; email: string | null };
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh bg-background">
      <AdminSidebar admin={admin} />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminMobileNav />
        <AdminTopbar admin={admin} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}

/** Static placeholder painted while the session check resolves. */
export function AdminShellSkeleton() {
  return (
    <div className="flex min-h-dvh bg-background" aria-busy="true">
      <div className="hidden w-[300px] shrink-0 border-r border-border bg-card/60 lg:block" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-[72px] border-b border-border" />
        <p className="px-6 py-8 text-sm text-muted-foreground">
          Checking your access…
        </p>
      </div>
    </div>
  );
}
