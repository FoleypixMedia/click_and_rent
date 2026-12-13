"use client";

import { useActionState } from "react";
import {
  updateUserRole,
  type UpdateRoleState,
} from "@/app/admin/users/action";

const ROLE_OPTIONS = [
  { value: "customer", label: "Customer" },
  { value: "admin", label: "Admin" },
] as const;

/**
 * Per-row role editor. The select is its own form so concurrent rows cannot
 * overwrite each other, and the signed-in admin's own row is left read-only.
 */
export function RoleForm({
  userId,
  role,
  isSelf,
  label,
}: {
  userId: string;
  role: "customer" | "admin";
  isSelf: boolean;
  label: string;
}) {
  const [state, formAction, pending] = useActionState<UpdateRoleState | null, FormData>(
    updateUserRole,
    null,
  );

  if (isSelf) {
    return (
      <span className="inline-flex items-center gap-2 text-xs">
        <span className="rounded-full border border-border bg-muted px-2.5 py-1 font-medium capitalize">
          {role}
        </span>
        <span className="text-muted-foreground">That&rsquo;s you</span>
      </span>
    );
  }

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="sr-only" htmlFor={`role-${userId}`}>
        Role for {label}
      </label>
      <select
        id={`role-${userId}`}
        name="role"
        defaultValue={role}
        disabled={pending}
        className="rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground disabled:opacity-60"
      >
        {ROLE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-border bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save"}
      </button>

      {state?.error ? (
        <p role="alert" className="basis-full text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.data ? (
        <p role="status" className="basis-full text-xs text-muted-foreground">
          Role updated to {state.data.role}.
        </p>
      ) : null}
    </form>
  );
}
