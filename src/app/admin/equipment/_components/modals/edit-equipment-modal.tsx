"use client";

import Image from "next/image";
import { useActionState, useId, useState } from "react";
import { updateEquipment, type EquipmentState } from "@/app/admin/equipment/action";
import { Modal } from "@/components/admin/modal";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from "@/components/admin/form-field";
import type { AdminEquipment } from "@/app/admin/equipment/types";
import { serializeSpecifications } from "@/lib/equipment/specifications";

export function EditEquipmentModal({
  equipment,
  categories,
  onClose,
}: {
  equipment: AdminEquipment;
  categories: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    EquipmentState | null,
    FormData
  >(updateEquipment, null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [urlValue, setUrlValue] = useState(equipment.image_url ?? "");
  const formId = useId();

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setFilePreview(file ? URL.createObjectURL(file) : null);
  };

  const existingImageStillSet = urlValue === (equipment.image_url ?? "");
  const previewSrc =
    filePreview ??
    (equipment.image_url && existingImageStillSet ? equipment.image_url : null);

  return (
    <Modal
      eyebrow="Equipment record"
      title="Edit Equipment"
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
            {isPending ? "Saving…" : "Save Changes"}
          </button>
        </>
      }
    >
      <form
        id={formId}
        action={formAction}
        className="space-y-6"
      >
        <input type="hidden" name="id" value={equipment.id} />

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
            Equipment “{state.data.name}” updated.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            id="edit-equipment-name"
            label="Equipment name"
            error={state?.fieldErrors?.name}
          >
            <input
              id="edit-equipment-name"
              name="name"
              defaultValue={equipment.name}
              required
              maxLength={100}
              className={inputClass}
            />
          </Field>

          <Field
            id="edit-equipment-category"
            label="Equipment category"
            error={state?.fieldErrors?.categoryId}
          >
            <select
              id="edit-equipment-category"
              name="categoryId"
              defaultValue={equipment.category_id}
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
          id="edit-equipment-brand"
          label="Brand"
          error={state?.fieldErrors?.brand}
        >
          <input
            id="edit-equipment-brand"
            name="brand"
            defaultValue={equipment.brand ?? ""}
            maxLength={100}
            placeholder="e.g. Benro"
            className={inputClass}
          />
        </Field>

        <Field
          id="edit-equipment-description"
          label="Description"
          error={state?.fieldErrors?.description}
        >
          <textarea
            id="edit-equipment-description"
            name="description"
            rows={4}
            maxLength={1000}
            defaultValue={equipment.description ?? ""}
            className={textareaClass}
          />
        </Field>

        <Field
          id="edit-equipment-specifications"
          label="Specifications"
          error={state?.fieldErrors?.specifications}
          hint="One specification per line as Label: Value."
        >
          <textarea
            id="edit-equipment-specifications"
            name="specifications"
            rows={4}
            maxLength={2000}
            placeholder={"Weight: 1.6 kg\nMaterial: Aluminum"}
            defaultValue={serializeSpecifications(equipment.specifications)}
            className={textareaClass}
          />
        </Field>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-input">
            {previewSrc ? (
              <Image
                src={previewSrc}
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
              id="edit-equipment-image-url"
              label="Image URL or upload below"
              error={state?.fieldErrors?.imageUrl}
            >
              <input
                id="edit-equipment-image-url"
                name="imageUrl"
                type="url"
                placeholder="https://…"
                value={urlValue}
                onChange={(event) => setUrlValue(event.target.value)}
                className={inputClass}
              />
            </Field>
            <input
              id="edit-equipment-image"
              name="image"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              aria-label="Upload equipment image"
              className="block w-full text-sm text-foreground file:mr-4 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground hover:file:bg-primary/90"
            />
            <p className="text-[11px] text-muted-foreground">
              {equipment.image_url
                ? "Leave the URL unchanged to keep the current image, or clear it to remove it. A selected file wins."
                : "Paste a public image URL, or choose a file. A selected file wins."}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/40 px-4 py-3">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
            Stock
          </p>
          <p className="mt-1.5 text-sm text-foreground">
            {equipment.stock}{" "}
            {equipment.stock === 1 ? "unit available" : "units available"}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Stock is derived from units — register units or change their
            statuses from View.
          </p>
        </div>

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
              id="edit-equipment-price"
              label="Rental price / day (₱)"
              error={state?.fieldErrors?.pricePerDay}
            >
              <input
                id="edit-equipment-price"
                name="pricePerDay"
                type="number"
                min="0"
                step="0.01"
                defaultValue={String(equipment.price_per_day)}
                required
                className={inputClass}
              />
            </Field>

            <Field
              id="edit-equipment-deprecated"
              label="Deprecated value (₱)"
              error={state?.fieldErrors?.deprecatedValue}
            >
              <input
                id="edit-equipment-deprecated"
                name="deprecatedValue"
                type="number"
                min="0"
                step="0.01"
                defaultValue={String(equipment.deprecated_value)}
                required
                className={inputClass}
              />
            </Field>
          </div>

          <p className="px-4 pb-4 text-[11px] text-muted-foreground">
            Per-serial automated depreciation — original SRP, release year and
            category rates — is planned for a future sprint.
          </p>
        </section>
      </form>
    </Modal>
  );
}
