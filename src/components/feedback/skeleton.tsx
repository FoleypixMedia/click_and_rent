import type { ReactNode } from "react";

/**
 * Animated placeholder shown while content loads.
 *
 * Size it with `className` (width/height) or let a parent card/grid constrain
 * it. Keep `aria-hidden` since it's purely visual; the surrounding region
 * should carry a live/status announcement when appropriate.
 */
export function Skeleton({
  className = "",
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block animate-pulse rounded-lg bg-muted ${className}`}
    >
      {children}
    </span>
  );
}
