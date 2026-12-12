import type { Metadata } from "next";
import { AuthShell } from "../../components/auth/auth-shell";
import { ForgotPasswordForm } from "../../components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a link to set a new one."
      heroSrc="/images/events/blue-cube.webp"
      heroAlt="A blue-lit stage cube above a crowd"
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
