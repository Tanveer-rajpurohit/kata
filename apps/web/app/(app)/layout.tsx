import { AppShell } from "../../components/app-shell";
import { ToastProvider } from "../../components/toast";

// The shell reads the session itself (client side); pages stay server-rendered.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppShell>{children}</AppShell>
    </ToastProvider>
  );
}
