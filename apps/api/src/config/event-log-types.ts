// Every audit-log type in one place. Must match the CHECK constraints in
// packages/db/migrations (011 is the latest); event-log-types.test.ts fails if
// they drift. A const object rather than a TS `enum`: plain JS at runtime, and
// the type is the union of its values.
export const EventLogType = {
  USER_REGISTERED: "USER_REGISTERED",
  PASSWORD_RESET: "PASSWORD_RESET",
  USER_ROLE_CHANGED: "USER_ROLE_CHANGED",
  EVENT_CREATED: "EVENT_CREATED",
  EVENT_UPDATED: "EVENT_UPDATED",
  EVENT_DELETED: "EVENT_DELETED",
  SEATS_ADDED: "SEATS_ADDED",
  BOOKING_HELD: "BOOKING_HELD",
  BOOKING_CONFIRMED: "BOOKING_CONFIRMED",
  BOOKING_CANCELLED: "BOOKING_CANCELLED",
  HOLD_RELEASED: "HOLD_RELEASED",
  HOLD_EXPIRED: "HOLD_EXPIRED",
  TICKET_CHECKED_IN: "TICKET_CHECKED_IN",
} as const;
export type EventLogType = (typeof EventLogType)[keyof typeof EventLogType];

export const EntityType = {
  USER: "user",
  EVENT: "event",
  BOOKING: "booking",
} as const;
export type EntityType = (typeof EntityType)[keyof typeof EntityType];
