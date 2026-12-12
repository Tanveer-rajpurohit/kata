import type { Event } from "./api/types";

/**
 * Events carry no image in the API yet, so each one gets one of the five demo
 * photos. Hashing the id keeps an event's photo stable across pages and renders.
 */
const PHOTOS = [
  "/images/events/golden-dj.webp",
  "/images/events/red-curtain.webp",
  "/images/events/blue-cube.webp",
  "/images/events/orange-room.webp",
  "/images/events/gold-canopy.webp",
] as const;

export function eventPhoto(event: Pick<Event, "id">): string {
  let hash = 0;
  for (const ch of event.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTOS[hash % PHOTOS.length]!;
}
