import type { MetadataRoute } from "next";
import { getPublicEvents } from "../lib/api/server";
import { SITE_URL } from "../lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { items } = await getPublicEvents();
  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/events`, changeFrequency: "daily", priority: 0.9 },
    ...items.map((e) => ({ url: `${SITE_URL}/events/${e.id}`, lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${SITE_URL}/register`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
