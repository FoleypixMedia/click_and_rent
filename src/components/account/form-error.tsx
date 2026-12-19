import type { ReactNode } from "react";

/** Destructive alert shared by the account forms. */
export function FormError({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role="alert"
      className={`rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive ${className}`}
    >
      {children}
    </p>
  );
}
