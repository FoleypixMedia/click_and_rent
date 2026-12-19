import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: "admin";
};

/**
 * Guard for the admin workspace and admin-only actions.
 *
 * Authorization requires both the JWT's `app_metadata.role` (never
 * user-editable metadata) and the current `public.profiles.role`. The JWT is
 * fast but stale after a demotion; the profile row is the source of truth and
 * is the same row RLS reads. Requiring both means a stale token cannot outlive
 * the database change and a missing profile cannot fail open.
 *
 * Anonymous visitors go to sign-in; signed-in non-admins go to the customer
 * home.
 */
export async function requireAdmin(): Promise<AdminUser> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims?.sub) {
    redirect("/auth/sign-in");
  }

  const appMetadata = (claims.app_metadata ?? {}) as { role?: unknown };
  if (appMetadata.role !== "admin") {
    redirect("/");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", claims.sub)
    .maybeSingle();

  if (error) {
    // Do not fail open: if the role cannot be verified, treat it as denied.
    console.error("Admin gate could not read the profile role", error);
    redirect("/");
  }

  if (profile?.role !== "admin") {
    redirect("/");
  }

  const metadata = (claims.user_metadata ?? {}) as { full_name?: unknown };
  const email = typeof claims.email === "string" ? claims.email : null;
  const metadataName =
    typeof metadata.full_name === "string" ? metadata.full_name.trim() : "";

  return {
    id: claims.sub,
    email,
    fullName: metadataName || email?.split("@")[0] || "Admin",
    role: "admin",
  };
}
