import type { Metadata, Viewport } from "next";
import { StartScreen } from "../../components/start-screen";

export const metadata: Metadata = { title: "Welcome · Kata" };
// Status bar matches the yellow start screen (sun, DESIGN.md §9a).
export const viewport: Viewport = { themeColor: "#f8efae" };

export default function WelcomePage() {
  return <StartScreen />;
}
