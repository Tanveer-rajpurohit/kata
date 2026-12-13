/**
 * Wire types for the Kata API (apps/api). These mirror what the server sends
 * over JSON, not its internal models: dates arrive as ISO strings, money as
 * integer paise. Keep in sync with apps/api/src/models and controllers.
 */

/** ISO 8601 timestamp, e.g. "2026-12-20T14:00:00.000Z". Parse with new Date() at the edge. */
export type IsoDateTime = string;
/** Money in paise (1 rupee = 100 paise). Integer; format only for display. */
export type Paise = number;
export type Uuid = string;

// ---------- users and auth ----------

export type Role = "USER" | "ADMIN";

export interface User {
  id: Uuid;
  name: string;
  email: string;
  role: Role;
  createdAt: IsoDateTime;
}

/** POST /api/auth/register (201), /login (200), /refresh (200). The refresh token rides in an httpOnly cookie. */
export interface SessionResponse {
  user: User;
  /** Bearer access token. Keep in memory, never localStorage. */
  token: string;
  /** Seconds until `token` expires (3600). */
  expiresIn: number;
}

export interface RegisterRequest {
  name: string;
  email: string;
  /** 8 to 72 bytes (bcrypt limit), not characters. */
  password: string;
}
export interface LoginRequest {
  email: string;
  password: string;
}
export interface ForgotPasswordRequest {
  email: string;
}
export interface ResetPasswordRequest {
  token: string;
  password: string;
}
/** forgot-password (202) and reset-password (200). */
export interface MessageResponse {
  message: string;
}
/** GET /api/auth/me */
export interface MeResponse {
  user: User;
}

// ---------- events ----------

export const EVENT_CATEGORIES = ["concert", "conference", "sports", "theatre"] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface Event {
  id: Uuid;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: IsoDateTime;
  ticketPricePaise: Paise;
  capacity: number;
  seatsAvailable: number;
  maxTicketsPerUser: number;
  /** Optimistic-lock version; send it back on PUT. */
  version: number;
  /** Uploaded photo (MinIO/S3); null until an admin adds one. */
  imageUrl: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/** GET /api/events query. Visitors without a token get page 1 only, up to 20. */
export interface EventListQuery {
  page?: number;
  limit?: number;
}

/** GET /api/events/search query. Empty fields are omitted. Lists only upcoming events unless from/to is set. */
export interface EventSearchQuery {
  q?: string;
  venue?: string;
  category?: EventCategory;
  from?: IsoDateTime;
  to?: IsoDateTime;
  minPrice?: Paise;
  maxPrice?: Paise;
  page?: number;
  limit?: number;
}

/** POST /api/events (admin). */
export interface CreateEventRequest {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: IsoDateTime;
  ticketPricePaise: Paise;
  capacity: number;
  maxTicketsPerUser?: number;
}
/** PUT /api/events/:id (admin). Capacity changes go through add-seats. */
export type UpdateEventRequest = Partial<Omit<CreateEventRequest, "capacity">> & { version: number };
/** POST /api/events/:id/add-seats (admin). */
export interface AddSeatsRequest {
  seats: number;
}
export interface EventResponse {
  event: Event;
}

// ---------- bookings and holds ----------

export const BOOKING_STATUSES = ["HELD", "CONFIRMED", "CANCELLED", "RELEASED", "EXPIRED"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface Booking {
  id: Uuid;
  eventId: Uuid;
  tickets: number;
  unitPricePaise: Paise;
  totalPricePaise: Paise;
  status: BookingStatus;
  /** Set only while HELD: the hold dies at this instant (server clock). */
  expiresAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

/** GET /api/bookings/me query (limit up to 50, default 20). */
export interface MyBookingsQuery {
  page?: number;
  limit?: number;
}

/** A row of GET /api/bookings/me. */
export interface MyBooking extends Booking {
  event: Pick<Event, "id" | "name" | "venue" | "startsAt">;
  /** First door scan, or null. */
  checkedInAt: IsoDateTime | null;
  /** Server decides: CONFIRMED, not scanned, and more than 5 hours before the start. */
  canCancel: boolean;
}

/** POST /api/events/:id/book and /hold. Send an Idempotency-Key header ([A-Za-z0-9_-]{8,128}) to make retries safe. */
export interface BookTicketsRequest {
  /** 1 to 50, and within the event's maxTicketsPerUser counting your live bookings. */
  tickets: number;
}
/** book (201 CONFIRMED), hold (201 HELD), confirm / release / cancel (200). */
export interface BookingResponse {
  booking: Booking;
}

// ---------- shared ----------

/** List endpoints: GET /api/events, /api/events/search, /api/bookings/me. No total count is sent. */
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
}

// ---------- tickets and door check-in (docs/ARCHITECTURE.md §9a) ----------

/** GET /api/bookings/:id/ticket. One QR for the whole party; still viewable after scanning. */
export interface Ticket {
  bookingId: Uuid;
  eventId: Uuid;
  /** Printed on the ticket and shown to door staff. */
  holderName: string;
  /** KATA1.<bookingId>.<mac>, the QR payload. */
  code: string;
  tickets: number;
  checkedInAt: IsoDateTime | null;
}
export interface TicketResponse {
  ticket: Ticket;
}

/** POST /api/events/:id/check-in body. */
export interface CheckInRequest {
  code: string;
}
/** Every scan of a live ticket admits (re-entry is allowed). */
export interface CheckIn {
  bookingId: Uuid;
  tickets: number;
  holderName: string;
  /** First scan time; later scans do not change it. */
  checkedInAt: IsoDateTime;
  /** False on re-entry: tell the admin, still let them in. */
  isFirstScan: boolean;
  scanCount: number;
}
export interface CheckInResponse {
  checkIn: CheckIn;
}

/** One admitted booking in an event's door log. ref is the 8-character code printed under the QR. */
export interface EntryLogItem {
  ref: string;
  holderName: string;
  tickets: number;
  checkedInAt: IsoDateTime;
}

export interface EntryLogResponse {
  items: EntryLogItem[];
  /** People through the door: the sum of tickets over admitted bookings. */
  admittedPeople: number;
}

/** Every error code the API can return, plus NETWORK_ERROR from the client. Switch on `code`, never on `message`. */
export type ApiErrorCode =
  | "VALIDATION_FAILED"
  | "NETWORK_ERROR"
  | "UNSUPPORTED_IMAGE"
  | "STORAGE_UNAVAILABLE"
  | "TICKET_NOT_AVAILABLE"
  | "TICKET_NOT_FOUND"
  | "TICKET_WRONG_EVENT"
  | "TICKET_NOT_VALID"
  | "BOOKING_CHECKED_IN"
  | "CANCELLATION_CLOSED"
  | "INVALID_RESET_TOKEN"
  | "INVALID_CREDENTIALS"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "EVENT_NOT_FOUND"
  | "BOOKING_NOT_FOUND"
  | "EMAIL_TAKEN"
  | "EVENT_CODE_TAKEN"
  | "EVENT_HAS_BOOKINGS"
  | "EVENT_MODIFIED"
  | "EVENT_STARTED"
  | "NOT_ENOUGH_SEATS"
  | "TICKET_CAP_EXCEEDED"
  | "HOLD_ALREADY_ACTIVE"
  | "HOLD_EXPIRED"
  | "HOLD_NOT_ACTIVE"
  | "ALREADY_CANCELLED"
  | "BOOKING_NOT_CANCELLABLE"
  | "IDEMPOTENCY_KEY_REUSED"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "DB_UNAVAILABLE"
  | "NOT_READY"
  | "INTERNAL";

/** VALIDATION_FAILED details: one entry per bad field, ready to show under the input. */
export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: FieldError[] | Record<string, unknown>;
  };
}

/** Result of one API call at the client boundary: callers narrow on `ok`. */
export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: ApiErrorBody["error"]; retryAfterSeconds?: number };

/** Narrow an unknown JSON body to the error envelope. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return typeof error === "object" && error !== null && "code" in error && "message" in error;
}

export function isFieldErrors(details: unknown): details is FieldError[] {
  return Array.isArray(details) && details.every((d) => typeof d?.field === "string" && typeof d?.message === "string");
}
