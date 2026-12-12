"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "../lib/api/hooks";
import type { User } from "../lib/api/types";

/**
 * Client-side gate for signed-in pages. The API enforces access on every call;
 * this only decides what to render: a skeleton while the session restores,
 * a redirect to log in (coming back here after), or the page.
 */
export function RequireSession({
  role,
  fallback,
  children,
}: {
  role?: User["role"];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const isWrongRole = session.user !== null && role !== undefined && session.user.role !== role;

  useEffect(() => {
    if (session.status === "anonymous") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (isWrongRole) router.replace("/");
  }, [session.status, isWrongRole, pathname, router]);

  if (!session.user || isWrongRole) return fallback ?? <PageSkeleton />;
  return children;
}

/** Layout-shaped placeholder: a heading bar and three rows. */
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-12 lg:px-12 lg:py-16">
      <span className="sr-only" role="status">Loading</span>
      <div className="h-12 w-2/3 max-w-md animate-pulse rounded-sm bg-surface" />
      <div className="h-5 w-1/2 max-w-sm animate-pulse rounded-sm bg-surface" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-md bg-surface" />
      ))}
    </div>
  );
}

/** Inline failure with a way forward. */
export function ErrorState({ title, body, onRetry }: { title: string; body: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-md bg-surface p-8">
      <p className="type-heading">{title}</p>
      <p className="type-meta">{body}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-secondary">
          Try again
        </button>
      )}
    </div>
  );
}
