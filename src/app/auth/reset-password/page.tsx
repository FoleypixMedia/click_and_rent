import type { Metadata } from "next";
import { resetPassword } from "@/app/auth/reset-password/action";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  ResetPasswordFooter,
  ResetPasswordForm,
} from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Set a new password for your FoleyPix Media account.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell footer={<ResetPasswordFooter />}>
      <ResetPasswordForm action={resetPassword} />
    </AuthShell>
  );
}
