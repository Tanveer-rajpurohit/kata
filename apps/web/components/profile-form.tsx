"use client";

import { ThemeSetting } from "./theme-toggle";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForgotPassword, useLogout, useMyBookings, useSession } from "../lib/api/hooks";
import { errorMessage } from "../lib/api/messages";
import type { MyBooking, User } from "../lib/api/types";
import { formatMonthYear, formatPaise } from "../lib/format";
import { useToast } from "./toast";

/** Profile: who you are, what you've booked, and the account actions. */
export function ProfileView() {
  const { user } = useSession();
  const bookings = useMyBookings(user !== null);
  if (!user) return null; // RequireSession renders this only once signed in
  return <Profile user={user} bookings={bookings.data ?? []} isLoading={bookings.isLoading} />;
}

function Profile({ user, bookings, isLoading }: { user: User; bookings: MyBooking[]; isLoading: boolean }) {
  const confirmed = bookings.filter((b) => b.status === "CONFIRMED");
  const stats = [
    ["Tickets booked", String(confirmed.reduce((n, b) => n + b.tickets, 0))],
    ["Nights out", String(new Set(confirmed.map((b) => b.eventId)).size)],
    ["Spent", formatPaise(confirmed.reduce((n, b) => n + b.totalPricePaise, 0))],
  ] as const;
  const initials = user.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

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
        <div className="flex gap-2">
          {user.role === "ADMIN" && <Link href="/admin/events" className="btn btn-primary">Admin</Link>}
          <LogOutButton />
        </div>
      </section>

      <dl aria-busy={isLoading} className="grid grid-cols-3 divide-x divide-line border-y border-line">
        {stats.map(([label, value]) => (
          <div key={label} className="px-4 py-6 first:pl-0">
            <dt className="type-eyebrow">{label}</dt>
            <dd className="font-numeral mt-2 text-3xl tabular-nums lg:text-4xl">
              {isLoading ? <span className="inline-block h-9 w-16 animate-pulse rounded-sm bg-surface align-middle" /> : value}
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="details" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 id="details" className="type-heading">Your details</h2>
          <p className="mt-2 type-meta">This is the name printed on your tickets.</p>
        </div>
        <dl className="flex flex-col divide-y divide-line border-y border-line">
          {[
            ["Name", user.name],
            ["Email", user.email],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1 py-4 sm:flex-row sm:justify-between">
              <dt className="type-meta">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Phones have no header toggle, so the theme choice lives here. */}
      <section className="border-t border-line pt-16 lg:hidden">
        <ThemeSetting />
      </section>

      <section aria-labelledby="security" className="grid gap-8 border-t border-line pt-16 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 id="security" className="type-heading">Password</h2>
          <p className="mt-2 type-meta">For your safety, a reset signs you out everywhere.</p>
        </div>
        <div className="flex flex-col items-start gap-4">
          <p className="type-meta">We&apos;ll email you a link. It works for one hour.</p>
          <ResetPasswordButton email={user.email} />
        </div>
      </section>
    </main>
  );
}

/** POST /api/auth/forgot-password: answers the same either way, so no account probing. */
function ResetPasswordButton({ email }: { email: string }) {
  const notify = useToast();
  const forgot = useForgotPassword();
  return (
    <button
      type="button"
      disabled={forgot.isPending}
      aria-busy={forgot.isPending}
      onClick={async () => {
        const res = await forgot.mutate({ email });
        notify(res.ok ? "Reset link sent. Check your inbox." : errorMessage(res.error));
      }}
      className="btn btn-secondary"
    >
      {forgot.isPending ? "Sending" : "Send reset link"}
    </button>
  );
}

export function LogOutButton({ className = "btn btn-secondary" }: { className?: string }) {
  const router = useRouter();
  const logout = useLogout();
  return (
    <button
      type="button"
      disabled={logout.isPending}
      onClick={async () => {
        await logout.mutate();
        router.replace("/login");
      }}
      className={className}
    >
      Log out
    </button>
  );
}
