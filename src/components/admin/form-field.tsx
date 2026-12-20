"use client";

/** Shared input styling for admin forms and modals. */
export const inputClass =
  "h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none";

/** Shared textarea styling for admin forms and modals. */
export const textareaClass =
  "w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none";

/** Shared primary (light-on-dark) button styling. */
export const primaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60";

/** Shared secondary/outline button styling. */
export const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted";

/**
 * Label + control + hint/error wrapper used across admin forms.
 * Matches the uppercase micro-label style in the equipment mockups.
 */
export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
