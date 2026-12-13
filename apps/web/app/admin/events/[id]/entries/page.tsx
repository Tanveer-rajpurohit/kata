import type { Metadata } from "next";
import { AdminEntryLogView } from "../../../../../components/admin/admin-event-loader";

export const metadata: Metadata = { title: "Entry log · Admin" };

export default async function EntryLogPage({ params }: { params: Promise<{ id: string }> }) {
  return <AdminEntryLogView id={(await params).id} />;
}
