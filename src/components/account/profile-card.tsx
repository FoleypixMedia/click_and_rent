"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ACCOUNT_PRIMARY_BUTTON,
  AccountField,
} from "@/components/account/account-field";
import type { UpdateProfileState } from "@/app/account/action";

function MailIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M4 4h4l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 2 6a2 2 0 0 1 2-2Z" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

function DetailRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="text-muted-foreground/80">{icon}</span>
      <span className="min-w-0 break-words text-foreground/90">{children}</span>
    </li>
  );
}

function initialsOf(name: string): string {
  const value = name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return value || "F";
}

/**
 * Profile summary with an inline edit disclosure.
 *
 * The mock shows a read-only card; editing is tucked behind "Edit profile
 * details" so the default view stays close to the design while full name and
 * phone remain editable (the only columns RLS lets an owner change).
 */
export function ProfileCard({
  action,
  fullName,
  phone,
  email,
  joinedLabel,
  lastSignInLabel,
  roleLabel,
}: {
  action: (
    prevState: UpdateProfileState | null,
    formData: FormData,
  ) => Promise<UpdateProfileState>;
  fullName: string;
  phone: string;
  email: string;
  joinedLabel: string;
  lastSignInLabel: string;
  roleLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const router = useRouter();
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.data) return;
    // Close the disclosure and re-render with the saved profile.
    detailsRef.current?.removeAttribute("open");
    router.refresh();
  }, [state, router]);

  return (
    <section className="rounded-2xl border border-border bg-card p-7 sm:p-9">
      {state?.data ? (
        <p
          role="status"
          className="mb-6 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
        >
          Your profile has been updated.
        </p>
      ) : null}

      <div className="flex items-start gap-5">
        <span className="grid size-24 shrink-0 place-items-center rounded-full bg-muted text-3xl font-bold text-muted-foreground">
          {initialsOf(fullName)}
        </span>
        <div className="min-w-0 pt-1">
          <h2 className="font-display text-3xl leading-none font-bold tracking-[0.01em] uppercase">
            {fullName}
          </h2>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
            <span className="size-1.5 rounded-full bg-accent" />
            Active
          </span>
        </div>
      </div>

      <ul className="mt-7 space-y-3.5">
        <DetailRow icon={<MailIcon />}>{email}</DetailRow>
        <DetailRow icon={<PhoneIcon />}>{phone || "Not provided"}</DetailRow>
        <DetailRow icon={<CalendarIcon />}>Joined {joinedLabel}</DetailRow>
        <DetailRow icon={<ClockIcon />}>Last sign in {lastSignInLabel}</DetailRow>
        <DetailRow icon={<UserIcon />}>{roleLabel} account</DetailRow>
      </ul>

      <details
        ref={detailsRef}
        className="group mt-7 rounded-lg border border-border"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
          Edit profile details
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>

        <form
          action={formAction}
          className="space-y-5 border-t border-border px-4 py-5"
        >
          {state?.error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {state.error}
            </p>
          ) : null}

          <AccountField
            label="Full name"
            name="fullName"
            defaultValue={fullName}
            autoComplete="name"
            required
          />
          <AccountField
            label="Phone number"
            name="phone"
            type="tel"
            defaultValue={phone}
            placeholder="09123456789"
            autoComplete="tel"
          />

          <button
            type="submit"
            disabled={isPending}
            className={ACCOUNT_PRIMARY_BUTTON}
          >
            {isPending ? "Saving…" : "Save changes"}
          </button>
        </form>
      </details>
    </section>
  );
}
