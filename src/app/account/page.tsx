import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SiteHeader } from "@/components/site-header";
import { SiteHeaderSession } from "@/components/site-header-session";
import { Skeleton } from "@/components/feedback/skeleton";
import { createClient } from "@/lib/supabase/server";
import { changePassword, updateProfile } from "@/app/account/action";
import { deleteAccount } from "@/app/account/delete-action";
import { ProfileCard } from "@/components/account/profile-card";
import { PasswordCard } from "@/components/account/password-card";
import { DeleteAccountCard } from "@/components/account/delete-account-card";

export const metadata: Metadata = {
  title: "My Profile",
  robots: { index: false, follow: false },
};

type Role = "customer" | "admin";

type Profile = {
  full_name: string | null;
  phone: string | null;
  role: Role | null;
  created_at: string | null;
};

function formatDate(
  value: string | null | undefined,
  withTime = false,
): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: withTime ? "numeric" : "long",
    day: "numeric",
    year: "numeric",
    ...(withTime
      ? { hour: "numeric", minute: "2-digit", second: "2-digit" }
      : {}),
    timeZone: "Asia/Manila",
  }).format(date);
}

async function ProfileBody() {
  // Supabase validates the session against the current time, which cannot be
  // prerendered. Defer the whole session read to request time.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/sign-in");
  }

  // Profiles is the source of truth (GLOSSARY); fall back to auth metadata only
  // if the row is missing so the page still renders.
  const { data: profileData } = await supabase
    .from("profiles")
    .select("full_name, phone, role, created_at")
    .eq("id", user.id)
    .maybeSingle();
  const profile = (profileData as Profile | null) ?? null;

  const metadata = (user.user_metadata ?? {}) as {
    full_name?: string;
    phone?: string;
  };

  const fullName =
    profile?.full_name?.trim() ||
    metadata.full_name?.trim() ||
    user.email?.split("@")[0] ||
    "FoleyPix member";
  const phone = profile?.phone ?? metadata.phone ?? "";
  const role: Role =
    (profile?.role ?? user.app_metadata?.role) === "admin"
      ? "admin"
      : "customer";
  const roleLabel = role === "admin" ? "Administrator" : "Customer";
  const email = user.email ?? "—";
  const joined = formatDate(profile?.created_at ?? user.created_at);
  const lastSignIn = formatDate(user.last_sign_in_at, true);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/account" />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-12">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
              {role === "admin" ? "Admin account" : "Customer account"}
            </p>
            <h1 className="mt-3 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase sm:text-5xl">
              My Profile
            </h1>
            <p className="mt-4 text-muted-foreground">
              Profile details and account security.
            </p>
          </div>

          <Link
            href="/bookings"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            My Bookings
          </Link>
        </div>

        <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
          <ProfileCard
            action={updateProfile}
            fullName={fullName}
            phone={phone}
            email={email}
            joinedLabel={joined}
            lastSignInLabel={lastSignIn}
            roleLabel={roleLabel}
          />

          <PasswordCard action={changePassword} />
        </div>

        <div className="mt-6">
          <DeleteAccountCard action={deleteAccount} email={email} />
        </div>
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
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-12">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="mt-3 h-6 w-32" />
                <Skeleton className="mt-4 h-4 w-64" />
              </div>
            </div>
            <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
              <article className="rounded-2xl border border-border bg-card p-7 sm:p-9">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="mt-3 h-6 w-48" />
                <Skeleton className="mt-7 h-4 w-full" />
                <Skeleton className="mt-3.5 h-4 w-full" />
                <Skeleton className="mt-3.5 h-4 w-1/2" />
                <Skeleton className="mt-3.5 h-4 w-1/2" />
                <Skeleton className="mt-3.5 h-4 w-1/3" />
              </article>
              <article className="rounded-2xl border border-border bg-card p-7 sm:p-9">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="mt-3 h-6 w-48" />
                <Skeleton className="mt-5 h-4 w-full" />
                <Skeleton className="mt-6 h-10 w-full" />
              </article>
            </div>
          </main>
        </div>
      }
    >
      <ProfileBody />
    </Suspense>
  );
}
