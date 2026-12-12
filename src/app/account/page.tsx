import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteHeaderSession } from "@/components/site-header-session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "My Profile",
  robots: { index: false, follow: false },
};

type Claims = {
  email?: string;
  user_metadata?: { full_name?: string; phone?: string };
  app_metadata?: { role?: string };
};

async function ProfileBody() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = (data?.claims ?? null) as Claims | null;

  if (!claims) {
    redirect("/auth/sign-in");
  }

  const name = claims.user_metadata?.full_name ?? "FoleyPix member";
  const email = claims.email ?? "—";
  const phone = claims.user_metadata?.phone ?? "Not provided";
  const role =
    claims.app_metadata?.role === "admin" ? "Administrator" : "Customer";

  const rows = [
    { label: "Full name", value: name },
    { label: "Email address", value: email },
    { label: "Phone number", value: phone },
    { label: "Account role", value: role },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/account" />

      <main className="mx-auto w-full max-w-[900px] flex-1 px-6 py-16">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
          Account
        </p>
        <h1 className="mt-3 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase sm:text-5xl">
          My Profile
        </h1>
        <p className="mt-4 text-muted-foreground">
          The details we use for your rentals and bookings.
        </p>

        <dl className="mt-8 divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col gap-1 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
            >
              <dt className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                {row.label}
              </dt>
              <dd className="text-sm font-medium text-foreground">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-6 text-sm text-muted-foreground">
          Profile editing arrives with the account-management update.
        </p>
      </main>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh flex-col">
          <SiteHeader current="/account" />
        </div>
      }
    >
      <ProfileBody />
    </Suspense>
  );
}
