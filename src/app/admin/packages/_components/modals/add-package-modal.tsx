"use client";

import { useActionState, useId } from "react";
import { createPackage, type PackageState } from "@/app/admin/packages/action";
import { Modal } from "@/components/admin/modal";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/form-field";
import { PackageFormFields } from "../package-form-fields";
import type { PackageEquipmentOption } from "../../types";

export function AddPackageModal({
  equipment,
  onClose,
}: {
  equipment: PackageEquipmentOption[];
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    PackageState | null,
    FormData
  >(createPackage, null);
  const formId = useId();

  return (
    <Modal
      eyebrow="Service package"
      title="Add Package"
      onClose={onClose}
      maxWidth="max-w-[720px]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isPending}
            className={primaryButtonClass}
          >
            {isPending ? "Creating…" : "Create Package"}
          </button>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-6">
        {state?.error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {state.error}
          </p>
        ) : null}
        {state?.data ? (
          <p
            role="status"
            className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent"
          >
            Package “{state.data.name}” added.
          </p>
        ) : null}

        <PackageFormFields
          state={state}
          equipment={equipment}
          initial={{
            name: "",
            price: "",
            active: true,
            services: [{ title: "", description: "" }],
            equipment: [{ equipmentId: "", quantity: "1" }],
          }}
        />
      </form>
    </Modal>
  );
}
