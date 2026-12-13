"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds only; in dev it would cache stale hot-reload chunks. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // No service worker (private mode, old browser): the site works the same, just not offline.
    });
  }, []);
  return null;
}
