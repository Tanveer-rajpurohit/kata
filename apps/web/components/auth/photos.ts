// Demo photography for the auth screens. Widths alternate so the column reads
// as a hand-pinned wall, not a grid.
export interface EventPhoto {
  src: `/images/events/${string}`;
  alt: string;
  /** Tailwind width class for the column card. */
  width: `w-[${number}%]`;
}

export const EVENT_PHOTOS = [
  { src: "/images/events/red-curtain.webp", alt: "Guests under red light behind a velvet curtain", width: "w-[40%]" },
  { src: "/images/events/golden-dj.webp", alt: "A crowd raising hands at a golden DJ set", width: "w-[52%]" },
  { src: "/images/events/blue-cube.webp", alt: "People standing before a glowing cube in a blue hall", width: "w-[36%]" },
  { src: "/images/events/orange-room.webp", alt: "A packed room dancing in orange light", width: "w-[46%]" },
  { src: "/images/events/gold-canopy.webp", alt: "Lights scattered over a gold fabric canopy", width: "w-[40%]" },
] as const satisfies readonly EventPhoto[];
