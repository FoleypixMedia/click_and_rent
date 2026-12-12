import { register } from "@/app/auth/register/action";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata = {
  title: "Create Account · FoleyPix Media",
  description: "Register to rent photography, videography, and production equipment from FoleyPix Media.",
};

/**
 * Register page — centered auth card on a themed background.
 *
 * Server component: renders the form, the server action handles submission.
 */
export default function RegisterPage() {
  return (
    <RegisterForm action={register} title="Create account" subtitle="Join FoleyPix Media to rent equipment." />
  );
}
