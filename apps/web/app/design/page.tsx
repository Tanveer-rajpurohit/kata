import type { Metadata } from "next";
import { Wordmark } from "../../components/wordmark";
import { HoldTicketDemo } from "./hold-ticket-demo";

export const metadata: Metadata = { title: "Kata · Design system" };

const COLOURS = [
  { name: "paper", hex: "#FFFFFF", role: "Page ground", cls: "bg-paper", dark: false },
  { name: "mist", hex: "#F4F4F2", role: "Surfaces, inputs, ticket", cls: "bg-mist", dark: false },
  { name: "sage", hex: "#E6E6E3", role: "Lines, perforation", cls: "bg-sage", dark: false },
  { name: "stone", hex: "#8A8A86", role: "Large fills, bars (UI only)", cls: "bg-stone", dark: true },
  { name: "moss", hex: "#666666", role: "Muted text (5.74:1)", cls: "bg-moss", dark: true },
  { name: "ink", hex: "#111111", role: "Body text (18.88:1)", cls: "bg-ink", dark: true },
  { name: "jet", hex: "#111111", role: "Actions, focus, active", cls: "bg-jet", dark: true },
  { name: "sun", hex: "#F8EFAE", role: "Held, selection, the one colour", cls: "bg-sun", dark: false },
  { name: "clay", hex: "#9A3B1E", role: "Errors, sold out", cls: "bg-clay", dark: true },
] as const;

const CATEGORIES = [
  ["Concert", "bg-cat-concert"],
  ["Comedy", "bg-cat-comedy"],
  ["Sports", "bg-cat-sports"],
  ["Theatre", "bg-cat-theatre"],
  ["Conference", "bg-cat-conference"],
  ["Other", "bg-cat-other"],
] as const;

const TYPE = [
  { token: "display", sample: "What's on", cls: "font-display text-5xl md:text-7xl font-bold tracking-[-0.03em] leading-none" },
  { token: "h1", sample: "Night frequencies", cls: "font-display text-4xl font-bold leading-tight" },
  { token: "h2", sample: "Your tickets", cls: "font-display text-2xl font-medium" },
  { token: "price", sample: "₹1,800", cls: "font-numeral text-5xl tabular-nums" },
  { token: "body-lg", sample: "Hold seats for five minutes while you decide.", cls: "text-lg" },
  { token: "body", sample: "Tickets are confirmed the moment you press confirm. You can cancel until the event starts.", cls: "text-base" },
  { token: "small", sample: "Arena 4 · Sat 20 Dec · 19:30", cls: "text-sm font-medium text-text-muted" },
  { token: "label", sample: "Concert", cls: "text-xs font-semibold uppercase tracking-[0.12em]" },
] as const;

const SPACING = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];

const WEEK = [
  ["01", "Night frequencies", "20 Dec"],
  ["02", "Open air pulse", "21 Dec"],
  ["03", "The human lens", "23 Dec"],
] as const;

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="border-t border-line py-16">
      <h2 id={`${id}-h`} className="mb-8 text-xs font-semibold uppercase tracking-[0.12em] text-text-muted">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function DesignPage() {
  return (
    <>
      <header className="mx-auto flex h-18 max-w-[1200px] items-center justify-between px-6 md:px-12">
        <a href="#start" aria-label="Kata home" className="text-jet"><Wordmark /></a>
        <nav aria-label="Sections" className="hidden gap-6 text-sm font-medium md:flex">
          {["start", "colour", "type", "components", "ticket", "space", "logo"].map((s) => (
            <a key={s} href={`#${s}`} className="capitalize underline-offset-4 hover:underline">{s}</a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] px-6 md:px-12">
        <div className="grid gap-12 py-24 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <h1 className="font-display text-5xl font-bold leading-none tracking-[-0.03em] md:text-7xl">
              The paper ticket, kept calm.
            </h1>
            <p className="mt-6 max-w-[56ch] text-lg text-text-muted">
              Every token, type style and component for Kata in one place. Source of truth: DESIGN.md at the repo root.
            </p>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {WEEK.map(([n, name, date]) => (
              <li key={n} className="flex items-baseline gap-6 py-4">
                <span className="font-numeral text-2xl tabular-nums text-moss">{n}</span>
                <span className="font-display text-xl font-medium">{name}</span>
                <span className="ml-auto text-sm tabular-nums text-text-muted">{date}</span>
              </li>
            ))}
          </ol>
        </div>

        <Section id="start" title="Start screen · dark and light">
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-[400px_400px_1fr] lg:items-center">
            <div className="flex aspect-[9/16] max-h-[720px] flex-col justify-between overflow-hidden rounded-lg bg-jet p-8 text-paper">
              <Wordmark size="hero" className="pl-2 text-mark" />
              <div className="flex flex-col gap-8">
                <p className="font-display text-5xl font-bold uppercase leading-[0.95] tracking-[-0.02em]">
                  Find your next night out
                </p>
                <button type="button" className="btn w-full bg-paper text-jet hover:bg-sun">Get started</button>
              </div>
            </div>
            <div className="flex aspect-[9/16] max-h-[720px] flex-col justify-between overflow-hidden rounded-lg bg-sun p-8 text-ink">
              <Wordmark size="hero" className="pl-2 text-jet" />
              <div className="flex flex-col gap-8">
                <p className="font-display text-5xl font-bold uppercase leading-[0.95] tracking-[-0.02em]">
                  Find your next night out
                </p>
                <button type="button" className="btn btn-primary w-full">Get started</button>
              </div>
            </div>
            <div className="flex flex-col gap-4 text-text-muted md:col-span-2 lg:col-span-1">
              <p>
                <span className="font-semibold text-text">Start screen dark:</span> black band, wordmark in yellow,
                white button.
              </p>
              <p>
                <span className="font-semibold text-text">Start screen light:</span> solar yellow band, black wordmark,
                black button. Same layout, so either can ship.
              </p>
              <p>Shown once to signed-out visitors, then the events list takes over.</p>
            </div>
          </div>
        </Section>

        <Section id="colour" title="Colour">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {COLOURS.map((c) => (
              <li key={c.name} className="overflow-hidden rounded-md border border-line">
                <div className={`flex h-24 items-end p-3 ${c.cls} ${c.dark ? "text-paper" : "text-ink"}`}>
                  <span className="font-numeral text-xl">Aa</span>
                </div>
                <div className="p-3 text-sm">
                  <p className="font-semibold">{c.name}</p>
                  <p className="tabular-nums text-text-muted">{c.hex}</p>
                  <p className="mt-1 text-text-muted">{c.role}</p>
                </div>
              </li>
            ))}
          </ul>
          <h3 className="mb-4 mt-12 font-display text-xl font-medium">Category tints</h3>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES.map(([name, cls]) => (
              <li key={name} className={`flex h-24 flex-col justify-between rounded-md p-4 ${cls}`}>
                <span className="text-xs font-semibold uppercase tracking-[0.12em]">{name}</span>
                <span className="font-numeral text-2xl">20 Dec</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="type" title="Type · Funnel Display, Figtree, DM Serif Display">
          <dl className="divide-y divide-line">
            {TYPE.map((t) => (
              <div key={t.token} className="grid gap-2 py-6 md:grid-cols-[160px_1fr] md:items-baseline">
                <dt className="text-sm tabular-nums text-text-muted">{t.token}</dt>
                <dd className={t.cls}>{t.sample}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="components" title="Components">
          <div className="grid gap-12 lg:grid-cols-2">
            <div className="flex flex-col gap-6">
              <h3 className="font-display text-xl font-medium">Buttons</h3>
              <div className="flex flex-wrap gap-3">
                <button type="button" className="btn btn-primary">Book tickets</button>
                <button type="button" className="btn btn-secondary">Hold for 5 min</button>
                <button type="button" className="btn btn-danger">Cancel booking</button>
                <button type="button" className="btn btn-primary" disabled>Sold out</button>
              </div>

              <h3 className="font-display text-xl font-medium">Filter chips</h3>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
                {["All", "Concert", "Comedy", "Sports", "Theatre"].map((c, i) => (
                  <button key={c} type="button" aria-pressed={i === 0} className="chip">{c}</button>
                ))}
              </div>

              <h3 className="font-display text-xl font-medium">Status</h3>
              <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.12em]">
                <span className="rounded-sm bg-sun px-2 py-1 text-jet">Held</span>
                <span className="rounded-sm bg-jet px-2 py-1 text-paper">Confirmed</span>
                <span className="rounded-sm bg-mist px-2 py-1 text-moss line-through">Cancelled</span>
                <span className="rounded-sm bg-mist px-2 py-1 text-moss line-through">Expired</span>
                <span className="rounded-sm border border-clay px-2 py-1 text-clay">Sold out</span>
              </div>
            </div>

            <form className="flex flex-col gap-4" aria-label="Field states">
              <h3 className="font-display text-xl font-medium">Fields</h3>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Email
                <input className="field" type="email" placeholder="you@example.com" />
              </label>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Tickets
                <input className="field tabular-nums" type="number" defaultValue={2} min={1} max={10} />
              </label>
              <label className="flex flex-col gap-2 text-sm font-medium">
                Password
                <input className="field border-clay" type="password" defaultValue="short" aria-invalid aria-describedby="pw-err" />
                <span id="pw-err" className="font-normal text-clay">Use at least 8 characters.</span>
              </label>
            </form>
          </div>

          <h3 className="mb-4 mt-12 font-display text-xl font-medium">Event cards · loading · empty</h3>
          <div className="grid gap-6 md:grid-cols-3">
            <article className="overflow-hidden rounded-md border border-line bg-paper">
              <div className="flex h-32 items-end justify-between bg-cat-concert p-4">
                <span className="font-numeral text-3xl">20 Dec</span>
                <span className="text-xs font-semibold uppercase tracking-[0.12em]">Concert</span>
              </div>
              <div className="flex flex-col gap-1 p-4">
                <h4 className="font-display text-xl font-bold">Night frequencies</h4>
                <p className="text-sm text-text-muted">Arena 4 · 19:30</p>
                <p className="mt-2 flex items-baseline justify-between">
                  <span className="font-numeral text-2xl">₹900</span>
                  <span className="text-sm tabular-nums text-text-muted">38 seats left</span>
                </p>
              </div>
            </article>
            <div aria-busy className="overflow-hidden rounded-md border border-line">
              <div className="h-32 animate-pulse bg-mist" />
              <div className="flex flex-col gap-2 p-4">
                <div className="h-6 w-2/3 animate-pulse rounded-sm bg-mist" />
                <div className="h-4 w-1/3 animate-pulse rounded-sm bg-mist" />
              </div>
            </div>
            <div className="flex flex-col items-start justify-center gap-4 rounded-md border border-dashed border-sage p-6">
              <p className="font-display text-xl font-medium">No events match "jazz".</p>
              <button type="button" className="btn btn-secondary">Clear search</button>
            </div>
          </div>
        </Section>

        <Section id="ticket" title="Signature · the hold ticket">
          <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
            <HoldTicketDemo />
            <p className="text-text-muted">
              The sun strip shrinks across the stub over five minutes. Confirm stamps the stub, release tears it
              off. With reduced motion on, both changes are instant and the timer still counts.
            </p>
          </div>
        </Section>

        <Section id="space" title="Spacing · radius · depth">
          <ul className="flex flex-col gap-2">
            {SPACING.map((s) => (
              <li key={s} className="flex items-center gap-4 text-sm tabular-nums">
                <span className="w-12 text-text-muted">{s}px</span>
                <span className="h-3 rounded-sm bg-stone" style={{ width: s }} />
              </li>
            ))}
          </ul>
          <div className="mt-12 flex flex-wrap gap-6 text-sm">
            {[["sm 8", "rounded-sm"], ["md 16", "rounded-md"], ["lg 24", "rounded-lg"]].map(([label, cls]) => (
              <div key={label} className={`flex h-24 w-32 items-end border border-sage bg-mist p-3 ${cls}`}>{label}</div>
            ))}
            <div className="flex h-24 w-32 items-end rounded-md bg-paper p-3 shadow-ticket">shadow-ticket</div>
          </div>
        </Section>

        <Section id="logo" title="Logo">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="flex h-48 items-center justify-center rounded-md bg-jet">
              <Wordmark size="nav" className="text-7xl text-mark" />
            </div>
            <div className="flex h-48 items-center justify-center rounded-md bg-sun">
              <Wordmark size="nav" className="text-7xl text-jet" />
            </div>
            <div className="flex h-48 items-center justify-center rounded-md border border-line bg-paper">
              <Wordmark size="nav" className="text-7xl text-jet" />
            </div>
          </div>
          <p className="mt-4 text-sm text-text-muted">
            Set in Relieve. Falls back to DM Serif Display until public/fonts/relieve.woff2 exists.
          </p>
        </Section>
      </main>

      <footer className="mt-16 overflow-hidden bg-jet text-paper">
        <div className="mx-auto max-w-[1200px] px-6 pt-16 md:px-12">
          <p className="text-sm text-sage">Kata · Incubyte TDD kata</p>
          <p aria-hidden><Wordmark size="giant" className="text-mark" /></p>
        </div>
      </footer>
    </>
  );
}
