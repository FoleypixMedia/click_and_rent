"use client";

import { Modal } from "@/components/admin/modal";
import { secondaryButtonClass } from "@/components/admin/form-field";
import type { AdminEquipment } from "../../types";

const destructiveButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg border border-destructive bg-destructive px-5 text-sm font-semibold text-white transition-colors hover:bg-destructive/90";
const accentButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg border border-accent bg-accent px-5 text-sm font-semibold text-accent-foreground transition-colors hover:opacity-90";

/**
 * Confirmation step before archiving or unarchiving an equipment model.
 *
 * Archiving hides the model from the customer catalogue; unarchiving returns it
 * to active inventory. Nothing is written until the admin confirms.
 */
export function ConfirmArchiveModal({
  equipment,
  onCancel,
  onConfirm,
}: {
  equipment: Pick<AdminEquipment, "name" | "archived">;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const archiving = !equipment.archived;
  const title = archiving ? "Archive equipment?" : "Unarchive equipment?";

  return (
    <Modal
      eyebrow={archiving ? "Archive equipment" : "Unarchive equipment"}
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
            className={archiving ? destructiveButtonClass : accentButtonClass}
          >
            {archiving ? "Archive Equipment" : "Unarchive Equipment"}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">{equipment.name}</p>
        {archiving ? (
          <p>
            Archiving hides this equipment from the customer catalogue and moves
            it to Archived equipment. Its physical units and lifecycle history
            are kept.
          </p>
        ) : (
          <p>
            Unarchiving returns this equipment to active inventory and shows it
            in the customer catalogue again.
          </p>
        )}
      </div>
    </Modal>
  );
}
