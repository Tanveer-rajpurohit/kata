"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Wordmark } from "../wordmark";

const LINKS = [
  { href: "/admin/events", label: "Events", isActive: (p: string) => p.startsWith("/admin/events") && !p.endsWith("/check-in") },
  { href: "/admin/check-in", label: "Scan tickets", isActive: (p: string) => p.startsWith("/admin/check-in") || p.endsWith("/check-in") },
] as const;

/** Admin chrome: separate from the shopper nav, so admin tools never show to customers. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div className="min-h-dvh bg-ground">
      <header className="sticky top-0 z-40 border-b border-line bg-ground">
        <nav aria-label="Admin" className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-6 lg:px-12">
          <Link href="/admin/events" aria-label="Kata admin" className="flex items-center gap-3 text-jet">
            <Wordmark />
            <span className="rounded-sm bg-highlight px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em]">Admin</span>
          </Link>
          <ul className="flex items-center gap-1">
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
            <button type="button" onClick={() => router.push("/login")} className="btn btn-secondary min-h-10 px-4 text-sm">Log out</button>
          </div>
        </nav>
      </header>
      {children}
    </div>
  );
}
