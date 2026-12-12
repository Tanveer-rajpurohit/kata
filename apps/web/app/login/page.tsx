import type { Metadata } from "next";
import { AuthShell } from "../../components/auth/auth-shell";
import { LoginForm } from "../../components/auth/auth-forms";

export const metadata: Metadata = { title: "Log in · Kata" };

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see your tickets and holds."
      heroSrc="/images/events/golden-dj.webp"
      heroAlt="A crowd raising hands at a golden DJ set"
    >
      <LoginForm />
    </AuthShell>
  );
}
