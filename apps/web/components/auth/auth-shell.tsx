import Image from "next/image";
import Link from "next/link";
import { Wordmark } from "../wordmark";
import { PhotoWall } from "./photo-wall";

interface AuthShellProps {
  title: string;
  subtitle: string;
  heroSrc: string;
  heroAlt: string;
  children: React.ReactNode;
}

/**
 * Auth layout.
 * Desktop: form on paper (left), larger photo wall (right).
 * Mobile: a native-style screen, photo header with the form on a sheet that overlaps it.
 */
export function AuthShell({ title, subtitle, heroSrc, heroAlt, children }: AuthShellProps) {
  return (
    <div className="min-h-dvh bg-ground lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <main className="relative flex min-h-dvh flex-col">
        {/* Mobile photo header */}
        <div className="relative h-64 shrink-0 overflow-hidden lg:hidden">
          <Image src={heroSrc} alt={heroAlt} fill priority sizes="100vw" className="animate-hero-settle object-cover" />
          {/* App-style top bar over the photo: back on the left, logo centred. */}
          <div className="absolute inset-x-4 top-[max(16px,env(safe-area-inset-top))] flex items-center justify-between">
            <Link
              href="/welcome"
              aria-label="Back to start"
              className="grid size-11 place-items-center rounded-md bg-paper text-jet transition-transform duration-150 active:scale-95"
            >
              <BackArrow />
            </Link>
            <Wordmark className="text-paper" />
            <span className="size-11" aria-hidden />
          </div>
        </div>

        {/* Desktop top bar */}
        <header className="hidden items-center px-12 pt-12 lg:flex">
          <Link href="/" aria-label="Kata home" className="text-jet">
            <Wordmark />
          </Link>
        </header>

        <div className="relative -mt-6 flex flex-1 flex-col rounded-t-lg bg-ground px-6 pb-8 pt-8 lg:mt-0 lg:items-center lg:justify-center lg:rounded-none lg:px-12">
          <div className="animate-ticket-in w-full max-w-sm">
            <h1 className="font-display text-[32px] font-bold leading-[1.05] tracking-[-0.02em] lg:text-center lg:text-[40px]">
              {title}
            </h1>
            <p className="mt-2 text-text-muted lg:text-center">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>

      <PhotoWall />
    </div>
  );
}

function BackArrow() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
