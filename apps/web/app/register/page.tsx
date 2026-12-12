import type { Metadata } from "next";
import { AuthShell } from "../../components/auth/auth-shell";
import { RegisterForm } from "../../components/auth/auth-forms";

export const metadata: Metadata = { title: "Create account · Kata" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="One account for every booking. It takes a minute."
      heroSrc="/images/events/red-curtain.webp"
      heroAlt="Guests under red light behind a velvet curtain"
    >
      <RegisterForm />
    </AuthShell>
  );
}
