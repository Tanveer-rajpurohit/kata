import { describe, expect, it } from "vitest";
import {
  fieldError,
  parseBookTickets,
  parseCreateEvent,
  parseEventImage,
  parseLogin,
  parseRegister,
  parseResetPassword,
  parseUpdateEvent,
} from "../../../apps/web/lib/api/schemas";

// The web forms' copies of the API rules. They must agree with the server's
// validators (same limits), and they shape the body the services send.
const NOW = Date.parse("2026-12-12T10:00:00Z");
const validEvent = {
  eventCode: "KT-101",
  name: "  Night frequencies ",
  venue: "Arena 4, Mumbai",
  category: "concert",
  startsAt: "2026-12-20T19:30",
  price: "499.50",
  capacity: "400",
};

describe("web request schemas", () => {
  it("should normalise register input the way the API does (trim, lower-case email)", () => {
    expect(parseRegister({ name: " Asha ", email: " Asha@Example.COM ", password: "correct-horse" })).toEqual({
      ok: true,
      value: { name: "Asha", email: "asha@example.com", password: "correct-horse" },
    });
  });

  it("should count password length in bytes, like bcrypt", () => {
    // 4 characters, 16 bytes: long enough for the server.
    expect(parseRegister({ name: "A", email: "a@b.co", password: "🎟🎟🎟🎟" }).ok).toBe(true);
    const tooLong = parseRegister({ name: "A", email: "a@b.co", password: "é".repeat(37) }); // 74 bytes
    expect(tooLong.ok ? undefined : fieldError(tooLong.errors, "password")).toMatch(/at most 72/);
  });

  it("should report every bad field at once", () => {
    const res = parseLogin({ email: "not-an-email", password: "" });
    expect(res.ok ? [] : res.errors.map((e) => e.field)).toEqual(["email", "password"]);
  });

  it("should reject a reset link token that isn't 43 base64url characters", () => {
    expect(parseResetPassword({ token: "short", password: "long-enough" }).ok).toBe(false);
    expect(parseResetPassword({ token: "a".repeat(43), password: "long-enough" }).ok).toBe(true);
  });

  it("should turn the event form into the API body: paise, ISO time, trimmed text", () => {
    const res = parseCreateEvent(validEvent, NOW);
    expect(res).toEqual({
      ok: true,
      value: {
        eventCode: "KT-101",
        name: "Night frequencies",
        venue: "Arena 4, Mumbai",
        category: "concert",
        startsAt: new Date("2026-12-20T19:30").toISOString(),
        ticketPricePaise: 49_950,
        capacity: 400,
      },
    });
  });

  it.each([
    ["eventCode", { eventCode: "K" }],
    ["startsAt", { startsAt: "2026-12-01T10:00" }],
    ["price", { price: "-1" }],
    ["price", { price: "100001" }],
    ["capacity", { capacity: "0" }],
    ["capacity", { capacity: "100001" }],
    ["category", { category: "opera" }],
  ])("should flag %s for %o", (field, override) => {
    const res = parseCreateEvent({ ...validEvent, ...override }, NOW);
    expect(res.ok ? undefined : res.errors.map((e) => e.field)).toEqual([field]);
  });

  it("should send the version and no capacity on update", () => {
    const res = parseUpdateEvent(validEvent, 3, NOW);
    expect(res.ok && { version: res.value.version, hasCapacity: "capacity" in res.value }).toEqual({ version: 3, hasCapacity: false });
  });

  it("should cap tickets at the smaller of the event's limit and seats left", () => {
    expect(parseBookTickets({ tickets: 4 }, 3).ok).toBe(false);
    expect(parseBookTickets({ tickets: 3 }, 3)).toEqual({ ok: true, value: { tickets: 3 } });
  });

  it("should accept jpeg/png/webp photos up to 5 MB only", () => {
    const file = (type: string, size: number) => new File([new Uint8Array(size)], "p", { type });
    expect(parseEventImage(file("image/webp", 1024)).ok).toBe(true);
    expect(parseEventImage(file("image/gif", 1024)).ok).toBe(false);
    expect(parseEventImage(file("image/png", 5 * 1024 * 1024 + 1)).ok).toBe(false);
  });
});
