import type { Metadata } from "next";
import { register } from "@/app/auth/register/action";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterFooter, RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Register to rent photography, videography, and production equipment from FoleyPix Media.",
};

export default function RegisterPage() {
  return (
    <AuthShell footer={<RegisterFooter />}>
      <RegisterForm action={register} />
    </AuthShell>
  );
}
