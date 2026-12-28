"use client";

import { useState } from "react";
import { primaryButtonClass } from "@/components/admin/form-field";
import { AddPackageModal } from "./modals/add-package-modal";
import { EditPackageModal } from "./modals/edit-package-modal";
import { PackagesTab } from "./tabs/packages-tab";
import type {
  AdminServicePackage,
  PackageEquipmentOption,
} from "../types";

export function PackagesPageClient({
  packages,
  equipment,
}: {
  packages: AdminServicePackage[];
  equipment: PackageEquipmentOption[];
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [editPackageId, setEditPackageId] = useState<string | null>(null);

  // Derive the open record from the latest server props so a successful edit
  // or activation revalidation refreshes the modal in place.
  const editPackage =
    packages.find((item) => item.id === editPackageId) ?? null;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 py-8 xl:px-8">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Media services
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
            Packages
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            Manage media service packages, their included services, and the
            rental equipment models each package requires. Inactive packages
            are hidden from customers but remain editable.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className={primaryButtonClass}
        >
          Add Package
        </button>
      </div>

      <PackagesTab items={packages} onEdit={(item) => setEditPackageId(item.id)} />

      {addOpen ? (
        <AddPackageModal
          equipment={equipment}
          onClose={() => setAddOpen(false)}
        />
      ) : null}

      {editPackage ? (
        <EditPackageModal
          servicePackage={editPackage}
          equipment={equipment}
          onClose={() => setEditPackageId(null)}
        />
      ) : null}
    </div>
  );
}
