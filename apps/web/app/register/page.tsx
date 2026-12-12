import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "../../components/auth/auth-shell";
import { RegisterForm } from "../../components/auth/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="One account for every booking. It takes a minute."
      heroSrc="/images/events/red-curtain.webp"
      heroAlt="Guests under red light behind a velvet curtain"
    >
      {/* useSearchParams (?next=) needs a Suspense boundary for static rendering. */}
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
