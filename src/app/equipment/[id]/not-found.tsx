import Link from "next/link";
import { SiteHeaderSession } from "@/components/site-header-session";

export default function EquipmentNotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/equipment" />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          Equipment not found
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">
          This equipment isn&apos;t available
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          The item may have been archived or removed. Browse the catalogue to
          find another option.
        </p>
        <Link
          href="/equipment"
          className="mt-8 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Back to equipment
        </Link>
      </main>
    </div>
  );
}
