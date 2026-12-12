import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "../../components/auth/auth-shell";
import { ResetPasswordForm } from "../../components/auth/auth-forms";

export const metadata: Metadata = { title: "Set a new password", robots: { index: false } };

/** Target of the emailed link: APP_URL/reset-password?token=… */
export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose something you haven't used here before."
      heroSrc="/images/events/orange-room.webp"
      heroAlt="Warm orange light over a packed room"
    >
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
