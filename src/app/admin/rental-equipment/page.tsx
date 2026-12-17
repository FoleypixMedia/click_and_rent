import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = {
  title: "Rental Equipment",
};

async function RentalEquipmentBody() {
  await connection();
  await requireAdmin();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        Rentals
      </p>
      <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
        Rental Equipment
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Manage customers who have rented equipment. Rental tracking will be
        added in a future sprint.
      </p>
    </div>
  );
}

export default function RentalEquipmentPage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="h-8 w-48 rounded bg-muted" />
    </div>}>
      <RentalEquipmentBody />
    </Suspense>
  );
}
