import type { Metadata } from "next";
import { signIn } from "@/app/auth/sign-in/action";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInFooter, SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your FoleyPix Media account and rentals.",
};

export default function SignInPage() {
  return (
    <AuthShell footer={<SignInFooter />}>
      <SignInForm action={signIn} />
    </AuthShell>
  );
}
