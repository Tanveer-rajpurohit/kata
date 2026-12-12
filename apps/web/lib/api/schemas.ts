import { z } from "zod";
import type {
  AddSeatsRequest,
  BookTicketsRequest,
  CreateEventRequest,
  FieldError,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateEventRequest,
} from "./types";
import { EVENT_CATEGORIES } from "./types";

/**
 * zod copies of the API's request rules (apps/api/src/validators), so forms
 * show errors before a round trip. The server still validates everything;
 * these only have to agree with it. Parsers return the clean request body or
 * one message per bad field, in the API's VALIDATION_FAILED FieldError shape.
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldError[] };

// Same numbers as the API validators and the database CHECKs.
export const LIMITS = {
  passwordMinBytes: 8,
  passwordMaxBytes: 72,
  emailMax: 254,
  nameMax: 100,
  textMax: 200,
  priceMaxPaise: 10_000_000,
  capacityMax: 100_000,
  ticketsPerUserMax: 50,
  ticketsPerBookingMax: 50,
  imageMaxBytes: 5 * 1024 * 1024,
  imageTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;

const bytes = (s: string) => new TextEncoder().encode(s).length;

function parse<T>(schema: z.ZodType<T>, input: unknown): Parsed<T> {
  const res = schema.safeParse(input);
  if (res.success) return { ok: true, value: res.data };
  const errors: FieldError[] = [];
  for (const issue of res.error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (!errors.some((e) => e.field === field)) errors.push({ field, message: issue.message });
  }
  return { ok: false, errors };
}

// ---------- shared fields ----------

const str = z.preprocess((v) => (typeof v === "string" ? v : ""), z.string());
const text = (label: string, max: number = LIMITS.textMax) =>
  str.pipe(z.string().trim().min(1, `Add ${label}.`).max(max, `Keep it under ${max} characters.`));

const email = str.pipe(
  z.string().trim().toLowerCase().min(1, "Enter your email.").max(LIMITS.emailMax).pipe(z.email("That doesn't look like an email address.")),
);

// bcrypt ignores everything past byte 72, so the limits are bytes, not characters.
const tooLong = "That's too long. Use at most 72 characters.";
const newPassword = str
  .refine((p) => bytes(p) >= LIMITS.passwordMinBytes, `Use at least ${LIMITS.passwordMinBytes} characters.`)
  .refine((p) => bytes(p) <= LIMITS.passwordMaxBytes, tooLong);

/** Whole number from an input's text (or a number), within bounds. */
const int = (min: number, max: number, message: string) =>
  z.preprocess((v) => (typeof v === "string" ? (v.trim() === "" ? Number.NaN : Number(v)) : v), z.number({ error: message }).int(message).min(min, message).max(max, message));

// ---------- auth ----------

const registerSchema = z.object({ name: text("your name", LIMITS.nameMax), email, password: newPassword });
const loginSchema = z.object({
  email,
  password: str.pipe(z.string().min(1, "Enter your password.")).refine((p) => bytes(p) <= LIMITS.passwordMaxBytes, tooLong),
});
const forgotSchema = z.object({ email });
const resetSchema = z.object({
  token: str.pipe(z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/, "This reset link is broken. Ask for a new one.")),
  password: newPassword,
});

export const parseRegister = (input: object): Parsed<RegisterRequest> => parse(registerSchema, input);
export const parseLogin = (input: object): Parsed<LoginRequest> => parse(loginSchema, input);
export const parseForgotPassword = (input: object): Parsed<ForgotPasswordRequest> => parse(forgotSchema, input);
export const parseResetPassword = (input: object): Parsed<ResetPasswordRequest> => parse(resetSchema, input);

// ---------- events (admin form) ----------

/** What the event form collects: rupees and a local datetime, converted to the API body here. */
export type EventFormInput = Record<string, unknown>;

const eventFields = (now: number) => ({
  eventCode: str.pipe(z.string().trim().regex(/^[A-Za-z0-9-]{3,32}$/, "Use 3 to 32 letters, numbers or dashes.")),
  name: text("a name"),
  venue: text("a venue"),
  category: z.enum(EVENT_CATEGORIES, { error: "Pick a category." }),
  // datetime-local is read in the browser's zone, then sent as UTC ISO.
  startsAt: str
    .transform((s) => Date.parse(s))
    .refine((ms) => !Number.isNaN(ms), "Pick a date and time.")
    .refine((ms) => ms > now, "The event must start in the future.")
    .transform((ms) => new Date(ms).toISOString()),
  price: z
    .preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN), z.number({ error: "Enter a price of ₹0 or more." }).min(0, "Enter a price of ₹0 or more."))
    .transform((rupees) => Math.round(rupees * 100))
    .refine((paise) => paise <= LIMITS.priceMaxPaise, "The most a ticket can cost is ₹1,00,000."),
  maxTicketsPerUser: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : v),
    int(1, LIMITS.ticketsPerUserMax, `Between 1 and ${LIMITS.ticketsPerUserMax}.`).optional(),
  ),
});

const toBody = <T extends { price: number; maxTicketsPerUser?: number }>({ price, maxTicketsPerUser, ...rest }: T) => ({
  ...rest,
  ticketPricePaise: price,
  ...(maxTicketsPerUser === undefined ? {} : { maxTicketsPerUser }),
});

export function parseCreateEvent(input: EventFormInput, now = Date.now()): Parsed<CreateEventRequest> {
  const capacityMessage = `Capacity must be between 1 and ${LIMITS.capacityMax.toLocaleString("en-IN")}.`;
  const schema = z.object({ ...eventFields(now), capacity: int(1, LIMITS.capacityMax, capacityMessage) }).transform(toBody);
  return parse(schema, input);
}

/** Edits send every field plus the version read; capacity changes go through add-seats. */
export function parseUpdateEvent(input: EventFormInput, version: number, now = Date.now()): Parsed<UpdateEventRequest> {
  const schema = z.object(eventFields(now)).transform((v) => ({ ...toBody(v), version }));
  return parse(schema, input);
}

export const parseAddSeats = (input: object): Parsed<AddSeatsRequest> =>
  parse(z.object({ seats: int(1, LIMITS.capacityMax, "Add at least 1 seat.") }), input);

export function parseEventImage(file: File | null | undefined): Parsed<File> {
  const schema = z
    .instanceof(File, { error: "Choose a photo." })
    .refine((f) => f.size > 0, "Choose a photo.")
    .refine((f) => (LIMITS.imageTypes as readonly string[]).includes(f.type), "Use a JPEG, PNG or WebP photo.")
    .refine((f) => f.size <= LIMITS.imageMaxBytes, "That photo is over 5 MB. Try a smaller one.");
  const res = parse(z.object({ image: schema }), { image: file });
  return res.ok ? { ok: true, value: res.value.image } : res;
}

// ---------- bookings ----------

export function parseBookTickets(input: object, maxAllowed: number): Parsed<BookTicketsRequest> {
  const cap = Math.min(maxAllowed, LIMITS.ticketsPerBookingMax);
  return parse(z.object({ tickets: int(1, cap, `Choose between 1 and ${cap} tickets.`) }), input);
}

/** First message for a field, from client checks or the API's VALIDATION_FAILED details. */
export const fieldError = (errors: FieldError[] | undefined, field: string) => errors?.find((e) => e.field === field)?.message;
