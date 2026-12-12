import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * QR payload for a booking: KATA1.<bookingId>.<mac>. The MAC (HMAC-SHA256,
 * first 128 bits) makes codes unforgeable without storing a token per booking;
 * the version prefix lets the format change later without breaking old tickets.
 */
const PREFIX = "KATA1";
const MAC_BYTES = 16;
const MAX_CODE_LENGTH = 120;
const CODE = /^KATA1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{22})$/;

// Domain-separated from JWTs that share the secret: a ticket MAC is never a valid token signature.
const mac = (bookingId: string, secret: string) =>
  createHmac("sha256", secret).update(`ticket:v1:${bookingId}`).digest().subarray(0, MAC_BYTES);

export function signTicketCode(bookingId: string, secret: string): string {
  return `${PREFIX}.${bookingId}.${mac(bookingId, secret).toString("base64url")}`;
}

/** The booking id if the code is genuine, otherwise undefined. Never throws on bad input. */
export function verifyTicketCode(code: string, secret: string): string | undefined {
  if (code.length > MAX_CODE_LENGTH) return undefined;
  const match = CODE.exec(code);
  if (!match) return undefined;
  const [, bookingId, given] = match as unknown as [string, string, string];
  const expected = mac(bookingId, secret);
  const actual = Buffer.from(given, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? bookingId : undefined;
}
