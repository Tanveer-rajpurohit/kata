import { request } from "../client";
import type {
  AddSeatsRequest,
  CreateEventRequest,
  Event,
  EventListQuery,
  EventResponse,
  EventSearchQuery,
  Page,
  UpdateEventRequest,
  Uuid,
} from "../types";

const eventPath = (id: Uuid) => `/api/events/${encodeURIComponent(id)}` as const;

export const eventsService = {
  /** GET /api/events: upcoming, soonest first. Without a token only page 1 (up to 20) is allowed. */
  list: (query: EventListQuery = {}, signal?: AbortSignal, cache?: { revalidate: number }) =>
    request<Page<Event>>("GET", "/api/events", { query: { ...query }, signal, revalidate: cache?.revalidate }),

  /** GET /api/events/search (signed in). Filters are ANDed; past events only with from/to. */
  search: (query: EventSearchQuery, signal?: AbortSignal) =>
    request<Page<Event>>("GET", "/api/events/search", { query: { ...query }, signal }),

  /** GET /api/events/:id (signed in). */
  get: (id: Uuid, signal?: AbortSignal) => request<EventResponse>("GET", eventPath(id), { signal }),

  /** POST /api/events (admin, 201). EVENT_CODE_TAKEN if the code exists (case-insensitive). */
  create: (input: CreateEventRequest) => request<EventResponse>("POST", "/api/events", { body: input }),

  /** PUT /api/events/:id (admin). Send the version you read; EVENT_MODIFIED if someone saved first. */
  update: (id: Uuid, input: UpdateEventRequest) => request<EventResponse>("PUT", eventPath(id), { body: input }),

  /** DELETE /api/events/:id (admin, 204). EVENT_HAS_BOOKINGS while live bookings exist. */
  remove: (id: Uuid) => request<void>("DELETE", eventPath(id)),

  /** PUT /api/events/:id/image (admin): jpeg, png or webp up to 5 MB. Returns the event with imageUrl. */
  uploadImage: (id: Uuid, file: Blob) =>
    request<EventResponse>("PUT", `${eventPath(id)}/image`, { rawBody: file, headers: { "Content-Type": file.type } }),

  /** POST /api/events/:id/add-seats (admin). Capacity only grows. */
  addSeats: (id: Uuid, input: AddSeatsRequest) => request<EventResponse>("POST", `${eventPath(id)}/add-seats`, { body: input }),
};
