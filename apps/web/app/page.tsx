import { AuthShell } from "../components/auth/auth-shell";
import { LoginForm } from "../components/auth/auth-forms";
import { StartScreen } from "../components/start-screen";

/**
 * Entry point. Mobile opens on the start screen like a native app.
 * Desktop skips it and lands straight on log in; the long-form landing page
 * will live on its own route later, so nobody has to scroll past it to book.
 * The switch is CSS only, so server and client render the same markup.
 */
export default function EntryPage() {
  return (
    <>
      <div className="lg:hidden">
        <StartScreen />
      </div>
      <div className="hidden lg:block">
        <AuthShell
          title="Welcome back"
          subtitle="Log in to see your tickets and holds."
          heroSrc="/images/events/golden-dj.png"
          heroAlt="A crowd raising hands at a golden DJ set"
        >
          <LoginForm />
        </AuthShell>
      </div>
    </>
  );
}
