/** Absolute base for canonical URLs, Open Graph and the sitemap. Set NEXT_PUBLIC_SITE_URL in production. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const SITE_NAME = "Kata";
export const SITE_DESCRIPTION =
  "Find concerts, theatre, sports and talks near you. Hold your seats for five minutes while you decide, then book in one tap.";

/** Serialise JSON-LD safely: "<" escaped so a value can never close the script tag. */
export const jsonLd = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
