import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "You're offline", robots: { index: false } };

/** Shown by the service worker when a page is opened without a connection. */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-6 px-6">
      <span aria-hidden className="block size-10 rounded-full bg-highlight" />
      <h1 className="type-title">You&apos;re offline</h1>
      <p className="type-meta">
        Kata needs a connection to show live seats. Tickets you already opened are still on this phone: go back and they
        should load. Screenshots of your ticket work at the door too.
      </p>
      <Link href="/bookings" className="btn btn-primary">Try my tickets again</Link>
    </main>
  );
}
