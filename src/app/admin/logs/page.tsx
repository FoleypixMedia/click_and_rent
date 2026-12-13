import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { Icon } from "@/components/admin/icon";

export const metadata: Metadata = {
  title: "User Activity Logs",
};

async function LogsBody() {
  await connection();
  await requireAdmin();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        Audit trail
      </p>
      <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
        User Activity Logs
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Sign-ins, role changes, profile edits, and account deletions will be
        listed here once activity recording is wired up.
      </p>

      <div className="mt-8 flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon name="logs" className="size-6" />
        </span>
        <div>
          <p className="font-display text-xl font-bold uppercase">
            No activity recorded yet
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            The workspace is ready for the audit feed. Nothing has been logged
            so far.
          </p>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-[11px] font-medium text-muted-foreground">
          Coming soon
        </span>
      </div>
    </div>
  );
}

function LogsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="h-8 w-56 rounded bg-muted" />
      <div className="mt-6 h-48 rounded-xl border border-border bg-card" />
    </div>
  );
}

export default function AdminLogsPage() {
  return (
    <Suspense fallback={<LogsSkeleton />}>
      <LogsBody />
    </Suspense>
  );
}
