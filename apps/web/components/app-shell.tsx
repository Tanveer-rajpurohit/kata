"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "../lib/api/types";
import { SiteFooter } from "./site-footer";
import { Wordmark } from "./wordmark";

const LINKS = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/events", label: "Events", icon: TicketIcon },
  { href: "/bookings", label: "My tickets", icon: StubIcon },
  { href: "/profile", label: "Profile", icon: PersonIcon },
] as const;

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/**
 * Shopper chrome. Signed out: the wordmark and Log in, nothing else to decide.
 * Signed in: four plain links on the right; on phones they move to a tab bar.
 * Admin tools live in /admin with their own chrome.
 */
export function AppShell({ user, children }: { user: User | null; children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className={`flex min-h-dvh flex-col bg-ground ${user ? "pb-20 lg:pb-0" : ""}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-jet focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-ground">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-6 lg:h-20 lg:px-12">
          <Link href="/" aria-label="Kata home" className="text-jet">
            <Wordmark />
          </Link>

          {user ? (
            <>
              <span className="sr-only">Signed in as {user.email}</span>
              <ul className="hidden items-center gap-1 lg:flex">
                {LINKS.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={isActive(pathname, l.href) ? "page" : undefined}
                      className="rounded-sm px-4 py-2 text-[15px] font-medium text-text-muted transition-colors duration-150 hover:bg-surface hover:text-text aria-[current=page]:bg-highlight aria-[current=page]:text-jet"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Link href="/login" className="btn btn-primary min-h-10 px-5 text-sm">Log in</Link>
          )}
        </nav>
      </header>

      <div id="main" className="flex-1">{children}</div>
      <SiteFooter />

      {user && (
        <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] lg:hidden">
          <ul className="grid grid-cols-4">
            {LINKS.map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-text-muted aria-[current=page]:text-text"
                  >
                    <l.icon isActive={active} />
                    {l.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

type IconProps = { isActive: boolean };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const fillIf = (isActive: boolean) => (isActive ? "var(--color-sun)" : "none");

function HomeIcon({ isActive }: IconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden {...stroke}>
      <path d="M4 11 12 4l8 7v9H4z" fill={fillIf(isActive)} />
    </svg>
  );
}
function TicketIcon({ isActive }: IconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden {...stroke}>
      <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2Z" fill={fillIf(isActive)} />
    </svg>
  );
}
function StubIcon({ isActive }: IconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden {...stroke}>
      <path d="M4 5h16v14H4z" fill={fillIf(isActive)} />
      <path d="M14 5v14" strokeDasharray="2 2" />
    </svg>
  );
}
function PersonIcon({ isActive }: IconProps) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden {...stroke}>
      <circle cx="12" cy="8" r="4" fill={fillIf(isActive)} />
      <path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}
