"use client";

import Image from "next/image";
import { useActionState, useId, useState } from "react";
import { createEquipment, type EquipmentState } from "@/app/admin/equipment/action";
import { Modal } from "@/components/admin/modal";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from "@/components/admin/form-field";

export function AddEquipmentModal({
  categories,
  onClose,
}: {
  categories: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    EquipmentState | null,
    FormData
  >(createEquipment, null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const formId = useId();

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setImagePreview(file ? URL.createObjectURL(file) : null);
  };

  return (
    <Modal
      eyebrow="Equipment record"
      title="Add Equipment"
      onClose={onClose}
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
            {isPending ? "Creating…" : "Create Equipment"}
          </button>
        </>
      }
    >
      <form
        id={formId}
        action={formAction}
        className="space-y-6"
      >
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
            Equipment “{state.data.name}” added.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            id="add-equipment-name"
            label="Equipment name"
            error={state?.fieldErrors?.name}
          >
            <input
              id="add-equipment-name"
              name="name"
              defaultValue=""
              required
              maxLength={100}
              className={inputClass}
            />
          </Field>

          <Field
            id="add-equipment-category"
            label="Equipment category"
            error={state?.fieldErrors?.categoryId}
          >
            <select
              id="add-equipment-category"
              name="categoryId"
              required
              className={inputClass}
            >
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field
          id="add-equipment-description"
          label="Description"
          error={state?.fieldErrors?.description}
        >
          <textarea
            id="add-equipment-description"
            name="description"
            rows={4}
            maxLength={1000}
            className={textareaClass}
          />
        </Field>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-input">
            {imagePreview ? (
              <Image
                src={imagePreview}
                alt="Equipment preview"
                width={112}
                height={96}
                unoptimized
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="px-2 text-center text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Equipment preview
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-3">
            <Field
              id="add-equipment-image-url"
              label="Image URL or upload below"
              error={state?.fieldErrors?.imageUrl}
            >
              <input
                id="add-equipment-image-url"
                name="imageUrl"
                type="url"
                placeholder="https://…"
                className={inputClass}
              />
            </Field>
            <input
              id="add-equipment-image"
              name="image"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              aria-label="Upload equipment image"
              className="block w-full text-sm text-foreground file:mr-4 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground hover:file:bg-primary/90"
            />
            <p className="text-[11px] text-muted-foreground">
              Paste a public image URL, or choose a file. A selected file wins.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <Field
            id="add-equipment-stock"
            label="Initial total stock"
            error={state?.fieldErrors?.stock}
          >
            <input
              id="add-equipment-stock"
              name="stock"
              type="number"
              min="0"
              defaultValue="0"
              required
              className={inputClass}
            />
          </Field>
        </div>

        <details className="rounded-xl border border-border bg-background/40">
          <summary className="cursor-pointer px-4 py-3 text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase select-none">
            Record details
          </summary>
          <div className="border-t border-border px-4 py-4">
            <Field
              id="add-equipment-serial"
              label="Serial number"
              error={state?.fieldErrors?.serialNumber}
            >
              <input
                id="add-equipment-serial"
                name="serialNumber"
                defaultValue=""
                required
                maxLength={100}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
        </details>

        <section className="rounded-xl border border-border bg-background/40">
          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-foreground uppercase">
              Pricing, value &amp; depreciation
            </h3>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Manual entry
            </span>
          </header>

          <div className="grid grid-cols-1 gap-5 px-4 py-4 sm:grid-cols-2">
            <Field
              id="add-equipment-price"
              label="Rental price / day (₱)"
              error={state?.fieldErrors?.pricePerDay}
            >
              <input
                id="add-equipment-price"
                name="pricePerDay"
                type="number"
                min="0"
                step="0.01"
                defaultValue=""
                required
                className={inputClass}
              />
            </Field>

            <Field
              id="add-equipment-deprecated"
              label="Deprecated value (₱)"
              error={state?.fieldErrors?.deprecatedValue}
            >
              <input
                id="add-equipment-deprecated"
                name="deprecatedValue"
                type="number"
                min="0"
                step="0.01"
                defaultValue=""
                required
                className={inputClass}
              />
            </Field>
          </div>

          <p className="px-4 pb-4 text-[11px] text-muted-foreground">
            Automated depreciation — original SRP, release year and category
            rates — is planned for a future sprint.
          </p>
        </section>
      </form>
    </Modal>
  );
}
