import { z } from "zod";
import { EVENT_CATEGORIES } from "../models/event.model.js";

// Caps match the CHECK constraints in migration 003.
const MAX_PRICE_PAISE = 10_000_000; // ₹1,00,000
const MAX_CAPACITY = 100_000;
const MAX_TICKETS_PER_USER = 50;
const DEFAULT_TICKETS_PER_USER = 10;
const MAX_TEXT = 200;
const MAX_SEARCH_TEXT = 100;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 20;

const text = z.string().trim().min(1).max(MAX_TEXT);
const eventCode = z.string().regex(/^[A-Za-z0-9-]{3,32}$/, "3-32 letters, digits or dashes");
const isoDateTime = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const eventFields = {
  eventCode,
  name: text,
  venue: text,
  category: z.enum(EVENT_CATEGORIES),
  startsAt: isoDateTime,
  ticketPricePaise: z.int().min(0).max(MAX_PRICE_PAISE),
  maxTicketsPerUser: z.int().min(1).max(MAX_TICKETS_PER_USER),
};

export const createEventSchema = z.strictObject({
  ...eventFields,
  capacity: z.int().min(1).max(MAX_CAPACITY),
  maxTicketsPerUser: eventFields.maxTicketsPerUser.default(DEFAULT_TICKETS_PER_USER),
});

// version is the optimistic lock; strict mode rejects seatsAvailable/capacity.
export const updateEventSchema = z.strictObject({
  ...z.object(eventFields).partial().shape,
  version: z.int().min(1),
});

export const addSeatsSchema = z.strictObject({ seats: z.int().min(1).max(MAX_CAPACITY) });

export const eventIdSchema = z.strictObject({ id: z.uuid() });

// Query strings arrive as text, hence coerce.
const dateParam = z
  .union([z.iso.datetime({ offset: true }), z.iso.date()])
  .transform((s) => new Date(s));
const priceParam = z.coerce.number().int().min(0).max(MAX_PRICE_PAISE);

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
};

export const listQuerySchema = z.strictObject(pagination);

export const searchQuerySchema = z
  .strictObject({
    q: z.string().trim().min(1).max(MAX_SEARCH_TEXT).optional(),
    venue: z.string().trim().min(1).max(MAX_SEARCH_TEXT).optional(),
    category: z.enum(EVENT_CATEGORIES).optional(),
    from: dateParam.optional(),
    to: dateParam.optional(),
    minPrice: priceParam.optional(),
    maxPrice: priceParam.optional(),
    ...pagination,
  })
  .refine((s) => !s.from || !s.to || s.from <= s.to, { message: "from must not be after to", path: ["from"] })
  .refine((s) => s.minPrice === undefined || s.maxPrice === undefined || s.minPrice <= s.maxPrice, {
    message: "minPrice must not be above maxPrice",
    path: ["minPrice"],
  });
