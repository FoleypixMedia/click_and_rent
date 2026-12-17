"use client";

import { useActionState, useState } from "react";
import { updateCategory, type CategoryState } from "@/app/admin/equipment/action";

export function EditCategoryModal({
  category,
  onClose,
}: {
  category: { id: string; name: string; archived: boolean };
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    CategoryState | null,
    FormData
  >(updateCategory, null);
  const [name, setName] = useState(category.name);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-category-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md m-4 rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 id="edit-category-modal-title" className="text-lg font-semibold text-foreground">
            Edit Category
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

        <form action={formAction} className="space-y-5">
          <input type="hidden" name="id" value={category.id} />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="category-name" className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              Category name
            </label>
            <input
              id="category-name"
              name="name"
              defaultValue={name}
              required
              maxLength={100}
              className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
              onChange={(e) => setName(e.target.value)}
            />
            {state?.fieldErrors?.name && (
              <p className="text-xs text-destructive">{state.fieldErrors.name}</p>
            )}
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
              Category “{state.data.name}” updated.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
