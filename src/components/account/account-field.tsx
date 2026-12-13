import type { ReactNode } from "react";
import { FieldError } from "@/components/feedback/field-error";

/**
 * Account-area field styled like the profile mock: normal-case label, soft
 * filled input, optional helper text underneath.
 */
export function AccountField({
  label,
  name,
  type = "text",
  defaultValue,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = false,
  minLength,
  helper,
  error,
}: {
  label: string;
  name: string;
  type?: "text" | "email" | "tel" | "password";
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  helper?: ReactNode;
  error?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div>
      <label
        htmlFor={name}
        className="block text-sm font-medium text-foreground/80"
      >
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        value={value}
        onChange={
          onChange ? (event) => onChange(event.target.value) : undefined
        }
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`mt-2 h-11 w-full rounded-lg bg-muted/50 px-4 text-sm text-foreground transition-colors placeholder:text-muted-foreground/60 focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none ${
          error
            ? "border-destructive focus-visible:ring-destructive"
            : "border-border"
        }`}
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      {helper && !error ? (
        <p className="mt-2 text-xs text-muted-foreground">{helper}</p>
      ) : null}
    </div>
  );
}

export const ACCOUNT_PRIMARY_BUTTON =
  "inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export const ACCOUNT_SECONDARY_BUTTON =
  "inline-flex h-11 items-center justify-center rounded-lg border border-border bg-background px-6 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
