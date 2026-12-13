import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Kata: concert, theatre and sports tickets";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * White ground, a soft sun-yellow glow, the wordmark in Relieve. Relieve is a
 * personal-use font kept out of git, so deploys fall back to Geist Bold (OFL,
 * installed with the geist package). Satori needs at least one font to lay out text.
 */
export default async function OpenGraphImage() {
  const relieve = await readFile(join(process.cwd(), "public/fonts/relieve.ttf")).catch(() => undefined);
  const font = relieve
    ? { name: "Relieve", data: relieve }
    : { name: "Geist", data: await readFile(join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans/Geist-Bold.ttf")) };

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
          backgroundImage:
            "radial-gradient(ellipse 55% 70% at 50% 55%, #f8efae 0%, #fbf5cf 45%, #ffffff 80%)",
          color: "#111111",
        }}
      >
        <div style={{ fontSize: 260, lineHeight: 1, fontFamily: font.name, letterSpacing: relieve ? 0 : -12 }}>Kata</div>
      </div>
    ),
    { ...size, fonts: [{ ...font, style: "normal", weight: relieve ? 400 : 700 }] },
  );
}
