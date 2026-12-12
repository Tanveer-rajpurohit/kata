import { AuthShell } from "../components/auth/auth-shell";
import { LoginForm } from "../components/auth/auth-forms";

/**
 * "/" is the app, never a landing page. Signed out: log in (phones see
 * /welcome once first, see proxy.ts). Signed in: the events list will render
 * here once auth is wired to the API.
 */
export default function EntryPage() {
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
