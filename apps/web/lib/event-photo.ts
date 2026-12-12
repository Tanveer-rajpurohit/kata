import type { Event } from "./api/types";

/**
 * The admin's uploaded photo when there is one; otherwise one of the five
 * stock photos, picked by hashing the id so an event keeps the same one.
 */
const PHOTOS = [
  "/images/events/golden-dj.webp",
  "/images/events/red-curtain.webp",
  "/images/events/blue-cube.webp",
  "/images/events/orange-room.webp",
  "/images/events/gold-canopy.webp",
] as const;

export function eventPhoto(event: Pick<Event, "id"> & { imageUrl?: string | null }): string {
  if (event.imageUrl) return event.imageUrl;
  let hash = 0;
  for (const ch of event.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTOS[hash % PHOTOS.length]!;
}
