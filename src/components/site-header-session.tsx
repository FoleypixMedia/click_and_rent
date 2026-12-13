import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SiteHeader, type HeaderUser } from "@/components/site-header";

/**
 * Reads the signed-in visitor's claims and hands them to the header.
 *
 * Kept behind Suspense so the rest of the page can stay static under Cache
 * Components: only the account chip depends on request cookies.
 */
async function HeaderWithSession({ current }: { current: string }) {
  // Validating the session compares the JWT's expiry with the current time, so
  // it is time-dependent and cannot be prerendered. Wait for a real request
  // first; the Suspense boundary streams this part in.
  await connection();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    return <SiteHeader current={current} />;
  }

  const metadata = (claims.user_metadata ?? {}) as { full_name?: unknown };
  const appMetadata = (claims.app_metadata ?? {}) as { role?: unknown };

  const email = typeof claims.email === "string" ? claims.email : "";
  const fullName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name
      : (email.split("@")[0] ?? "Member");

  const user: HeaderUser = {
    name: fullName,
    email,
    role: appMetadata.role === "admin" ? "admin" : "customer",
  };

  return <SiteHeader current={current} user={user} />;
}

export function SiteHeaderSession({ current = "/" }: { current?: string }) {
  return (
    <Suspense fallback={<SiteHeader current={current} />}>
      <HeaderWithSession current={current} />
    </Suspense>
  );
}
