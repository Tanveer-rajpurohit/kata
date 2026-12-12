import Link from "next/link";
import { Wordmark } from "./wordmark";

/** Quiet links, then the wordmark cropped at the bottom edge. */
export function SiteFooter() {
  return (
    <footer className="mt-32 overflow-hidden border-t border-line">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-6 pt-12 sm:flex-row sm:items-start sm:justify-between lg:px-12">
        <p className="max-w-[36ch] type-meta">Concerts, theatre, sports and talks. Seats held for five minutes while you decide.</p>
        <ul className="flex gap-6 text-sm font-medium">
          <li><Link href="/events" className="hover:underline hover:underline-offset-4">Events</Link></li>
          <li><Link href="/bookings" className="hover:underline hover:underline-offset-4">My tickets</Link></li>
          <li><Link href="/#faq" className="hover:underline hover:underline-offset-4">Help</Link></li>
        </ul>
      </div>
      <div aria-hidden className="mx-auto mt-8 max-w-[1280px] translate-y-[22%] px-6 text-jet select-none lg:px-12">
        <Wordmark size="giant" />
      </div>
    </footer>
  );
}
