import type { MetadataRoute } from "next";
import { MOCK_EVENTS } from "../lib/mock-data";
import { SITE_URL } from "../lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/events`, changeFrequency: "daily", priority: 0.9 },
    ...MOCK_EVENTS.map((e) => ({ url: `${SITE_URL}/events/${e.id}`, lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${SITE_URL}/register`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
