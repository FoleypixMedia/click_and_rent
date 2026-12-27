import type { Metadata } from "next";
import { Suspense } from "react";
import { register } from "@/app/auth/register/action";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterFooter, RegisterForm } from "@/components/auth/register-form";
import { safeNextPath } from "@/lib/auth/next";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Register to rent photography, videography, and production equipment from FoleyPix Media.",
};

type RegisterSearchParams = Promise<{
  next?: string | string[];
}>;

async function RegisterRoute({
  searchParams,
}: {
  searchParams: RegisterSearchParams;
}) {
  const query = await searchParams;
  const next = safeNextPath(
    Array.isArray(query.next) ? query.next[0] : query.next,
  );

  return (
    <AuthShell footer={<RegisterFooter next={next} />}>
      <RegisterForm action={register} next={next} />
    </AuthShell>
  );
}

function RegisterFallback() {
  return (
    <AuthShell footer={<RegisterFooter />}>
      <p role="status" className="text-sm text-muted-foreground">
        Loading registration…
      </p>
    </AuthShell>
  );
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: RegisterSearchParams;
}) {
  return (
    <Suspense fallback={<RegisterFallback />}>
      <RegisterRoute searchParams={searchParams} />
    </Suspense>
  );
}
