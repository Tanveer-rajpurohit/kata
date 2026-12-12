import Image from "next/image";
import Link from "next/link";
import { Wordmark } from "./wordmark";

/** What a mini ticket on the start screen shows. Later this comes from an Event (name, startsAt). */
interface TicketPreview {
  src: `/images/events/${string}`;
  name: string;
  day: string;
  month: string;
}

interface FannedTicket extends TicketPreview {
  /** Tailwind transform classes that place it in the fan. */
  pose: string;
  /** Stagger for the fan-in animation. */
  delay: `[animation-delay:${number}ms]`;
}

// Three landscape tickets stacked like a fanned hand (DESIGN.md §9a, light start screen).
const STACK = [
  { src: "/images/events/red-curtain.webp", name: "Velvet room", day: "20", month: "Dec", pose: "-translate-y-28 -rotate-[7deg] -translate-x-3", delay: "[animation-delay:60ms]" },
  { src: "/images/events/blue-cube.webp", name: "Blue hour", day: "27", month: "Dec", pose: "rotate-[5deg] translate-x-4", delay: "[animation-delay:140ms]" },
  { src: "/images/events/golden-dj.webp", name: "Golden set", day: "31", month: "Dec", pose: "translate-y-28 -rotate-[2deg]", delay: "[animation-delay:220ms]" },
] as const satisfies readonly FannedTicket[];

/** Mobile first screen: the app opens here, then goes to register or log in. */
export function StartScreen() {
  return (
    <main className="flex min-h-dvh flex-col bg-highlight px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))] text-jet">
      <header className="flex h-14 items-center">
        <Wordmark className="text-4xl" />
      </header>

      <div className="relative grid min-h-80 flex-1 place-items-center" aria-hidden>
        {STACK.map((t) => (
          <div key={t.src} className={`absolute ${t.pose}`}>
            <div className={`animate-fan-in ${t.delay}`}>
              <MiniTicket {...t} />
            </div>
          </div>
        ))}
      </div>

      <h1 className="font-display text-[34px] font-bold uppercase leading-[0.95] tracking-[-0.03em]">
        Find the night.
        <br />
        Hold your seats.
        <br />
        Show up.
      </h1>
      <p className="mt-3 text-text-muted">Concerts, talks, games and plays. Seats wait five minutes while you decide.</p>

      <div className="mt-8 flex flex-col gap-2">
        <Link href="/register" className="btn btn-primary btn-tactile w-full">
          Get started
        </Link>
        <Link href="/login" className="btn w-full text-jet hover:bg-paper/60">
          I already have an account
        </Link>
      </div>
    </main>
  );
}

/** Wide and short, like a real admission stub. The shadow sits on a wrapper so it follows the notches. */
function MiniTicket({ src, name, day, month }: TicketPreview) {
  return (
    <div className="drop-shadow-ticket">
      <div className="ticket flex h-28 w-72 overflow-hidden rounded-md bg-paper">
        <div className="relative w-[70%]">
          <Image src={src} alt="" fill sizes="200px" className="object-cover" />
          <span className="absolute bottom-2 left-2 rounded-sm bg-jet px-2 py-1 text-xs font-semibold text-paper">{name}</span>
        </div>
        <div className="flex w-[30%] flex-col items-center justify-center border-l-2 border-dashed border-sage text-center">
          <span className="font-numeral text-[28px] leading-none tabular-nums">{day}</span>
          <span className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">{month}</span>
          <span className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">Admit one</span>
        </div>
      </div>
    </div>
  );
}
