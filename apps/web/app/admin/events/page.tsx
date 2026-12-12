import type { Metadata } from "next";
import { AdminEventsDashboard } from "../../../components/admin/admin-events-table";

export const metadata: Metadata = { title: "Events · Admin" };

export default function AdminEventsPage() {
  return <AdminEventsDashboard />;
}
