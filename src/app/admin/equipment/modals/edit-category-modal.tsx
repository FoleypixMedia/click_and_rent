"use client";

import { useActionState, useId } from "react";
import { updateCategory, type CategoryState } from "@/app/admin/equipment/action";
import { Modal } from "@/components/admin/modal";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/form-field";
import type { AdminCategory } from "@/app/admin/equipment/types";

export function EditCategoryModal({
  category,
  onClose,
}: {
  category: AdminCategory;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    CategoryState | null,
    FormData
  >(updateCategory, null);
  const formId = useId();

  return (
    <Modal
      eyebrow="Equipment category"
      title="Edit Category"
      onClose={onClose}
      maxWidth="max-w-md"
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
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
      <form id={formId} action={formAction} className="space-y-5">
        <input type="hidden" name="id" value={category.id} />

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
            Category “{state.data.name}” updated.
          </p>
        ) : null}

        <Field
          id="edit-category-name"
          label="Category name"
          error={state?.fieldErrors?.name}
        >
          <input
            id="edit-category-name"
            name="name"
            defaultValue={category.name}
            required
            maxLength={100}
            className={inputClass}
          />
        </Field>
      </form>
    </Modal>
  );
}
