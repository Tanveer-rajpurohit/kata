"use client";

import type { QueryClient } from "@tanstack/react-query";
import { useApiList, useApiMutation, useApiQuery } from "../query";
import { eventsService } from "../services/events.service";
import type { AddSeatsRequest, CreateEventRequest, Event, EventSearchQuery, Page, UpdateEventRequest, Uuid } from "../types";

const LIST_LIMIT = 20;
const ADMIN_LIMIT = 50;

/** Cache scopes, shared with bookings: a booking changes seatsAvailable. */
export const EVENTS = "events";
export const EVENT = "event";

/** GET /api/events page by page. Visitors can only read page 1; pass signedIn so "more" is offered only when it works. */
export function useEventList(options: { signedIn: boolean; initialPage?: Page<Event>; limit?: number }) {
  const limit = options.limit ?? LIST_LIMIT;
  const list = useApiList<Event>(
    [EVENTS, "list", limit, options.signedIn],
    (page, signal) => eventsService.list({ page, limit }, signal),
    // Seat counts on cards move while people book: keep polling what's on screen.
    { initialPage: options.initialPage, live: true },
  );
  return { ...list, hasMore: options.signedIn && list.hasMore };
}

/** Admin tables: every upcoming event, 50 a page. */
export const useAdminEvents = () => useEventList({ signedIn: true, limit: ADMIN_LIMIT });

/** GET /api/events/search (signed in). key null skips the request. */
export function useEventSearch(query: Omit<EventSearchQuery, "page"> | null) {
  return useApiList<Event>(
    query ? [EVENTS, "search", query] : null,
    (page, signal) => eventsService.search({ ...query, page, limit: query?.limit ?? LIST_LIMIT }, signal),
    { live: true },
  );
}

/** GET /api/events/:id (signed in). initialData from the public list renders before it lands. */
export function useEvent(id: Uuid | null, options: { initialData?: Event } = {}) {
  const query = useApiQuery(id ? [EVENT, id] : null, async (signal) => eventsService.get(id!, signal), {
    initialData: options.initialData ? { event: options.initialData } : undefined,
    live: true,
  });
  return { ...query, data: query.data?.event };
}

const storeEvent = (event: Event, client: QueryClient) => {
  client.setQueryData([EVENT, event.id], { event });
  void client.invalidateQueries({ queryKey: [EVENTS] });
};

export const useCreateEvent = () =>
  useApiMutation((input: CreateEventRequest) => eventsService.create(input), { onSuccess: (r, _input, client) => storeEvent(r.event, client) });

export const useUpdateEvent = () =>
  useApiMutation(({ id, input }: { id: Uuid; input: UpdateEventRequest }) => eventsService.update(id, input), {
    onSuccess: (r, _input, client) => storeEvent(r.event, client),
  });

export const useDeleteEvent = () => useApiMutation((id: Uuid) => eventsService.remove(id), { invalidates: [EVENTS, EVENT] });

export const useAddSeats = () =>
  useApiMutation(({ id, input }: { id: Uuid; input: AddSeatsRequest }) => eventsService.addSeats(id, input), {
    onSuccess: (r, _input, client) => storeEvent(r.event, client),
  });

export const useUploadEventImage = () =>
  useApiMutation(({ id, file }: { id: Uuid; file: Blob }) => eventsService.uploadImage(id, file), {
    onSuccess: (r, _input, client) => storeEvent(r.event, client),
  });
