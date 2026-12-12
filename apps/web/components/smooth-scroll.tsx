"use client";

import "lenis/dist/lenis.css";
import { ReactLenis } from "lenis/react";

/**
 * Page-level smooth scroll. lerp 0.12 is a short glide, not a float: lists
 * still feel direct. Lenis turns itself off for prefers-reduced-motion, and
 * elements marked data-lenis-prevent (dialogs, the photo wall) scroll natively.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis root options={{ lerp: 0.12, autoRaf: true, anchors: true, respectReducedMotion: true }}>
      {children}
    </ReactLenis>
  );
}
