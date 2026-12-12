import type { Metadata } from "next";
import { AdminEditEventView } from "../../../../../components/admin/admin-event-loader";

export const metadata: Metadata = { title: "Edit event" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  return <AdminEditEventView id={(await params).id} />;
}
