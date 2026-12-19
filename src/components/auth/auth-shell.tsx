import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand";
import { FieldError } from "@/components/feedback/field-error";

/**
 * Shared frame for the authentication screens.
 *
 * Mirrors the design: centered monogram and wordmark above a bordered card,
 * with a muted switch-account line underneath.
 */
export function AuthShell({
  children,
  footer,
}: {
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-12">
      <Link
        href="/"
        aria-label="Back to FoleyPix Media"
        className="flex flex-col items-center gap-4"
      >
        <BrandMark className="size-9" />
        <span className="font-display text-[17px] leading-none font-semibold tracking-[0.24em] text-foreground uppercase">
          FoleyPix Media
        </span>
      </Link>

      <section className="mt-10 w-full max-w-[520px] border border-border bg-card px-10 py-10">
        {children}
      </section>

      <p className="mt-8 text-center text-sm text-muted-foreground">{footer}</p>
    </main>
  );
}

export function AuthHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <header className="mb-8">
      <h1 className="font-display text-[28px] leading-none font-bold tracking-[0.01em] text-foreground uppercase">
        {title}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
        {subtitle}
      </p>
    </header>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mb-6 border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {children}
    </div>
  );
}

export function AuthSuccess({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="mb-6 border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
    >
      {children}
    </div>
  );
}

export function AuthField({
  label,
  labelAction,
  name,
  type = "text",
  placeholder,
  autoComplete,
  required = false,
  minLength,
  error,
}: {
  label: string;
  labelAction?: ReactNode;
  name: string;
  type?: "text" | "email" | "tel" | "password";
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  error?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="block">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={name}
          className="block text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase"
        >
          {label}
        </label>
        {labelAction}
      </div>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`h-11 w-full rounded-lg bg-input px-4 text-sm text-foreground transition-colors placeholder:text-muted-foreground/60 focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none ${
          error
            ? "border-destructive focus-visible:ring-destructive"
            : "border-border"
        }`}
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

const AUTH_PRIMARY_BUTTON_CLASS =
  "flex h-11 w-full items-center justify-center rounded-lg bg-primary font-display text-sm font-semibold tracking-[0.14em] text-primary-foreground uppercase transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none";

export function AuthSubmit({
  children,
  pending,
  pendingLabel,
}: {
  children: ReactNode;
  pending: boolean;
  pendingLabel: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${AUTH_PRIMARY_BUTTON_CLASS} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function AuthPrimaryLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={AUTH_PRIMARY_BUTTON_CLASS}>
      {children}
    </Link>
  );
}

export function AuthSwitch({
  prompt,
  label,
  href,
}: {
  prompt: string;
  label: string;
  href: string;
}) {
  return (
    <>
      {prompt}{" "}
      <Link
        href={href}
        className="font-semibold text-foreground underline decoration-1 underline-offset-2 hover:decoration-2"
      >
        {label}
      </Link>
    </>
  );
}
