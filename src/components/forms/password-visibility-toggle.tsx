"use client";

function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="m3 3 18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.7 17.7 0 0 1-3.2 4.2" />
      <path d="M6.2 6.2A17.7 17.7 0 0 0 2 12s3.5 7 10 7c1.2 0 2.3-.2 3.3-.6" />
    </svg>
  );
}

/**
 * Toggles a password input between masked and visible.
 *
 * The button is intentionally labelled from the field label so pages with
 * current/new/confirm password inputs keep distinct accessible names.
 */
export function PasswordVisibilityToggle({
  visible,
  onToggle,
  controlsId,
  label,
}: {
  visible: boolean;
  onToggle: () => void;
  controlsId: string;
  label: string;
}) {
  const accessibleLabel = `${visible ? "Hide" : "Show"} ${label.toLowerCase()}`;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={accessibleLabel}
      aria-controls={controlsId}
      title={accessibleLabel}
      className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {visible ? <EyeOffIcon /> : <EyeIcon />}
    </button>
  );
}
