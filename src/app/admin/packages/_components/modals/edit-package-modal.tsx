"use client";

import { useActionState, useId } from "react";
import { updatePackage, type PackageState } from "@/app/admin/packages/action";
import { Modal } from "@/components/admin/modal";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/form-field";
import { PackageFormFields } from "../package-form-fields";
import type {
  AdminServicePackage,
  PackageEquipmentOption,
} from "../../types";

export function EditPackageModal({
  servicePackage,
  equipment,
  onClose,
}: {
  servicePackage: AdminServicePackage;
  equipment: PackageEquipmentOption[];
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    PackageState | null,
    FormData
  >(updatePackage, null);
  const formId = useId();

  const initialServices = servicePackage.service_package_services.length
    ? servicePackage.service_package_services.map((service) => ({
        title: service.title,
        description: service.description ?? "",
      }))
    : [{ title: "", description: "" }];

  const initialEquipment = servicePackage.service_package_equipment.length
    ? servicePackage.service_package_equipment.map((requirement) => ({
        equipmentId: requirement.equipment_id,
        quantity: String(requirement.quantity),
      }))
    : [{ equipmentId: "", quantity: "1" }];

  return (
    <Modal
      eyebrow="Service package"
      title="Edit Package"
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
            {isPending ? "Saving…" : "Save Changes"}
          </button>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-6">
        <input type="hidden" name="id" value={servicePackage.id} />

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
            Package “{state.data.name}” updated.
          </p>
        ) : null}

        <PackageFormFields
          state={state}
          equipment={equipment}
          initial={{
            name: servicePackage.name,
            price: String(servicePackage.price),
            active: servicePackage.active,
            services: initialServices,
            equipment: initialEquipment,
          }}
        />
      </form>
    </Modal>
  );
}
