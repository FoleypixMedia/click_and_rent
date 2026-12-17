"use client";

import { useActionState, useState } from "react";
import { updateEquipment, type EquipmentState } from "@/app/admin/equipment/action";
import Image from "next/image";

export function EditEquipmentModal({
  equipment,
  categories,
  onClose,
}: {
  equipment: {
    id: string;
    name: string;
    serial_number: string;
    price_per_day: number;
    deprecated_value: number;
    stock: number;
    image_url: string | null;
    category_id: string;
  };
  categories: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    EquipmentState | null,
    FormData
  >(updateEquipment, null);
  const [imagePreview, setImagePreview] = useState<string | null>(
    equipment.image_url ?? null,
  );

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setImagePreview(URL.createObjectURL(file));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-equipment-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg m-4 rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 id="edit-equipment-modal-title" className="text-lg font-semibold text-foreground">
            Edit Equipment
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted transition-colors"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
            >
              <path d="M18 6 6 12M6 6l12 6" />
            </svg>
          </button>
        </div>

        <form
          action={formAction}
          className="space-y-5"
        >
          <input type="hidden" name="id" value={equipment.id} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-name" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Equipment name
              </label>
              <input
                id="edit-equipment-name"
                name="name"
                defaultValue={equipment.name}
                required
                maxLength={100}
                className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
              />
              {state?.fieldErrors?.name && (
                <p className="text-xs text-destructive">{state.fieldErrors.name}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-category" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Category
              </label>
              <select
                id="edit-equipment-category"
                name="categoryId"
                defaultValue={equipment.category_id}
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
              {state?.fieldErrors?.categoryId && (
                <p className="text-xs text-destructive">{state.fieldErrors.categoryId}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-serial" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Serial number
              </label>
              <input
                id="edit-equipment-serial"
                name="serialNumber"
                defaultValue={equipment.serial_number}
                required
                maxLength={100}
                className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground font-mono focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
              />
              {state?.fieldErrors?.serialNumber && (
                <p className="text-xs text-destructive">{state.fieldErrors.serialNumber}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-price" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Price per day
              </label>
              <div className="flex items-end gap-1">
                <span className="text-muted-foreground text-xs">₱</span>
                <input
                  id="edit-equipment-price"
                  name="pricePerDay"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={String(equipment.price_per_day)}
                  required
                  className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
                />
              </div>
              {state?.fieldErrors?.pricePerDay && (
                <p className="text-xs text-destructive">{state.fieldErrors.pricePerDay}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-deprecated" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Deprecated value
              </label>
              <div className="flex items-end gap-1">
                <span className="text-muted-foreground text-xs">₱</span>
                <input
                  id="edit-equipment-deprecated"
                  name="deprecatedValue"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={String(equipment.deprecated_value)}
                  required
                  className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
                />
              </div>
              {state?.fieldErrors?.deprecatedValue && (
                <p className="text-xs text-destructive">{state.fieldErrors.deprecatedValue}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-stock" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Stock
              </label>
              <input
                id="edit-equipment-stock"
                name="stock"
                type="number"
                min="0"
                defaultValue={String(equipment.stock)}
                required
                className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
              />
              {state?.fieldErrors?.stock && (
                <p className="text-xs text-destructive">{state.fieldErrors.stock}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-equipment-image" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Image
              </label>
              <div className="flex flex-col items-center gap-2">
                <input
                  id="edit-equipment-image"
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
                    className="h-24 w-32 rounded object-cover border border-border"
                  />
                )}
                {equipment.image_url && !imagePreview && (
                  <p className="text-[10px] text-muted-foreground">Current image set</p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isPending ? "Saving…" : "Save Changes"}
            </button>
          </div>

          {state?.error && (
            <p role="alert" className="mt-3 text-xs text-destructive">
              {state.error}
            </p>
          )}
          {state?.data && (
            <p role="status" className="mt-3 text-xs text-accent">
              Equipment “{state.data.name}” updated.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
