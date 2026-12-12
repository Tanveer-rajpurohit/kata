import type { Metadata } from "next";
import { AdminShell } from "../../components/admin/admin-shell";
import { ToastProvider } from "../../components/toast";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AdminShell>{children}</AdminShell>
    </ToastProvider>
  );
}
