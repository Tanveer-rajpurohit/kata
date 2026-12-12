export const EVENT_CATEGORIES = ["concert", "conference", "sports", "theatre"] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPricePaise: number;
  capacity: number;
  seatsAvailable: number;
  maxTicketsPerUser: number;
  version: number;
  /** Public URL of the event photo in object storage; null until an admin uploads one. */
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPricePaise: number;
  capacity: number;
  maxTicketsPerUser: number;
}

/** Fields an admin may change with PUT. Seats and capacity are not among them. */
export type EventChanges = Partial<Omit<NewEvent, "capacity">>;

export interface EventSearch {
  q?: string;
  venue?: string;
  category?: EventCategory;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
  page: number;
  limit: number;
}
