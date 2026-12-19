import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = {
  title: "System Settings",
};

const POLICIES = [
  {
    label: "Password policy",
    value: "8 characters minimum",
    detail:
      "Length only, no composition rules (ADR-0002). The same rule applies to registration, reset, and password changes.",
  },
  {
    label: "Session policy",
    value: "Server-side sessions",
    detail:
      "Supabase issues the session cookie; the proxy refreshes it. Signing out ends every session, and a password change ends the others (ADR-0001).",
  },
  {
    label: "Roles",
    value: "Customer and admin",
    detail:
      "New accounts start as customers. Only admins can promote or demote another account, and role changes go through service-role code.",
  },
  {
    label: "Profile data",
    value: "Profiles are the source of truth",
    detail:
      "public.profiles owns name, phone, and role. Name and phone are mirrored into auth metadata so the header can greet the user without an extra query.",
  },
];

async function SettingsBody() {
  await connection();
  await requireAdmin();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        Workspace configuration
      </p>
      <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
        System Settings
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Account and session rules currently in force. These are documented
        decisions rather than per-workspace toggles.
      </p>

      <dl className="mt-8 grid gap-5 md:grid-cols-2">
        {POLICIES.map((policy) => (
          <div
            key={policy.label}
            className="rounded-xl border border-border bg-card p-6"
          >
            <dt className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              {policy.label}
            </dt>
            <dd className="mt-2">
              <p className="font-display text-lg leading-tight font-bold">
                {policy.value}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {policy.detail}
              </p>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="h-8 w-64 rounded bg-muted" />
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-32 rounded-xl border border-border bg-card"
          />
        ))}
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsBody />
    </Suspense>
  );
}
