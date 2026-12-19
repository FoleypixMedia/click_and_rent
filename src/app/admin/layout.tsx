import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { AdminShell, AdminShellSkeleton } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · FoleyPix Admin" },
  robots: { index: false, follow: false },
};

/**
 * Every admin route shares one gate and one shell. The redirect decisions live
 * in `requireAdmin` so pages and server actions enforce the same rule.
 */
async function AdminFrame({ children }: { children: ReactNode }) {
  // Session validity is time-dependent; render the shell at request time.
  await connection();

  const admin = await requireAdmin();

  return <AdminShell admin={admin}>{children}</AdminShell>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
