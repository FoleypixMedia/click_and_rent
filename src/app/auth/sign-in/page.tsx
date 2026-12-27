import type { Metadata } from "next";
import { Suspense } from "react";
import { signIn } from "@/app/auth/sign-in/action";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInFooter, SignInForm } from "@/components/auth/sign-in-form";
import { safeNextPath } from "@/lib/auth/next";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your FoleyPix Media account and rentals.",
};

type SignInSearchParams = Promise<{
  next?: string | string[];
}>;

async function SignInRoute({
  searchParams,
}: {
  searchParams: SignInSearchParams;
}) {
  const query = await searchParams;
  const next = safeNextPath(
    Array.isArray(query.next) ? query.next[0] : query.next,
  );

  return (
    <AuthShell footer={<SignInFooter next={next} />}>
      <SignInForm action={signIn} next={next} />
    </AuthShell>
  );
}

function SignInFallback() {
  return (
    <AuthShell footer={<SignInFooter />}>
      <p role="status" className="text-sm text-muted-foreground">
        Loading sign in…
      </p>
    </AuthShell>
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: SignInSearchParams;
}) {
  return (
    <Suspense fallback={<SignInFallback />}>
      <SignInRoute searchParams={searchParams} />
    </Suspense>
  );
}
