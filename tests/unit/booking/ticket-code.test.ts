import { describe, expect, it } from "vitest";
import { signTicketCode, verifyTicketCode } from "../../../apps/api/src/lib/ticket-code.js";

const SECRET = "s".repeat(32);
const BOOKING_ID = "3f1c2a8e-6a51-4c1e-9d55-0b2f0f6c9a11";

describe("ticket codes", () => {
  it("should round-trip: a signed code verifies back to its booking id", () => {
    expect(verifyTicketCode(signTicketCode(BOOKING_ID, SECRET), SECRET)).toBe(BOOKING_ID);
  });

  it("should be stable, so the same booking always shows the same QR", () => {
    expect(signTicketCode(BOOKING_ID, SECRET)).toBe(signTicketCode(BOOKING_ID, SECRET));
  });

  it("should reject a code signed with another secret", () => {
    expect(verifyTicketCode(signTicketCode(BOOKING_ID, "t".repeat(32)), SECRET)).toBeUndefined();
  });

  it("should reject a code whose booking id was swapped", () => {
    const [, mac] = signTicketCode(BOOKING_ID, SECRET).split(".").slice(-2);
    const forged = `KATA1.00000000-0000-4000-8000-000000000001.${mac}`;
    expect(verifyTicketCode(forged, SECRET)).toBeUndefined();
  });

  it.each([[""], ["KATA1"], ["KATA1.not-a-uuid.abc"], ["KATA2.3f1c2a8e-6a51-4c1e-9d55-0b2f0f6c9a11.x"], ["x".repeat(500)]])(
    "should reject malformed input %j without throwing",
    (code) => {
      expect(verifyTicketCode(code, SECRET)).toBeUndefined();
    },
  );
});
