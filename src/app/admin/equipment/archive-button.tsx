"use client";

import { useActionState } from "react";
import {
  archiveCategory,
  restoreCategory,
  archiveEquipment,
  restoreEquipment,
  type CategoryState,
  type EquipmentState,
} from "@/app/admin/equipment/action";

type AdminAction = (
  prevState: CategoryState | EquipmentState | null,
  formData: FormData,
) => Promise<CategoryState | EquipmentState>;

function ArchiveRestoreButton({
  id,
  archived,
  kind,
}: {
  id: string;
  archived: boolean;
  kind: "category" | "equipment";
}) {
  const Action = archived
    ? kind === "category"
      ? restoreCategory
      : restoreEquipment
    : kind === "category"
      ? archiveCategory
      : archiveEquipment;

  const [state, formAction, isPending] = useActionState<
    CategoryState | EquipmentState | null,
    FormData
  >(Action as AdminAction, null);

  const actionLabel = archived ? "Restore" : "Archive";
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={isPending}
        title={archived ? "Restore" : "Archive"}
        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60 ${
          archived
            ? "bg-accent text-accent-foreground border border-accent"
            : "bg-destructive text-white border border-destructive"
        }`}
      >
        {isPending ? `${archived ? "Restoring" : "Archiving"}…` : actionLabel}
      </button>
      {state?.error ? (
        <p className="ml-2 text-xs text-destructive">{state.error}</p>
      ) : null}
      {state?.data && !state?.error ? (
        <p className="ml-2 text-xs text-accent">
          {archived ? "Restored." : "Archived."}
        </p>
      ) : null}
    </form>
  );
}

export { ArchiveRestoreButton };
