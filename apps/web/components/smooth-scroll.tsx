"use client";

import "lenis/dist/lenis.css";
import { ReactLenis, useLenis } from "lenis/react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Lenis keeps its own scroll target. Without this, Next scrolls a new page to the
 * top and Lenis glides it back to where the previous page was (an event opened
 * from far down the list landed at its bottom).
 */
function ResetScrollOnNavigate() {
  const lenis = useLenis();
  const pathname = usePathname();
  useEffect(() => {
    lenis?.scrollTo(0, { immediate: true, force: true });
  }, [lenis, pathname]);
  return null;
}

/**
 * Page-level smooth scroll. lerp 0.12 is a short glide, not a float: lists
 * still feel direct. Lenis turns itself off for prefers-reduced-motion, and
 * elements marked data-lenis-prevent (dialogs, the photo wall) scroll natively.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis root options={{ lerp: 0.12, autoRaf: true, anchors: true, respectReducedMotion: true }}>
      <ResetScrollOnNavigate />
      {children}
    </ReactLenis>
  );
}
