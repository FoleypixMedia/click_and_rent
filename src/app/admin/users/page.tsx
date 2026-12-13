import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildUserRows, type DirectoryProfile } from "@/lib/admin/users";
import { RoleForm } from "./role-form";

export const metadata: Metadata = {
  title: "Users",
};

function formatJoined(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(date);
}

function UsersSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="h-8 w-48 rounded bg-muted" />
      <div className="mt-6 h-64 rounded-xl border border-border bg-card" />
    </div>
  );
}

async function UsersBody() {
  // The session and the directory are request-time data.
  await connection();

  const admin = await requireAdmin();
  const supabase = await createClient();

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, created_at")
    .order("created_at", { ascending: false });

  if (profileError) {
    console.error("Admin users query failed", profileError);
    return (
      <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
        <h1 className="font-display text-4xl leading-none font-bold uppercase">
          Users
        </h1>
        <p
          role="alert"
          className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Unable to load users right now. Please refresh.
        </p>
      </div>
    );
  }

  // Profiles do not store the email, so read it from the auth directory with
  // the service-role client. A missing key should not break the page; rows
  // simply fall back to the profile name.
  let authUsers: { id: string; email?: string | null }[] = [];
  try {
    const service = createAdminClient();
    const { data, error } = await service.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (error) {
      console.error("Admin auth directory query failed", error);
    } else {
      authUsers = data.users;
    }
  } catch (error) {
    console.error("Admin auth directory unavailable", error);
  }

  const rows = buildUserRows(
    (profileData as DirectoryProfile[] | null) ?? [],
    authUsers,
  );
  const adminCount = rows.filter((row) => row.role === "admin").length;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 xl:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Access &amp; roles
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
            Users
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            Everyone with an account. Admins can change another user&rsquo;s
            role; the change is applied server-side and mirrored into the
            user&rsquo;s next session.
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-medium">
            {rows.length} {rows.length === 1 ? "account" : "accounts"}
          </span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5 font-medium">
            {adminCount} {adminCount === 1 ? "admin" : "admins"}
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
          No accounts yet.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Accounts with their role and join date
            </caption>
            <thead>
              <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <th scope="col" className="px-6 py-3">
                  User
                </th>
                <th scope="col" className="px-6 py-3">
                  Role
                </th>
                <th scope="col" className="px-6 py-3">
                  Joined
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-border last:border-0 align-top"
                >
                  <td className="px-6 py-4">
                    <p className="font-semibold">{row.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {row.email ?? "Email unavailable"}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <RoleForm
                      userId={row.id}
                      role={row.role}
                      isSelf={row.id === admin.id}
                      label={row.email ?? row.fullName}
                    />
                  </td>
                  <td className="px-6 py-4 text-xs text-muted-foreground">
                    {formatJoined(row.joinedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<UsersSkeleton />}>
      <UsersBody />
    </Suspense>
  );
}
