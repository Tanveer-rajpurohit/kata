import type { Metadata } from "next";
import { AdminCheckInView } from "../../../../../components/admin/admin-event-loader";

export const metadata: Metadata = { title: "Scan tickets · Admin" };

export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  return <AdminCheckInView id={(await params).id} />;
}
