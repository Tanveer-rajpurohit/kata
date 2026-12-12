import Image from "next/image";
import { EVENT_PHOTOS } from "./photos";

/**
 * Desktop right panel: one slow, endless column of event photos.
 * The list is rendered twice and shifted by -50% so the loop has no seam.
 */
export function PhotoWall() {
  const loop = [...EVENT_PHOTOS, ...EVENT_PHOTOS];
  return (
    <aside aria-label="Recent events" className="relative hidden h-dvh overflow-hidden bg-surface lg:block">
      <div className="animate-photo-drift [animation-delay:-37s] flex flex-col items-center gap-24 py-12">
        {loop.map((photo, i) => (
          <figure key={`${photo.src}-${i}`} className={`${photo.width} overflow-hidden rounded-md`} aria-hidden={i >= EVENT_PHOTOS.length}>
            <Image
              src={photo.src}
              alt={i < EVENT_PHOTOS.length ? photo.alt : ""}
              width={720}
              height={920}
              sizes="(min-width: 1024px) 40vw, 0px"
              className="h-auto w-full object-cover"
              priority={i === 0}
            />
          </figure>
        ))}
      </div>
      <p className="absolute bottom-8 left-8 z-10 max-w-64 rounded-sm bg-surface px-4 py-3 text-sm font-semibold leading-snug text-text">
        Rooms worth leaving the house for.
        <span className="block font-medium text-text-muted">Demo photography</span>
      </p>
    </aside>
  );
}
