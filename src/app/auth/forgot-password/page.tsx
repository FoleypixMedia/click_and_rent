import type { Metadata } from "next";
import { requestPasswordReset } from "@/app/auth/forgot-password/action";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  ForgotPasswordFooter,
  ForgotPasswordForm,
} from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
  description:
    "Request a password reset link for your FoleyPix Media account.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell footer={<ForgotPasswordFooter />}>
      <ForgotPasswordForm action={requestPasswordReset} />
    </AuthShell>
  );
}
