type Size = "nav" | "hero" | "giant";

const SIZES: Record<Size, string> = {
  nav: "text-3xl",
  hero: "text-[clamp(96px,22vw,240px)] leading-[0.85]",
  giant: "text-[18vw] leading-[0.8]",
};

/** "Kata" set in Relieve. One component so the logo never drifts between screens. */
export function Wordmark({ size = "nav", className = "" }: { size?: Size; className?: string }) {
  return <span className={`font-logo ${SIZES[size]} ${className}`}>Kata</span>;
}
