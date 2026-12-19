"use client";

import { useActionState } from "react";
import { createCategory, type CategoryState } from "@/app/admin/equipment/action";

function CategoryNameField({
  name,
  error,
}: {
  name: string;
  error: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor="category-name"
        className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase"
      >
        Category name
      </label>
      <input
        id="category-name"
        name="name"
        defaultValue={name}
        required
        className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
      />
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );
}

export function CategoryForm() {
  const [state, formAction, isPending] = useActionState<
    CategoryState | null,
    FormData
  >(createCategory, null);

  return (
    <form action={formAction} className="flex flex-col sm:flex-row sm:items-end gap-4">
      <div className="flex-1 min-w-[200px]">
        <CategoryNameField
          name=""
          error={state?.fieldErrors?.name}
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isPending ? "Creating…" : "Add Category"}
      </button>
      {state?.error ? (
        <p role="alert" className="mt-2 sm:mt-0 text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.data ? (
        <p role="status" className="mt-2 sm:mt-0 text-xs text-accent">
          Category “{state.data.name}” created.
        </p>
      ) : null}
    </form>
  );
}
