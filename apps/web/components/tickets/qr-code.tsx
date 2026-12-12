import { encodeQr } from "../../lib/qr";

// The spec asks for 4 light modules around the symbol so scanners find the edges.
const QUIET_ZONE = 4;

/** Crisp SVG QR: one path, scales to any size, prints sharp. */
export function QrCode({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  const modules = encodeQr(value);
  const size = modules.length + QUIET_ZONE * 2;
  let d = "";
  modules.forEach((row, y) =>
    row.forEach((isDark, x) => {
      if (isDark) d += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
    }),
  );
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <rect width={size} height={size} fill="#ffffff" />
      <path d={d} fill="#111111" />
    </svg>
  );
}
