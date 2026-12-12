import { AppShell } from "../../components/app-shell";
import { ToastProvider } from "../../components/toast";
import { MOCK_USER } from "../../lib/mock-data";

// Static UI phase: a signed-in demo user. Auth wiring replaces MOCK_USER with
// the session user (or null for visitors browsing the public first page).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppShell user={MOCK_USER}>{children}</AppShell>
    </ToastProvider>
  );
}
