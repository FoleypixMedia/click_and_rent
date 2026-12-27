"use client";

import { useActionState, useId } from "react";
import { createCategory, type CategoryState } from "@/app/admin/equipment/action";
import { Modal } from "@/components/admin/modal";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/form-field";

export function AddCategoryModal({ onClose }: { onClose: () => void }) {
  const [state, formAction, isPending] = useActionState<
    CategoryState | null,
    FormData
  >(createCategory, null);
  const formId = useId();

  return (
    <Modal
      eyebrow="Equipment category"
      title="Add Category"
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
            {isPending ? "Creating…" : "Add Category"}
          </button>
        </>
      }
    >
      <form id={formId} action={formAction} className="space-y-5">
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
            Category “{state.data.name}” added.
          </p>
        ) : null}

        <Field
          id="add-category-name"
          label="Category name"
          error={state?.fieldErrors?.name}
        >
          <input
            id="add-category-name"
            name="name"
            defaultValue=""
            required
            maxLength={100}
            className={inputClass}
          />
        </Field>
      </form>
    </Modal>
  );
}
