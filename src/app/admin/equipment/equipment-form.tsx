"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import {
  createEquipment,
  type EquipmentState,
} from "@/app/admin/equipment/action";

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
        {label}
      </label>
      <div className="relative">{children}</div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function EquipmentForm({
  categories,
}: {
  categories: Array<{ id: string; name: string }>;
}) {
  const [state, formAction, isPending] = useActionState<
    EquipmentState | null,
    FormData
  >(createEquipment, null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setImagePreview(URL.createObjectURL(file));
    }
  };

  return (
    <form
      action={formAction}
      encType="multipart/form-data"
      className="rounded-xl border border-border bg-card p-6"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <Field
          id="equipment-name"
          label="Equipment name"
          error={state?.fieldErrors?.name}
        >
          <input
            id="equipment-name"
            name="name"
            defaultValue=""
            required
            maxLength={100}
            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
        </Field>

        <Field
          id="equipment-category"
          label="Category"
          error={state?.fieldErrors?.categoryId}
        >
          <select
            id="equipment-category"
            name="categoryId"
            required
            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          >
            <option value="">Choose a category</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="equipment-serial"
          label="Serial number"
          error={state?.fieldErrors?.serialNumber}
        >
          <input
            id="equipment-serial"
            name="serialNumber"
            defaultValue=""
            required
            maxLength={100}
            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground font-mono focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
        </Field>

        <Field
          id="equipment-price"
          label="Price per day"
          error={state?.fieldErrors?.pricePerDay}
        >
          <div className="flex items-end gap-1">
            <span className="text-muted-foreground text-xs">₱</span>
            <input
              id="equipment-price"
              name="pricePerDay"
              type="number"
              min="0"
              step="0.01"
              defaultValue=""
              required
              className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
            />
          </div>
        </Field>

        <Field
          id="equipment-deprecated"
          label="Deprecated value"
          error={state?.fieldErrors?.deprecatedValue}
        >
          <div className="flex items-end gap-1">
            <span className="text-muted-foreground text-xs">₱</span>
            <input
              id="equipment-deprecated"
              name="deprecatedValue"
              type="number"
              min="0"
              step="0.01"
              defaultValue=""
              required
              className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
            />
          </div>
        </Field>

        <Field
          id="equipment-stock"
          label="Stock"
          error={state?.fieldErrors?.stock}
        >
          <input
            id="equipment-stock"
            name="stock"
            type="number"
            min="0"
            defaultValue="0"
            required
            className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
        </Field>

        <Field id="equipment-image" label="Image" error={undefined}>
          <div className="flex flex-col items-center gap-2">
            <input
              id="equipment-image"
              name="image"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="block w-full text-sm text-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            {imagePreview && (
              <Image
                src={imagePreview}
                alt="Preview"
                width={80}
                height={60}
                className="h-20 w-24 rounded object-cover border border-border"
              />
            )}
          </div>
        </Field>

        <Field id="equipment-description" label="Description" error={undefined}>
          <textarea
            id="equipment-description"
            name="description"
            defaultValue=""
            rows={3}
            className="h-20 w-full rounded-lg border border-border bg-input px-3 pt-2 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
          />
        </Field>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isPending ? "Creating…" : "Add Equipment"}
        </button>

        {state?.error ? (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        ) : null}
        {state?.data ? (
          <p role="status" className="text-xs text-accent">
            Equipment “{state.data.name}” added.
          </p>
        ) : null}
      </div>
    </form>
  );
}
