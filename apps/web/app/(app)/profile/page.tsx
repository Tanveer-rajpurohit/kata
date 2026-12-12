import type { Metadata } from "next";
import { LogOutButton, ProfileForm, ResetPasswordButton } from "../../../components/profile-form";
import { formatMonthYear, formatPaise } from "../../../lib/format";
import { MOCK_BOOKINGS, MOCK_USER } from "../../../lib/mock-data";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default function ProfilePage() {
  const user = MOCK_USER;
  const confirmed = MOCK_BOOKINGS.filter((b) => b.status === "CONFIRMED");
  const stats = [
    ["Tickets booked", String(confirmed.reduce((n, b) => n + b.tickets, 0))],
    ["Nights out", String(new Set(confirmed.map((b) => b.eventId)).size)],
    ["Spent", formatPaise(confirmed.reduce((n, b) => n + b.totalPricePaise, 0))],
  ] as const;
  const initials = user.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-16 px-6 py-12 lg:px-12 lg:py-16">
      <section className="flex flex-col gap-8 md:flex-row md:items-end">
        <div aria-hidden className="flex size-24 shrink-0 items-center justify-center rounded-full bg-highlight font-display text-4xl font-semibold text-jet">
          {initials}
        </div>
        <div className="flex-1">
          <p className="type-eyebrow">With Kata since {formatMonthYear(user.createdAt)}</p>
          <h1 className="mt-2 type-statement">{user.name}</h1>
          <p className="mt-2 type-meta">{user.email}</p>
        </div>
        <LogOutButton />
      </section>

      <dl className="grid grid-cols-3 divide-x divide-line border-y border-line">
        {stats.map(([label, value]) => (
          <div key={label} className="px-4 py-6 first:pl-0">
            <dt className="type-eyebrow">{label}</dt>
            <dd className="font-numeral mt-2 text-3xl tabular-nums lg:text-4xl">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="details" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 id="details" className="type-heading">Your details</h2>
          <p className="mt-2 type-meta">This is the name printed on your tickets.</p>
        </div>
        <ProfileForm name={user.name} email={user.email} />
      </section>

      <section aria-labelledby="security" className="grid gap-8 border-t border-line pt-16 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 id="security" className="type-heading">Password</h2>
          <p className="mt-2 type-meta">For your safety, a reset signs you out everywhere.</p>
        </div>
        <div className="flex flex-col items-start gap-4">
          <p className="type-meta">We&apos;ll email you a link. It works for one hour.</p>
          <ResetPasswordButton />
        </div>
      </section>
    </main>
  );
}
