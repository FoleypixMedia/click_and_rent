"use client";

import { Modal } from "@/components/admin/modal";
import { secondaryButtonClass } from "@/components/admin/form-field";
import type { AdminServicePackage } from "../../types";

const destructiveButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg border border-destructive bg-destructive px-5 text-sm font-semibold text-white transition-colors hover:bg-destructive/90";
const accentButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg border border-accent bg-accent px-5 text-sm font-semibold text-accent-foreground transition-colors hover:opacity-90";

/**
 * Confirmation before activating or deactivating a service package.
 *
 * Deactivating hides the package from customers without deleting its
 * services, equipment requirements, or price. Activating requires every linked
 * equipment model to be unarchived.
 */
export function ConfirmPackageStatusModal({
  servicePackage,
  onCancel,
  onConfirm,
}: {
  servicePackage: Pick<AdminServicePackage, "name" | "active">;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const deactivating = servicePackage.active;
  const title = deactivating ? "Deactivate package?" : "Activate package?";

  return (
    <Modal
      eyebrow={deactivating ? "Deactivate package" : "Activate package"}
      title={title}
      onClose={onCancel}
      maxWidth="max-w-[480px]"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={deactivating ? destructiveButtonClass : accentButtonClass}
          >
            {deactivating ? "Deactivate Package" : "Activate Package"}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">{servicePackage.name}</p>
        {deactivating ? (
          <p>
            Deactivating hides this package from the customer catalogue and
            moves it to Inactive packages. Its services, equipment
            requirements, and price are kept, and it remains editable.
          </p>
        ) : (
          <p>
            Activating returns this package to the customer catalogue. Every
            linked equipment model must be unarchived; archived links must be
            replaced or removed first.
          </p>
        )}
      </div>
    </Modal>
  );
}
