import type { ReactNode } from "react";

/**
 * Inline error for a single form field, placed directly under its input.
 *
 * Pair with `aria-invalid` on the field and `aria-describedby` pointing at
 * this element's `id` so screen readers announce the error with the field.
 */
export function FieldError({
  children,
  id,
  className = "",
}: {
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1.5 text-xs text-destructive ${className}`}
    >
      {children}
    </p>
  );
}
