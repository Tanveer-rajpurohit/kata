import type { Metadata } from "next";
import { ProfileView } from "../../../components/profile-form";
import { RequireSession } from "../../../components/require-session";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default function ProfilePage() {
  return (
    <RequireSession>
      <ProfileView />
    </RequireSession>
  );
}
