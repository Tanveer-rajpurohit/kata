"use client";

import { ThemeToggle } from "../theme-toggle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOutButton } from "../profile-form";
import { RequireSession } from "../require-session";
import { Wordmark } from "../wordmark";

const isScan = (p: string) => p.startsWith("/admin/check-in") || p.endsWith("/check-in");
const LINKS = [
  { href: "/admin/events", label: "Events", isActive: (p: string) => p.startsWith("/admin/events") && !isScan(p) },
  { href: "/admin/check-in", label: "Scan tickets", isActive: isScan },
] as const;

/**
 * Admin chrome: separate from the shopper nav, so admin tools never show to
 * customers. Only ADMIN accounts get past the gate; the API checks the role
 * on every admin call regardless.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-dvh bg-ground pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <header className="sticky top-0 z-40 border-b border-line bg-ground">
        <nav aria-label="Admin" className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-6 lg:px-12">
          <Link href="/admin/events" aria-label="Kata admin" className="flex items-center gap-3 text-jet">
            <Wordmark />
            <span className="rounded-sm bg-highlight px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em]">Admin</span>
          </Link>
          <ul className="hidden items-center gap-1 lg:flex">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={l.isActive(pathname) ? "page" : undefined}
                  className="rounded-sm px-3 py-2 text-sm font-medium text-text-muted transition-colors duration-150 hover:bg-surface hover:text-text aria-[current=page]:bg-surface aria-[current=page]:text-text"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/" className="btn hidden min-h-10 px-4 text-sm hover:bg-surface sm:inline-flex">View site</Link>
            <ThemeToggle />
            <LogOutButton className="btn btn-secondary min-h-10 px-4 text-sm" />
          </div>
        </nav>
      </header>

      <RequireSession role="ADMIN">{children}</RequireSession>

      {/* Door staff work from a phone: the two tools sit in thumb reach. */}
      <nav aria-label="Admin tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={l.isActive(pathname) ? "page" : undefined}
                className="flex min-h-16 items-center justify-center text-sm font-semibold text-text-muted transition-transform duration-150 active:scale-[0.96] aria-[current=page]:bg-highlight aria-[current=page]:text-on-sun"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
